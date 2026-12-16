import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

import numpy as np
from director import CAST, Director, complete, describe
from memory import DIM, Store, pack, recall_scores
from server import Village


def scene(turn=0, actor="Pip"):
    return {
        "version": 2,
        "day": 2,
        "minute": 1090,
        "turn": turn,
        "weather": "Rain",
        "season": "Spring",
        "actor": actor,
        "places": {name: "Jetty" for name in CAST},
        "self": {
            "job": "Baker",
            "goal": "Bake a cake",
            "inbox": [],
            "energy": 50,
            "water": 2,
            "coins": 8,
            "inventory": {},
            "interactions": dict.fromkeys(CAST, 0),
            "offers": [],
        },
        "public": {
            "market": {"inventory": {}, "prices": {}, "coins": 0},
            "beds": [],
            "recipes": [],
            "table": [],
            "board": [],
            "barn": {"hens": 1, "cows": 0, "fed": False},
        },
        "actions": {
            **{name: {"cost": 0, "args": {}} for name in ("reflect", "rest", "sleep")},
            "write_letter": {
                "cost": 0,
                "args": {"to": [name for name in CAST if name != actor]},
            },
            "water": {"cost": 3, "args": {"plot": ["2,3"]}},
        },
    }


def vectors(texts):
    data = np.zeros((len(texts), DIM), np.float32)
    for row, text in zip(data, texts):
        row[int("trout" in text)] = 1
    return data


def memory_row(turn, text, x, y, actor="Ollie", farm=1):
    # The "trout" query points along axis 1.
    row = np.zeros(DIM, np.float32)
    row[:2] = (x, y)
    return (farm, turn, actor, text, pack(row))


def answer(name, args):
    return {
        "choices": [
            {
                "message": {
                    "tool_calls": [
                        {
                            "type": "function",
                            "function": {"name": name, "arguments": json.dumps(args)},
                        }
                    ]
                }
            }
        ],
        "usage": {"cost": 0.001},
    }


def model(key, messages, tools):
    letter = next(t for t in tools if t["function"]["name"] == "write_letter")
    to = letter["function"]["parameters"]["properties"]["to"]["enum"][0]
    return answer(
        "write_letter",
        {
            "line": "How is the river?",
            "goal": "Keep my private promise",
            "pace": "long",
            "to": to,
        },
    )


class VillageTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "test.sqlite"
        self.embed = Mock(side_effect=vectors)
        self.db = Store(self.path, self.embed)
        self.ask = Mock(side_effect=model)
        self.d = Director(self.db, "secret", ask=self.ask)
        self.v = Village(self.d)

    def confirm(self, p):
        receipt = {"id": p["id"], "turn": p["turn"], "outcome": "Supper was warm."}
        self.db.confirm(1, receipt, describe, complete)

    def test_private_goal_and_message_are_separate_and_no_automatic_reply(self):
        p = self.d.plan(1, scene())
        self.assertEqual([b["actor"] for b in p["beats"]], ["Pip"])
        self.assertEqual(self.embed.call_count, 1)
        self.assertIn("Spring night", self.ask.call_args.args[1][1]["content"])
        self.assertEqual(self.db.history(1, "", 100)[0], [])
        self.confirm(p)
        self.confirm(p)
        self.assertEqual(len(self.db.history(1, "", 100)[0]), 2)
        heard = self.db.history(1, "Bea", 100)[0][0]
        self.assertEqual(heard["beat"]["action"], "heard")
        self.assertIn("How is the river?", heard["text"])
        self.assertNotIn("private promise", json.dumps(heard))
        self.assertIn("private promise", self.db.recall(1, "Pip", "goal", 1)[0])
        self.ask.side_effect = None
        self.ask.return_value = answer(
            "reflect", {"line": "I prefer quiet.", "goal": "Stay home", "pace": "brief"}
        )
        nxt = scene(1, "Bea")
        nxt["self"]["inbox"] = ["How is the river?"]
        b = self.d.plan(1, nxt)["beats"][0]
        self.assertIn("How is the river?", b["recalled"][0])
        self.assertIn("How is the river?", self.embed.call_args.args[0][0])
        self.assertNotIn("to", b)
        self.confirm(dict(self.d.plan(1, nxt)))
        self.assertEqual(len(self.db.history(1, "Pip", 100)[0]), 1)
        self.assertEqual(self.db.recall(1, "Ollie", "trout", 2), [])
        self.assertEqual(self.db.recall(2, "Pip", "trout", 2), [])
        self.assertEqual(self.db.recall(1, "Pip", "trout", 0), [])
        self.assertEqual(self.db.usage(), (2, 0.002))

    def test_restart_idempotency_after_lost_response(self):
        p = self.d.plan(1, scene())
        d = Director(Store(self.path, self.embed), "secret", ask=self.ask)
        self.assertEqual(p, d.plan(1, scene()))
        self.assertEqual(self.ask.call_count, 1)
        self.assertEqual(self.db.history(1, "", 10)[0], [])
        self.confirm(p)
        self.assertEqual(self.db.history(1, "Bea", 10)[0][0]["beat"]["to"], "Pip")

    def test_all_nine_get_their_own_soul_and_same_free_choice(self):
        for t, who in enumerate(reversed(CAST)):
            s = scene(t, who)
            p = self.d.plan(1, s)
            self.assertEqual(p["beats"][0]["actor"], who)
            self.assertIn("# " + who, self.ask.call_args.args[1][0]["content"])
            self.assertEqual(
                set(s["actions"]),
                {v["function"]["name"] for v in self.ask.call_args.args[2]},
            )
            self.confirm(p)

    def test_legacy_replay_or_upgrade_without_a_new_scripted_choice(self):
        old = {
            "turn": 0,
            "choices": [{"action": "old", "place": "Home", "label": "Old"}],
            "day": 2,
            "minute": 600,
            "season": "Spring",
            "weather": "Rain",
            "places": {"Bea": "River"},
        }
        beats = [
            {"actor": "Pip", "action": "old", "line": "Old"},
            {"actor": "Bea", "action": "press_flowers", "line": "Hello"},
        ]
        rid, _, _ = self.db.begin(1, old)
        self.db.checkpoint(rid, beats)
        self.assertEqual(
            self.v.request({"farm": 1, "op": "plan", "scene": old})["state"], "upgrade"
        )
        p = self.d.plan(1, scene())
        self.assertEqual(p["beats"], beats)
        self.ask.assert_not_called()
        self.confirm(p)
        self.assertEqual(len(self.db.history(1, "", 10)[0]), 2)
        rid, _, _ = self.db.begin(1, dict(old, turn=1))
        self.db.checkpoint(rid, beats[:1])
        self.assertEqual(self.d.plan(1, scene(1))["version"], 2)
        self.assertEqual(self.ask.call_count, 1)

    def test_semantic_match_can_outrank_intervening_days(self):
        with self.db.open() as db, db:
            for n in range(1050):
                text = "trout" if n == 0 else "buns"
                db.execute(
                    "INSERT INTO memories(farm,turn,actor,text,vector) VALUES (1,?,?,?,?)",
                    (n, "Ollie", text, pack(vectors([text])[0])),
                )
        self.assertIn("trout", self.db.recall(1, "Ollie", "trout", 1100))
        self.assertNotIn("trout", self.db.recall(1, "Kit", "trout", 1100))

    def test_recency_bonus_tapers_even_for_negative_similarities(self):
        newer = np.array([0, 1, 12, 24, 1000])
        scores = recall_scores(np.full(len(newer), -0.2), newer)
        self.assertTrue(np.all(np.diff(scores) < 0))
        self.assertAlmostEqual(scores[0], -0.12)
        self.assertAlmostEqual(scores[2], -0.16)
        self.assertGreater(scores[-1], -0.2)

    def test_recent_near_match_wins_last_slot_across_batches(self):
        # The older hint has a slightly higher cosine (0.625 vs 0.6).
        # It falls at the start of the second batch in newest-first order.
        rows = [
            memory_row(0, "river promise", 0, 1),
            memory_row(1, "fishing spot", 1, 3),
            memory_row(2, "older hint", 10, 8),
            *(memory_row(i, "unrelated", 1, 0) for i in range(3, 1024)),
            memory_row(1024, "new hint", 4, 3),
            memory_row(1025, "supper", 1, 0),
            memory_row(1026, "home", 1, 0),
        ]
        with self.db.open() as db, db:
            db.executemany(
                "INSERT INTO memories(farm,turn,actor,text,vector) VALUES (?,?,?,?,?)",
                rows,
            )
        self.assertEqual(
            self.db.recall(1, "Ollie", "trout", 1027),
            ["home", "supper", "river promise", "fishing spot", "new hint"],
        )

    def test_recency_counts_only_this_actors_eligible_memories(self):
        # Large gaps in global IDs and turn numbers are just one step
        # between consecutive entries in Ollie's personal history.
        rows = [memory_row(900, "older", 10, 8)]
        for i in range(100):
            rows.extend(
                [
                    memory_row(i, "other farm", 0, 1, farm=2),
                    memory_row(i, "other actor", 0, 1, actor="Kit"),
                    memory_row(1000 + i, "future", 0, 1),
                ]
            )
        rows.extend(
            [
                memory_row(1, "newer", 4, 3),
                memory_row(901, "evening", 1, 0),
                memory_row(902, "night", 1, 0),
            ]
        )
        with self.db.open() as db, db:
            db.executemany(
                "INSERT INTO memories(farm,turn,actor,text,vector) VALUES (?,?,?,?,?)",
                rows,
            )
        self.assertEqual(
            self.db.recall(1, "Ollie", "trout", 1000),
            ["night", "evening", "older", "newer"],
        )

    def test_unavailable_embedding_never_skips_to_model(self):
        self.embed.side_effect = TimeoutError
        with self.assertRaises(TimeoutError):
            self.d.plan(1, scene())
        self.ask.assert_not_called()

    def test_confirm_rolls_back_on_embed_failure(self):
        p = self.d.plan(1, scene())
        self.embed.side_effect = TimeoutError
        with self.assertRaises(TimeoutError):
            self.confirm(p)
        self.assertEqual(self.db.history(1, "", 100)[0], [])
        self.embed.side_effect = vectors
        self.confirm(p)
        self.assertEqual(len(self.db.history(1, "", 100)[0]), 2)

    def test_rejects_unknown_tools_bad_arguments_and_private_fields(self):
        for i, result in enumerate(
            [
                answer(
                    "water",
                    {"line": "ok", "goal": "water", "pace": "brief", "plot": "3,4"},
                ),
                answer(
                    "write_letter",
                    {"line": "ok", "goal": "water", "pace": "brief", "to": "Pip"},
                ),
                answer("edit_task", {"line": "ok"}),
                answer("water", {"line": "hi", "gold": 99}),
            ]
        ):
            self.ask.side_effect = None
            self.ask.return_value = result
            with self.assertRaises(ValueError):
                self.d.plan(1, scene(i))
        with self.assertRaises(ValueError):
            self.d.plan(1, dict(scene(), tasks=[]))
        self.assertEqual(self.db.history(1, "", 100)[0], [])

    def test_budget_busy_and_cap_survive_restart(self):
        self.d.limit = 1
        req = {"farm": 1, "op": "plan", "scene": scene()}
        with self.v.lock:
            self.assertEqual(self.v.request(req)["state"], "thinking")
        self.assertEqual(self.v.request(req)["state"], "ready")
        req["scene"] = scene(1)
        self.assertEqual(self.v.request(req)["state"], "limit")
        other = Village(Director(Store(self.path, self.embed), "secret", 1, self.ask))
        self.assertEqual(other.request(req)["state"], "limit")
        self.assertEqual(self.ask.call_count, 1)

    def test_missing_tool_response_retrieves_again_for_only_that_actor(self):
        def once(*args):
            if self.ask.call_count == 1:
                return {"choices": [{"message": {"content": "reply without tool"}}]}
            return model(*args)

        self.ask.side_effect = once
        p = self.d.plan(1, scene())
        self.assertEqual(self.ask.call_count, 2)
        self.assertEqual(self.embed.call_count, 2)
        self.assertEqual(p["beats"][-1]["actor"], "Pip")
        self.assertEqual(len(p["beats"]), 1)

    def test_online_backup_contains_only_confirmed_memories(self):
        from backup import snapshot

        self.path = Path(self.path.parent) / "village.sqlite"
        self.db = Store(self.path, self.embed)
        self.d.db = self.db
        p = self.d.plan(1, scene())
        snapshot(self.path.parent)
        self.confirm(p)
        snapshot(self.path.parent)
        previous = Store(self.path.with_name("previous.sqlite"), self.embed)
        latest = Store(self.path.with_name("latest.sqlite"), self.embed)
        self.assertEqual(len(previous.history(1, "", 100)[0]), 0)
        self.assertEqual(len(latest.history(1, "", 100)[0]), 2)
