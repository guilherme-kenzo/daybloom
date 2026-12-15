//! Per-phone credentials. Only the phone receives the full bearer token.
use crate::{now, ResultAny};
use axum::http::{header, HeaderMap};
use daybloom_pip_core::storage::atomic_write;
use sha2::{Digest, Sha256};
use std::{fs, path::Path};
use subtle::ConstantTimeEq;
use uuid::Uuid;

pub fn valid_dns(name: &str) -> bool {
    let Some((_, tld)) = name.rsplit_once('.') else {
        return false;
    };
    name.len() <= 253
        && tld.len() >= 2
        && tld.bytes().all(|b| b.is_ascii_lowercase())
        && !matches!(tld, "localhost" | "local" | "internal" | "lan" | "arpa")
        && name.split('.').all(|s| {
            (1..=63).contains(&s.len())
                && !s.starts_with('-')
                && !s.ends_with('-')
                && s.bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        })
}

fn valid_id(id: &str) -> bool {
    id.len() == 16 && id.bytes().all(|b| b.is_ascii_hexdigit())
}

fn digest(token: &[u8]) -> String {
    use std::fmt::Write;
    let mut out = String::with_capacity(64);
    for b in Sha256::digest(token) {
        write!(out, "{b:02x}").unwrap();
    }
    out
}

pub fn issue(root: &Path) -> ResultAny<String> {
    let dir = root.join("devices");
    fs::create_dir_all(&dir)?;
    let token = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let hash = digest(token.as_bytes());
    let path = dir.join(&hash[..16]);
    if path.exists() {
        return Err("Device ID collision".into());
    }
    atomic_write(&path, format!("{hash} {}", now()).as_bytes())?;
    Ok(token)
}

pub fn authenticate(root: &Path, headers: &HeaderMap) -> Option<String> {
    let token = headers
        .get(header::AUTHORIZATION)?
        .as_bytes()
        .strip_prefix(b"Bearer ")?;
    if token.len() != 64 || !token.iter().all(u8::is_ascii_hexdigit) {
        return None;
    }
    let hash = digest(token);
    let id = &hash[..16];
    let saved = fs::read_to_string(root.join("devices").join(id)).ok()?;
    let (expected, _) = saved.split_once(' ')?;
    bool::from(hash.as_bytes().ct_eq(expected.as_bytes())).then(|| id.to_owned())
}

pub fn list(root: &Path) -> ResultAny<()> {
    let dir = root.join("devices");
    if !dir.exists() {
        return Ok(());
    }
    for file in fs::read_dir(dir)? {
        let file = file?;
        let id = file.file_name().to_string_lossy().into_owned();
        if valid_id(&id) {
            let entry = fs::read_to_string(file.path())?;
            let timestamp = entry
                .split_once(' ')
                .ok_or("Malformed device record")?
                .1
                .parse::<u64>()?;
            println!("{id}  paired at {timestamp} (Unix time)");
        }
    }
    Ok(())
}

pub fn revoke(root: &Path, id: &str) -> ResultAny<()> {
    if !valid_id(id) {
        return Err("Invalid device ID".into());
    }
    let dir = root.join("devices");
    fs::remove_file(dir.join(id))?;
    fs::File::open(dir)?.sync_all()?;
    Ok(())
}
