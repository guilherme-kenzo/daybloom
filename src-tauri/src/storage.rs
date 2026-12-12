use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

fn directory(app: &AppHandle) -> Result<PathBuf, String> {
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
#[tauri::command]
pub fn save(app: AppHandle, data: String) -> Result<(), String> {
    let dir = directory(&app)?;
    let source = dir.join("workspace.json");
    let temp = dir.join("workspace.tmp");
    fs::write(&temp, data).map_err(|e| e.to_string())?;
    if source.exists() {
        fs::copy(&source, dir.join("workspace.previous.json")).map_err(|e| e.to_string())?;
    }
    fs::rename(temp, source).map_err(|e| e.to_string())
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
