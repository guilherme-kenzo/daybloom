use crate::storage;
pub use daybloom_pip_core::pip::{launch_server, Profile};
use daybloom_pip_core::pip::{read, settings, write, Settings};
use tauri::AppHandle;

pub fn current(app: &AppHandle) -> Result<Profile, String> {
    read(&storage::directory(app)?)
}

#[tauri::command]
pub fn pip_profile(app: AppHandle) -> Result<Settings, String> {
    current(&app).map(settings)
}

#[tauri::command]
pub fn save_pip_profile(app: AppHandle, profile: Profile) -> Result<Settings, String> {
    write(&storage::directory(&app)?, profile)?;
    Ok(settings(profile))
}
