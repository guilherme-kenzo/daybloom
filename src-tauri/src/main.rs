#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod agent;
mod storage;
use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            agent::ask_agent,
            agent::cancel_agent,
            storage::load,
            storage::save,
            storage::export_workspace,
            storage::import_workspace
        ])
        .run(tauri::generate_context!())
        .expect("could not launch Daybloom")
}
