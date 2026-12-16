"""One SQLite file per installation. Decisions are durable before a client sees them."""

import json
import sqlite3
import uuid
from contextlib import closing
from datetime import UTC, datetime

import httpx
import numpy as np

EMBEDDER = "embeddinggemma"
DIM = 768
RECALL_LIMIT = 5
CONTINUITY_SLOTS = 2
RECENCY_BONUS = 0.08
HALF_BONUS_AFTER = 12


def embed(texts):
    r = httpx.post(
        "http://127.0.0.1:11434/api/embed",
        json={"model": EMBEDDER, "input": texts, "truncate": False},
        trust_env=False,
        timeout=40,
    )
    values = np.asarray(r.raise_for_status().json()["embeddings"], dtype=np.float32)
    if values.shape != (len(texts), DIM) or not np.all(np.isfinite(values)):
        raise ValueError("Invalid embedding")
    return unit(values)


def unit(rows):
    norms = np.linalg.norm(rows, axis=1, keepdims=True)
    if (norms == 0).any():
        raise ValueError("Empty embedding")
    return rows / norms


def pack(row):
    return (
        np.rint(row * (127 / np.max(np.abs(row))))
        .clip(-127, 127)
        .astype(np.int8)
        .tobytes()
    )


def recall_scores(cosines, newer):
    """Rank by relevance with a bounded bonus for recently recorded events."""
    # Add to the cosine so older negative matches never gain an advantage.
    return cosines + RECENCY_BONUS / (1 + newer / HALF_BONUS_AFTER)


class Limit(Exception):
    pass


def perspectives(beats):
    if len(beats) == 1 and "params" in beats[0] and "to" in beats[0]:
        b = beats[0]
        return [
            b,
            {
                "actor": b["to"],
                "action": "heard",
                "line": b["line"],
                "recalled": [],
                "to": b["actor"],
            },
        ]
    return beats


class Store:
    def __init__(self, path, vectors=embed):
        self.path = path
        self.vectors = vectors
        with self.open() as db:
            db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS plans (
              farm INTEGER, turn INTEGER, id TEXT UNIQUE, scene TEXT, beats TEXT,
              outcome TEXT, PRIMARY KEY(farm,turn));
            CREATE TABLE IF NOT EXISTS memories (
              id INTEGER PRIMARY KEY, farm INTEGER, turn INTEGER, actor TEXT,
              text TEXT, vector BLOB, UNIQUE(farm,turn,actor));
            CREATE INDEX IF NOT EXISTS owners ON memories(farm,actor,id);
            CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, requests INTEGER, cost REAL);
            """)

    def open(self):
        return closing(sqlite3.connect(self.path, timeout=10))

    def begin(self, farm, scene):
        with self.open() as db, db:
            db.execute(
                "INSERT OR IGNORE INTO plans VALUES (?,?,?,?,?,NULL)",
                (farm, scene["turn"], str(uuid.uuid4()), json.dumps(scene), "[]"),
            )
            rid, raw, beats = db.execute(
                "SELECT id,scene,beats FROM plans WHERE farm=? AND turn=?",
                (farm, scene["turn"]),
            ).fetchone()
            return rid, json.loads(raw), json.loads(beats)

    def upgrade(self, rid, scene):
        with self.open() as db, db:
            db.execute(
                "UPDATE plans SET scene=?,beats='[]' WHERE id=? AND outcome IS NULL",
                (json.dumps(scene), rid),
            )

    def checkpoint(self, rid, beats):
        with self.open() as db, db:
            db.execute(
                "UPDATE plans SET beats=? WHERE id=? AND outcome IS NULL",
                (json.dumps(beats), rid),
            )

    @staticmethod
    def today():
        return datetime.now(UTC).date().isoformat()

    def charge(self, limit):
        day = self.today()
        with self.open() as db, db:
            db.execute("INSERT OR IGNORE INTO usage VALUES (?,0,0)", (day,))
            if not db.execute(
                "UPDATE usage SET requests=requests+1 WHERE day=? AND requests<?",
                (day, limit),
            ).rowcount:
                raise Limit()
        return day

    def record_cost(self, day, cost):
        with self.open() as db, db:
            db.execute("UPDATE usage SET cost=cost+? WHERE day=?", (cost, day))

    def usage(self):
        with self.open() as db:
            return db.execute(
                "SELECT requests,cost FROM usage WHERE day=?", (self.today(),)
            ).fetchone() or (0, 0)

    def recall(self, farm, actor, context, before):
        query = self.vectors(["task: search result | query: " + context])[0]
        best = []
        recent = []
        seen = 0
        with self.open() as db:
            rows = db.execute(
                "SELECT id,vector FROM memories WHERE farm=? AND actor=? AND turn<? ORDER BY id DESC",
                (farm, actor, before),
            )
            while batch := rows.fetchmany(1024):
                # Count newer eligible memories across batches. Global ID gaps
                # include other actors, and turns can arrive out of order.
                newer = np.arange(seen, seen + len(batch))
                seen += len(batch)
                if not recent:
                    recent = [i for i, _ in batch[:CONTINUITY_SLOTS]]
                matrix = (
                    np.frombuffer(b"".join(v for _, v in batch), np.int8)
                    .reshape(-1, DIM)
                    .astype(np.float32)
                )
                scores = recall_scores(unit(matrix) @ query, newer)
                best = sorted(
                    best + [(float(s), r[0]) for s, r in zip(scores, batch)],
                    reverse=True,
                )[:RECALL_LIMIT]
            keys = list(dict.fromkeys(recent + [i for _, i in best]))[:RECALL_LIMIT]
            return [
                db.execute("SELECT text FROM memories WHERE id=?", (i,)).fetchone()[0]
                for i in keys
            ]

    def confirm(self, farm, receipt, describe, complete):
        rid, turn, outcome = receipt["id"], receipt["turn"], receipt["outcome"]
        with self.open() as db:
            row = db.execute(
                "SELECT scene,beats,outcome FROM plans WHERE farm=? AND turn=? AND id=?",
                (farm, turn, rid),
            ).fetchone()
        if not row:
            raise ValueError("No such plan")
        if row[2] is not None:
            return
        scene, beats = json.loads(row[0]), json.loads(row[1])
        if not complete(beats):
            raise ValueError("Incomplete plan")
        beats = perspectives(beats)
        texts = [describe(scene, b, beats, outcome)[:880] for b in beats]
        vectors = self.vectors(
            ["title: " + b["actor"] + " | text: " + t for b, t in zip(beats, texts)]
        )
        with self.open() as db, db:
            if not db.execute(
                "UPDATE plans SET outcome=? WHERE id=? AND outcome IS NULL",
                (outcome, rid),
            ).rowcount:
                return
            db.executemany(
                "INSERT INTO memories(farm,turn,actor,text,vector) VALUES (?,?,?,?,?)",
                [
                    (farm, turn, b["actor"], t, pack(v))
                    for b, t, v in zip(beats, texts, vectors, strict=True)
                ],
            )

    def history(self, farm, actor, before):
        with self.open() as db:
            rows = db.execute(
                """SELECT m.id,m.turn,m.actor,m.text,p.beats FROM memories m
              JOIN plans p ON p.farm=m.farm AND p.turn=m.turn
              WHERE m.farm=? AND (?='' OR m.actor=?) AND m.id<? ORDER BY m.id DESC LIMIT 25""",
                (farm, actor, actor, before),
            ).fetchall()
            return [
                {
                    "id": i,
                    "turn": turn,
                    "text": t,
                    "beat": next(
                        b for b in perspectives(json.loads(raw)) if b["actor"] == who
                    ),
                }
                for i, turn, who, t, raw in rows[:24]
            ], len(rows) > 24
