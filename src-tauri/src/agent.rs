use crate::pip::{self, Profile};
use daybloom_pip_core::agent::{cancel, run};
use std::sync::atomic::{AtomicBool, Ordering};

static RUNNING: AtomicBool = AtomicBool::new(false);

#[tauri::command]
pub fn cancel_agent() {
    cancel(true);
}

#[tauri::command]
pub async fn ask_agent(
    app: tauri::AppHandle,
    context: String,
    profile: Profile,
) -> Result<String, String> {
    use tauri::Manager;
    let root = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("assistant");
    if pip::current(&app)? != profile {
        return Err("Pip’s profile changed. Reopen Ask Pip and try again.".into());
    }
    if RUNNING.swap(true, Ordering::SeqCst) {
        return Err("Codex is still working.".into());
    }
    cancel(false);
    let result = tauri::async_runtime::spawn_blocking(move || run(root, context, profile)).await;
    RUNNING.store(false, Ordering::SeqCst);
    result.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;
    use std::env;
    #[test]
    #[ignore = "uses the signed-in Codex subscription"]
    fn live_follow_up() {
        let root = env::temp_dir()
            .join("daybloom-chat")
            .join(std::process::id().to_string());
        let mut context = serde_json::json!({
            "today":"2026-12-12", "tomorrow":"2026-12-13", "tasks":[], "projects":[],
            "request":"Let's brainstorm. My two ideas are to plant basil and to bake sourdough, in that order. Give me a quick benefit of each in the same order. Don't create tasks yet."
        });
        let first = run(root.clone(), context.to_string(), Profile::default()).unwrap();
        let first: Value = serde_json::from_str(&first).unwrap();
        assert!(first["actions"].as_array().unwrap().is_empty());
        context["conversation"] = serde_json::json!([
            {"from":"you","text":context["request"]},
            {"from":"pip","text":first["message"]}
        ]);
        context["request"] = "Add just my second idea as a task for tomorrow.".into();
        let next = run(root, context.to_string(), Profile::default()).unwrap();
        let next: Value = serde_json::from_str(&next).unwrap();
        let actions = next["actions"].as_array().unwrap();
        assert_eq!(actions.len(), 1);
        assert_eq!(actions[0]["kind"], "create");
        assert_eq!(actions[0]["date"], "2026-12-13");
        assert!(actions[0]["title"]
            .as_str()
            .unwrap()
            .to_lowercase()
            .contains("sourdough"));
    }
    #[test]
    #[ignore = "requires the four Pip integrations on a signed-in Mac"]
    fn default_access() {
        let root = env::temp_dir()
            .join("daybloom-access")
            .join(std::process::id().to_string());
        let plan = run(root, r#"{"tasks":[],"request":"Check tool availability. Use tool discovery for Google Calendar search_events and create_event, then for Gmail search_emails and Linear list_issues. Also check Obsidian search_notes/write_note, Telegram search_messages/send_message, email-fedora list_emails_metadata/send_email and shell exec_command. Do not invoke the discovered tools or read any files. List all the available names exactly as exposed. Do not mention unavailable ones. No task changes."}"#.into(), Profile::default()).unwrap();
        let json: Value = serde_json::from_str(&plan).unwrap();
        let text = json["message"].as_str().unwrap();
        println!("{text}");
        assert!(json["actions"].as_array().unwrap().is_empty());
        for name in [
            "search_notes",
            "search_messages",
            "list_emails_metadata",
            "search_events",
        ] {
            assert!(text.contains(name), "missing {name}");
        }
        for name in [
            "write_note",
            "send_message",
            "send_email",
            "create_event",
            "exec_command",
            "gmail_search_emails",
            "linear_list_issues",
        ] {
            assert!(!text.contains(name), "unexpected {name}");
        }
    }

    #[test]
    #[ignore = "uses the signed-in Codex subscription"]
    fn connected_tools() {
        let root = env::temp_dir()
            .join("daybloom-connected")
            .join(std::process::id().to_string());
        let plan=run(root,r#"{"tasks":[],"request":"Use the read-only shell command printf DAYBLOOM_OK, include its exact output in your answer, and name one configured MCP server visible to you, without calling it. Do not change tasks or inspect files."}"#.into(), Profile{shell:true,..Profile::default()}).unwrap();
        let json: Value = serde_json::from_str(&plan).unwrap();
        println!("{}", json["message"]);
        assert!(json["message"].as_str().unwrap().contains("DAYBLOOM_OK"));
        assert!(json["actions"].as_array().unwrap().is_empty());
    }

    #[test]
    #[ignore = "uses the signed-in Codex subscription"]
    fn live_plan() {
        let root = env::temp_dir()
            .join("daybloom-test")
            .join(std::process::id().to_string());
        let plan=run(root,r#"{"today":"2026-12-11","tasks":[{"id":"test","title":"Wash berries","status":"todo"}],"projects":[],"request":"Mark Wash berries complete and add Bake a cake for tomorrow."}"#.into(), Profile{enabled:false,..Profile::default()}).unwrap();
        println!("{plan}");
        let json: Value = serde_json::from_str(&plan).unwrap();
        let actions = json["actions"].as_array().unwrap();
        assert!(actions
            .iter()
            .any(|a| a["kind"] == "update" && a["id"] == "test" && a["status"] == "done"));
        assert!(actions
            .iter()
            .any(|a| a["kind"] == "create" && a["date"] == "2026-12-12"));
    }
}
