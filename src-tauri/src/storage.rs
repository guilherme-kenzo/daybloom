use std::path::PathBuf;
use std::{
    fs,
    io::Write,
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use uuid::Uuid;

pub(crate) fn directory(app: &AppHandle) -> Result<PathBuf, String> {
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    Ok(root)
}
#[tauri::command]
pub fn load(app: AppHandle) -> Result<Option<String>, String> {
    let path = directory(&app)?.join("workspace.json");
    match fs::read_to_string(path) {
        Ok(data) => Ok(Some(data)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}
pub(crate) fn atomic_write(path: &Path, data: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let write = || -> std::io::Result<()> {
        let mut f = options.open(&tmp)?;
        f.write_all(data)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, path)?;
        #[cfg(unix)]
        fs::File::open(path.parent().unwrap())?.sync_all()?;
        Ok(())
    };
    write().map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })
}

fn archive(dir: &Path, data: &str, conflict: bool) -> Result<(), String> {
    let dir = dir.join("sync-backups");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let prefix = if conflict {
        "conflict-"
    } else {
        "before-sync-"
    };
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis();
    let path = dir.join(format!("{prefix}{now}-{}.json", Uuid::new_v4()));
    atomic_write(&path, data.as_bytes())?;
    let mut files: Vec<_> = fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .flatten()
        .map(|f| f.path())
        .filter(|p| {
            p.file_name()
                .and_then(|s| s.to_str())
                .is_some_and(|s| s.starts_with(prefix) && s.ends_with(".json"))
        })
        .collect();
    files.sort_unstable();
    for old in files.into_iter().rev().skip(20) {
        let _ = fs::remove_file(old);
    }
    Ok(())
}

#[tauri::command]
pub fn save(
    app: AppHandle,
    data: String,
    backup: Option<String>,
    conflict: Option<bool>,
) -> Result<(), String> {
    let dir = directory(&app)?;
    if let Some(raw) = backup {
        archive(&dir, &raw, conflict.unwrap_or(false))?;
    }
    let source = dir.join("workspace.json");
    if source.try_exists().map_err(|e| e.to_string())? {
        atomic_write(
            &dir.join("workspace.previous.json"),
            &fs::read(&source).map_err(|e| e.to_string())?,
        )?;
    }
    atomic_write(&source, data.as_bytes())
}

#[tauri::command]
pub async fn export_workspace(app: AppHandle, data: String) -> Result<bool, String> {
    let dest = app
        .dialog()
        .file()
        .add_filter("Daybloom backup", &["json"])
        .set_file_name("daybloom-backup.json")
        .blocking_save_file();
    if let Some(file) = dest {
        fs::write(file.into_path().map_err(|e| e.to_string())?, data).map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        Ok(false)
    }
}
#[tauri::command]
pub async fn import_workspace(app: AppHandle) -> Result<Option<String>, String> {
    let src = app
        .dialog()
        .file()
        .add_filter("Daybloom backup", &["json"])
        .blocking_pick_file();
    if let Some(file) = src {
        fs::read_to_string(file.into_path().map_err(|e| e.to_string())?)
            .map(Some)
            .map_err(|e| e.to_string())
    } else {
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn private_atomic_replacements_and_independent_backup_rotation() {
        let dir = std::env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&dir).unwrap();
        let path = dir.join("workspace.json");
        atomic_write(&path, b"old").unwrap();
        atomic_write(&path, b"new").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"new");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        archive(&dir, "original", true).unwrap();
        for _ in 0..22 {
            archive(&dir, "backup", false).unwrap();
        }
        let copies: Vec<_> = fs::read_dir(dir.join("sync-backups"))
            .unwrap()
            .flatten()
            .collect();
        assert_eq!(copies.len(), 21);
        assert!(copies
            .iter()
            .any(|p| fs::read_to_string(p.path()).unwrap() == "original"));
        fs::remove_dir_all(dir).unwrap();
    }
}
