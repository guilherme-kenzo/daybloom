//! Chats are local to this installation and never enter a workspace or sync payload.
use crate::storage::{atomic_write, directory};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
};
use tauri::AppHandle;
use uuid::Uuid;

#[derive(Serialize, Deserialize)]
pub struct Summary {
    id: String,
    title: String,
    updated: u64,
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let path = directory(app)?.join("pip-chats");
    fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    Ok(path)
}

fn file(dir: &Path, id: &str) -> Result<PathBuf, String> {
    let key = Uuid::parse_str(id).map_err(|_| "Invalid chat ID.")?;
    Ok(dir.join(format!("{key}.json")))
}

fn summary(raw: &str, id: &str) -> Result<Summary, String> {
    // Serde skips the transcript while building the sidebar.
    let header: Summary = serde_json::from_str(raw).map_err(|_| "Unreadable chat.")?;
    if header.id != id {
        return Err("Mismatched chat ID.".into());
    }
    Ok(header)
}

fn list(dir: &Path) -> Result<Vec<Summary>, String> {
    let mut entries = vec![];
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.extension().is_none_or(|ext| ext != "json") {
            continue;
        }
        let Some(id) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        if file(dir, id).as_ref() != Ok(&path) {
            continue;
        }
        let header = fs::read_to_string(&path)
            .map_err(|e| e.to_string())
            .and_then(|raw| summary(&raw, id));
        // A damaged thread must not hide other chats or be silently replaced.
        entries.push(header.unwrap_or_else(|_| Summary {
            id: id.into(),
            title: "Unreadable chat".into(),
            updated: 0,
        }));
    }
    entries.sort_by_key(|s| std::cmp::Reverse(s.updated));
    Ok(entries)
}

#[tauri::command]
pub async fn pip_chat_index(app: AppHandle) -> Result<Vec<Summary>, String> {
    list(&folder(&app)?)
}
#[tauri::command]
pub async fn pip_chat_read(app: AppHandle, id: String) -> Result<String, String> {
    fs::read_to_string(file(&folder(&app)?, &id)?).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn pip_chat_save(app: AppHandle, id: String, raw: String) -> Result<(), String> {
    summary(&raw, &id)?;
    atomic_write(&file(&folder(&app)?, &id)?, raw.as_bytes())
}
#[tauri::command]
pub async fn pip_chat_delete(app: AppHandle, id: String) -> Result<(), String> {
    match fs::remove_file(file(&folder(&app)?, &id)?) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn separate_private_chats_and_recovery() {
        let dir = std::env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&dir).unwrap();
        let id = Uuid::new_v4().to_string();
        let path = file(&dir, &id).unwrap();
        assert!(file(&dir, "../workspace").is_err());
        let raw =
            serde_json::json!({"id":id,"updated":42,"title":"Shopping","messages":["private"]})
                .to_string();
        assert!(summary(&raw, "different").is_err());
        atomic_write(&path, raw.as_bytes()).unwrap();
        let damaged = file(&dir, &Uuid::new_v4().to_string()).unwrap();
        atomic_write(&damaged, b"{").unwrap();
        atomic_write(&dir.join("unrelated.json"), b"{}").unwrap();
        let headers = list(&dir).unwrap();
        assert_eq!(headers.len(), 2);
        assert_eq!(headers[0].id, id);
        assert!(!serde_json::to_string(&headers).unwrap().contains("private"));
        fs::remove_file(&path).unwrap();
        assert_eq!(fs::read(&damaged).unwrap(), b"{");
        fs::remove_dir_all(dir).unwrap();
    }
}
