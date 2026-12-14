#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod agent;
mod chats;
use daybloom_pip_core::mobile;
mod pip;
mod storage;
mod sync;
mod updates;
mod voice;
use tauri::Manager;

fn main() {
    if std::env::args().nth(1).as_deref() == Some("--mobile-pip") {
        std::process::exit(mobile::serve());
    }
    if let Some(status) = pip::launch_server() {
        std::process::exit(status);
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            voice::dictate,
            voice::dictate_stop,
            updates::update_check,
            updates::update_install,
            updates::update_restart,
            agent::ask_agent,
            agent::cancel_agent,
            chats::pip_chat_index,
            chats::pip_chat_read,
            chats::pip_chat_save,
            chats::pip_chat_delete,
            pip::pip_profile,
            pip::save_pip_profile,
            storage::load,
            storage::save,
            storage::export_workspace,
            storage::import_workspace,
            sync::sync_settings,
            sync::sync_connect,
            sync::sync_disconnect,
            sync::sync_request,
            sync::sync_backups
        ])
        .run(tauri::generate_context!())
        .expect("could not launch Daybloom")
}
