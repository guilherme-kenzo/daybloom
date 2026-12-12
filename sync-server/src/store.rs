use axum::http::StatusCode;
use miniz_oxide::{deflate::compress_to_vec_zlib, inflate::decompress_to_vec_zlib_with_limit};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::HashSet, path::Path};
use uuid::Uuid;

pub const LIMIT: usize = 8 * 1024 * 1024;
pub type Result<T> = std::result::Result<T, StatusCode>;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Read {
    pub server: Option<Uuid>,
    pub base: Option<Uuid>,
    pub pending: Option<Uuid>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Write {
    pub server: Uuid,
    pub parent: Option<Uuid>,
    pub id: Uuid,
    pub doc: Value,
}

pub struct Store {
    db: Connection,
    id: String,
}

fn failure(e: rusqlite::Error) -> StatusCode {
    eprintln!("Database error: {e}");
    StatusCode::INTERNAL_SERVER_ERROR
}

fn validate(doc: &Value) -> bool {
    let valid_items = |key: &str, fields: &[&str]| {
        let mut ids = HashSet::new();
        doc[key].as_array().is_some_and(|list| {
            list.iter().all(|v| {
                v["id"]
                    .as_str()
                    .is_some_and(|id| !id.is_empty() && ids.insert(id))
                    && fields.iter().all(|f| v[*f].is_string())
                    && (key != "tasks"
                        || (matches!(v["status"].as_str(), Some("todo" | "doing" | "done"))
                            && v["priority"].as_u64().is_some_and(|p| p <= 3)))
            })
        })
    };
    let farm = &doc["farm"];
    doc["version"] == 1
        && doc.as_object().is_some_and(|o| {
            o.keys().all(|k| {
                matches!(
                    k.as_str(),
                    "version" | "tasks" | "goals" | "projects" | "sampleGoal" | "farm"
                )
            })
        })
        && valid_items("tasks", &["title", "notes", "date", "time", "project"])
        && valid_items("projects", &["name", "color"])
        && doc["goals"]
            .as_object()
            .is_some_and(|g| g.values().all(Value::is_string))
        && [
            "last",
            "started",
            "turn",
            "xp",
            "coins",
            "progressAt",
            "crops",
            "friendship",
        ]
        .iter()
        .all(|k| farm[*k].is_u64())
        && farm["paused"].is_boolean()
        && farm["elapsed"].is_number()
        && farm["log"].is_array()
        && farm["upgrades"].is_array()
        && farm["world"]["day"].is_u64()
        && farm["world"]["bag"].is_array()
        && farm["world"]["stats"].is_object()
}

fn unpack(db: &Connection, id: &str) -> Result<Value> {
    let (bytes, digest): (Vec<u8>, Vec<u8>) = db
        .query_row(
            "SELECT body, digest FROM revisions WHERE id=? AND body IS NOT NULL",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(failure)?;
    let bad = StatusCode::INTERNAL_SERVER_ERROR;
    let raw = decompress_to_vec_zlib_with_limit(&bytes, LIMIT).map_err(|_| bad)?;
    if Sha256::digest(&raw)[..] != digest {
        return Err(bad);
    }
    serde_json::from_slice(&raw).map_err(|_| bad)
}

fn known(db: &Connection, id: Uuid) -> Result<bool> {
    db.query_row(
        "SELECT EXISTS(SELECT 1 FROM revisions WHERE id=?)",
        [id.to_string()],
        |row| row.get(0),
    )
    .map_err(failure)
}

fn head(db: &Connection) -> Result<Option<String>> {
    db.query_row(
        "SELECT id FROM revisions ORDER BY seq DESC LIMIT 1",
        [],
        |row| row.get(0),
    )
    .optional()
    .map_err(failure)
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let db = Connection::open(path).map_err(failure)?;
        // Rollback journal keeps the quiescent workspace in one file. Readers
        // and writers are serialized in-process; IMMEDIATE also fences peers.
        db.execute_batch("PRAGMA synchronous=FULL;
            PRAGMA cache_size=-1024;
            CREATE TABLE IF NOT EXISTS identity(singleton INTEGER PRIMARY KEY CHECK(singleton=1), id TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS revisions(
                seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL,
                created INTEGER NOT NULL DEFAULT(unixepoch()),
                digest BLOB NOT NULL, body BLOB);
            CREATE INDEX IF NOT EXISTS snapshots ON revisions(seq) WHERE body IS NOT NULL;").map_err(failure)?;
        db.execute(
            "INSERT OR IGNORE INTO identity VALUES(1,?)",
            [Uuid::new_v4().to_string()],
        )
        .map_err(failure)?;
        let id = db
            .query_row("SELECT id FROM identity", [], |r| r.get(0))
            .map_err(failure)?;
        if let Some(h) = head(&db)? {
            unpack(&db, &h)?;
        }
        Ok(Self { db, id })
    }

    pub fn read(&mut self, req: Read) -> Result<Value> {
        let tx = self.db.transaction().map_err(failure)?;
        if req.server.is_some_and(|s| s.to_string() != self.id)
            || (matches!(req.base,Some(id) if !known(&tx,id)?))
        {
            return Err(StatusCode::PRECONDITION_FAILED);
        }
        let current = head(&tx)?;
        let accepted = matches!(req.pending,Some(id) if known(&tx,id)?);
        let mut reply = json!({"server":self.id,"head":current,"accepted":accepted});
        if current != req.base.map(|id| id.to_string()) {
            reply["doc"] = unpack(
                &tx,
                current.as_deref().ok_or(StatusCode::PRECONDITION_FAILED)?,
            )?;
        }
        Ok(reply)
    }

    pub fn write(&mut self, req: Write) -> Result<Value> {
        if req.server.to_string() != self.id {
            return Err(StatusCode::PRECONDITION_FAILED);
        }
        if !validate(&req.doc) {
            return Err(StatusCode::UNPROCESSABLE_ENTITY);
        }
        let raw = serde_json::to_vec(&req.doc).map_err(|_| StatusCode::BAD_REQUEST)?;
        if raw.len() > LIMIT {
            return Err(StatusCode::PAYLOAD_TOO_LARGE);
        }
        let digest = Sha256::digest(&raw);
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(failure)?;
        let id = req.id.to_string();
        let current = head(&tx)?;
        if current.as_ref() == Some(&id) && unpack(&tx, &id)? == req.doc {
            return Ok(json!({"head":id}));
        }
        if current != req.parent.map(|s| s.to_string()) || known(&tx, req.id)? {
            return Err(StatusCode::CONFLICT);
        }
        let body = compress_to_vec_zlib(&raw, 3);
        tx.execute(
            "INSERT INTO revisions(id,digest,body) VALUES(?,?,?)",
            params![id, &digest[..], body],
        )
        .map_err(failure)?;
        // Keep compact receipts indefinitely so even a laptop returning months
        // after a dropped acknowledgement can tell whether its write landed.
        tx.execute_batch(
            "UPDATE revisions SET body=NULL WHERE body IS NOT NULL AND
            seq NOT IN (SELECT seq FROM revisions WHERE body IS NOT NULL ORDER BY seq DESC LIMIT 64)
            AND seq NOT IN (SELECT max(seq) FROM revisions WHERE body IS NOT NULL
                AND created >= unixepoch('now','-30 days') GROUP BY created/86400);",
        )
        .map_err(failure)?;
        tx.commit().map_err(failure)?;
        Ok(json!({"head":id}))
    }

    pub fn history(&self) -> Result<()> {
        let mut query = self.db.prepare("SELECT id,datetime(created,'unixepoch'),length(body) FROM revisions WHERE body IS NOT NULL ORDER BY seq DESC").map_err(failure)?;
        let rows = query
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)?,
                ))
            })
            .map_err(failure)?;
        for row in rows {
            let (id, when, size) = row.map_err(failure)?;
            println!("{id}  {when} UTC  {size} bytes");
        }
        Ok(())
    }

    pub fn export(&self, id: &str) -> Result<()> {
        let mut doc = unpack(&self.db, id)?;
        for (k, v) in json!({"scene":"auto","motion":true,"station":1,"volume":0.4,"board":false})
            .as_object()
            .unwrap()
        {
            doc[k] = v.clone();
        }
        println!("{doc}");
        Ok(())
    }
}
