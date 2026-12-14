use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri_plugin_updater::{Update, UpdaterExt};

static INSTALLED: AtomicBool = AtomicBool::new(false);
static INSTALLING: AtomicBool = AtomicBool::new(false);
const RELEASES: &str = "https://github.com/guilherme-kenzo/daybloom/releases/download/";

fn expected_url(version: &str, url: &str) -> bool {
    url == format!("{RELEASES}v{version}/Daybloom-{version}-macos-arm64.app.tar.gz")
}

async fn latest(app: &tauri::AppHandle, timeout: u64) -> Result<Option<Update>, String> {
    if !cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        return Err("Updates currently support Apple silicon and Android.".into());
    }
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(timeout))
        .build()
        .map_err(|_| "Could not configure the updater.")?;
    let next = updater
        .check()
        .await
        .map_err(|_| "Couldn’t check GitHub Releases. Try again later.")?;
    if let Some(update) = &next {
        if !expected_url(&update.version, update.download_url.as_str()) {
            return Err("Unexpected release location. The update was blocked.".into());
        }
    }
    Ok(next)
}

#[tauri::command]
pub async fn update_check(app: tauri::AppHandle) -> Result<Option<Value>, String> {
    Ok(latest(&app, 18)
        .await?
        .map(|u| json!({"version":u.version, "notes":u.body.unwrap_or_default()})))
}

async fn install(app: &tauri::AppHandle, version: &str) -> Result<&'static str, String> {
    let update = latest(app, 120)
        .await?
        .filter(|update| update.version == version)
        .ok_or("The release changed. Check for updates again.")?;
    update.download_and_install(|_, _| {}, || {}).await
        .map_err(|_| "Couldn’t download, verify or install Daybloom. Check your connection and app folder permissions.")?;
    INSTALLED.store(true, Ordering::SeqCst);
    Ok("restart")
}

#[tauri::command]
pub async fn update_install(
    app: tauri::AppHandle,
    version: String,
) -> Result<&'static str, String> {
    if INSTALLING.swap(true, Ordering::SeqCst) {
        return Err("An update is already running.".into());
    }
    let result = install(&app, &version).await;
    INSTALLING.store(false, Ordering::SeqCst);
    result
}

#[tauri::command]
pub fn update_restart(app: tauri::AppHandle) -> Result<(), String> {
    if !INSTALLED.load(Ordering::SeqCst) {
        return Err("Install an update first.".into());
    }
    app.request_restart();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn releases_are_bound_to_version_and_repository() {
        let url = format!("{RELEASES}v0.9.0/Daybloom-0.9.0-macos-arm64.app.tar.gz");
        assert!(expected_url("0.9.0", &url));
        assert!(!expected_url("0.9.1", &url));
        assert!(!expected_url(
            "0.9.0",
            &url.replace("github.com", "example.com")
        ));
        assert!(!expected_url("0.9.0", &url.replace("arm64", "intel")));
    }
}
