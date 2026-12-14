//! Pip's per-device access policy. Never copy a user's Codex config or credentials
//! into a workspace, a generated profile, a prompt, or the Codex command line.
use crate::storage;
use serde::{Deserialize, Serialize};
use std::{
    env, fs, io,
    path::{Path, PathBuf},
    process::Command,
};
use toml::Value;

const FILE: &str = "pip-profile.json";
const CALENDAR: &str = "connector_947e0d954944416db111db556030eea6";
const CALENDAR_TOOLS: &[&str] = &[
    "search_events",
    "read_event",
    "batch_read_event",
    "list_calendars",
    "get_availability",
];
const SERVERS: &[(&str, &str, &[&str])] = &[
    (
        "obsidian",
        "obsidian",
        &[
            "get_frontmatter",
            "get_note_outline",
            "get_notes_info",
            "get_vault_stats",
            "list_all_tags",
            "list_directory",
            "read_multiple_notes",
            "read_note",
            "read_note_lines",
            "search_notes",
        ],
    ),
    (
        "telegram",
        "telegram-fedora",
        &[
            "get_chat_history",
            "get_contacts",
            "get_me",
            "list_chats",
            "search_chats",
            "search_messages",
        ],
    ),
    (
        "email",
        "email-fedora",
        &[
            "list_available_accounts",
            "list_emails_metadata",
            "list_mailboxes",
            "get_emails_content",
            "list_email_tags",
        ],
    ),
];

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Profile {
    pub enabled: bool,
    pub obsidian: bool,
    pub telegram: bool,
    pub email: bool,
    pub calendar: bool,
    pub shell: bool,
}

impl Default for Profile {
    fn default() -> Self {
        Self {
            enabled: true,
            obsidian: true,
            telegram: true,
            email: true,
            calendar: true,
            shell: false,
        }
    }
}

impl Profile {
    fn selected(self, id: &str) -> bool {
        self.enabled
            && match id {
                "obsidian" => self.obsidian,
                "telegram" => self.telegram,
                "email" => self.email,
                "calendar" => self.calendar,
                _ => false,
            }
    }
}

pub fn read(dir: &Path) -> Result<Profile, String> {
    match fs::read(dir.join(FILE)) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| {
            "Pip’s saved profile is damaged. Choose new settings to replace it.".into()
        }),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Profile::default()),
        Err(_) => Err("Could not read Pip’s profile.".into()),
    }
}

pub fn write(dir: &Path, profile: Profile) -> Result<(), String> {
    storage::atomic_write(
        &dir.join(FILE),
        &serde_json::to_vec_pretty(&profile).map_err(|e| e.to_string())?,
    )
}

fn config() -> Result<Value, String> {
    let home = env::var_os("CODEX_HOME")
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(|p| PathBuf::from(p).join(".codex")))
        .ok_or("Couldn't find the Codex configuration folder.")?;
    let mut cfg = parse(&home.join("config.toml"))?;
    // Optional host-specific stdio adapters. Never modify the login's Codex configuration.
    if let Some(path) = env::var_os("DAYBLOOM_PIP_CONFIG") {
        let extra = parse(Path::new(&path))?;
        for &(_, name, _) in SERVERS {
            if let Some(def) = field(&extra, &["mcp_servers", name]) {
                let servers = cfg
                    .as_table_mut()
                    .ok_or("Invalid Codex settings")?
                    .entry("mcp_servers")
                    .or_insert_with(|| Value::Table(Default::default()));
                servers
                    .as_table_mut()
                    .ok_or("Invalid MCP settings")?
                    .entry(name)
                    .or_insert_with(|| def.clone());
            }
        }
    }
    Ok(cfg)
}

fn parse(path: &Path) -> Result<Value, String> {
    match fs::read_to_string(path) {
        Ok(s) => toml::from_str(&s).map_err(|_| {
            "Couldn’t parse Codex config.toml. Check the file or turn MCP off.".into()
        }),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Value::Table(Default::default())),
        Err(_) => Err("Couldn’t read Codex config.toml. Check the file or turn MCP off.".into()),
    }
}

fn field<'a>(root: &'a Value, path: &[&str]) -> Option<&'a Value> {
    path.iter().try_fold(root, |v, k| v.get(*k))
}

fn allowed(root: &Value, path: &[&str], default: bool) -> bool {
    field(root, path).map_or(default, |v| v.as_bool() == Some(true))
}

fn local_tools<'a>(config: &Value, name: &str, tools: &'a [&'a str]) -> Vec<&'a str> {
    let Some(server) = field(config, &["mcp_servers", name]) else {
        return vec![];
    };
    if !allowed(server, &["enabled"], true)
        || server.get("command").and_then(Value::as_str).is_none()
    {
        return vec![];
    }
    tools
        .iter()
        .copied()
        .filter(|t| {
            let matches = |key: &str, default: bool| {
                server.get(key).map_or(default, |v| {
                    v.as_array().map_or(!default, |array| {
                        array.iter().any(|s| s.as_str() == Some(*t))
                    })
                })
            };
            matches("enabled_tools", true) && !matches("disabled_tools", false)
        })
        .collect()
}

fn calendar_tools(config: &Value) -> Vec<&'static str> {
    if !allowed(config, &["features", "apps"], true)
        || !allowed(
            config,
            &["apps", CALENDAR, "enabled"],
            allowed(config, &["apps", "_default", "enabled"], true),
        )
    {
        return vec![];
    }
    let default = allowed(config, &["apps", CALENDAR, "default_tools_enabled"], true);
    CALENDAR_TOOLS
        .iter()
        .copied()
        .filter(|t| allowed(config, &["apps", CALENDAR, "tools", t, "enabled"], default))
        .collect()
}

#[derive(Serialize)]
pub struct Settings {
    profile: Profile,
    available: Vec<&'static str>,
    warning: Option<String>,
}

pub fn settings(profile: Profile) -> Settings {
    let mut available = vec![];
    let warning = match config() {
        Ok(cfg) => {
            for &(id, name, tools) in SERVERS {
                if !local_tools(&cfg, name, tools).is_empty() {
                    available.push(id);
                }
            }
            if !calendar_tools(&cfg).is_empty() {
                available.push("calendar");
            }
            None
        }
        Err(message) => Some(message),
    };
    Settings {
        profile,
        available,
        warning,
    }
}

pub fn configure(cmd: &mut Command, profile: Profile) -> Result<(), String> {
    let cfg = if profile.enabled {
        config()?
    } else {
        Value::Table(Default::default())
    };
    let exe = env::current_exe().map_err(|e| e.to_string())?;
    // Live desktop tests run the matching app binary for MCP stdio.
    let exe = if exe.parent().and_then(Path::file_name) == Some(std::ffi::OsStr::new("deps"))
        && exe
            .file_name()
            .is_some_and(|n| n.to_string_lossy().starts_with("daybloom-"))
    {
        exe.parent()
            .unwrap()
            .parent()
            .unwrap()
            .join(format!("daybloom{}", env::consts::EXE_SUFFIX))
    } else {
        exe
    };
    configure_with(cmd, profile, &cfg, &exe)
}

fn configure_with(
    cmd: &mut Command,
    profile: Profile,
    cfg: &Value,
    exe: &Path,
) -> Result<(), String> {
    cmd.args([
        "--ignore-user-config",
        "--disable",
        "plugins",
        "--disable",
        "hooks",
        "-c",
        "web_search=\"disabled\"",
    ]);
    if !profile.shell {
        cmd.args(["--disable", "shell_tool", "--disable", "unified_exec"]);
    }
    let calendar = calendar_tools(cfg);
    if profile.selected("calendar") && !calendar.is_empty() {
        cmd.args(["--enable", "apps", "-c", "apps._default.enabled=false"]);
        for (key, value) in [
            ("enabled", true),
            ("destructive_enabled", false),
            ("default_tools_enabled", false),
        ] {
            cmd.arg("-c").arg(format!("apps.{CALENDAR}.{key}={value}"));
        }
        for t in calendar {
            cmd.arg("-c")
                .arg(format!("apps.{CALENDAR}.tools.{t}.enabled=true"));
        }
    } else {
        cmd.args(["--disable", "apps"]);
    }
    for &(id, name, tools) in SERVERS {
        if !profile.selected(id) {
            continue;
        }
        let filtered = local_tools(cfg, name, tools);
        if filtered.is_empty() {
            continue;
        }
        let command = serde_json::to_string(exe).map_err(|e| e.to_string())?;
        let list = serde_json::to_string(&filtered).map_err(|e| e.to_string())?;
        cmd.arg("-c").arg(format!(r#"mcp_servers.{name}={{command={command},args=["--pip-mcp","{name}"],enabled_tools={list},startup_timeout_sec=30}}"#));
    }
    Ok(())
}

// A short-lived stdio entry point, before the single-instance GUI starts.
// Codex spawns this process. Resolve the trusted local command here so even a
// server with private arguments doesn't expose them in Codex's argv or logs.
pub fn launch_server() -> Option<i32> {
    let mut args = env::args_os().skip(1);
    if args.next()?.to_str() != Some("--pip-mcp") {
        return None;
    }
    let result = (|| {
        let name = args.next()?.into_string().ok()?;
        let (_, _, tools) = SERVERS.iter().find(|(_, n, _)| *n == name)?;
        let cfg = config().ok()?;
        if local_tools(&cfg, &name, tools).is_empty() {
            return None;
        }
        let server = field(&cfg, &["mcp_servers", &name])?;
        let mut child = Command::new(server.get("command")?.as_str()?);
        if let Some(values) = server.get("args") {
            for value in values.as_array()? {
                child.arg(value.as_str()?);
            }
        }
        if let Some(cwd) = server.get("cwd") {
            child.current_dir(cwd.as_str()?);
        }
        if let Some(values) = server.get("env") {
            for (key, value) in values.as_table()? {
                child.env(key, value.as_str()?);
            }
        }
        #[cfg(unix)]
        {
            use std::os::unix::process::CommandExt;
            let _ = child.exec();
            None::<i32>
        }
        #[cfg(not(unix))]
        {
            child.status().ok()?.code()
        }
    })();
    Some(result.unwrap_or(1))
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    fn flags(profile: Profile, raw: &str) -> String {
        let mut cmd = Command::new("codex");
        let cfg = toml::from_str(raw).unwrap();
        configure_with(
            &mut cmd,
            profile,
            &cfg,
            Path::new("/Apps/Daybloom Beta.app/bin/daybloom"),
        )
        .unwrap();
        cmd.get_args()
            .map(|a| a.to_str().unwrap())
            .collect::<Vec<_>>()
            .join(" ")
    }

    #[test]
    fn profile_is_local_private_and_corruption_never_grants_access() {
        let dir = env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&dir).unwrap();
        let mut profile = read(&dir).unwrap();
        assert!(
            profile.enabled
                && !profile.shell
                && profile.calendar
                && profile.obsidian
                && profile.telegram
                && profile.email
        );
        profile.enabled = false;
        profile.email = false;
        write(&dir, profile).unwrap();
        assert_eq!(read(&dir).unwrap(), profile);
        let path = dir.join(FILE);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        fs::write(&path, br#"{"enabled":true}"#).unwrap();
        assert!(read(&dir).is_err());
        fs::write(&path, b"broken").unwrap();
        assert!(read(&dir).is_err());
        fs::remove_dir_all(dir).unwrap();
    }

    const CONFIG: &str = r#"
        [mcp_servers.obsidian]
        command = "/test/private-command"
        args = ["secret"]
        env = {API_KEY="secret"}
        [mcp_servers.telegram-fedora]
        command="ssh"
        [mcp_servers.email-fedora]
        command="ssh"
        [mcp_servers.unknown]
        command="other"
    "#;

    #[test]
    fn only_curated_reads_reach_codex_with_no_secrets() {
        let args = flags(Profile::default(), CONFIG);
        for key in [
            "--ignore-user-config",
            "--disable hooks",
            "--disable plugins",
            "--disable shell_tool",
            "--disable unified_exec",
            "apps._default.enabled=false",
            "default_tools_enabled=false",
            "tools.search_events.enabled=true",
            "search_notes",
            "search_messages",
            "list_emails_metadata",
        ] {
            assert!(args.contains(key), "missing {key}");
        }
        for key in [
            "private-command",
            "secret",
            "unknown",
            "create_event",
            "send_message",
            "mark_read",
            "delete_emails",
            "send_email",
            "write_note",
            "delete_note",
        ] {
            assert!(!args.contains(key), "unexpected {key}");
        }
    }

    #[test]
    fn no_services_start_after_master_switch_off_and_shell_is_independent() {
        for shell in [true, false] {
            let args = flags(
                Profile {
                    enabled: false,
                    shell,
                    ..Profile::default()
                },
                CONFIG,
            );
            assert!(args.contains("--disable apps") && !args.contains("mcp_servers."));
            assert_eq!(args.contains("--disable shell_tool"), !shell);
        }
    }

    #[test]
    fn custom_selection_only_shares_allowed_tools() {
        let args = flags(
            Profile {
                telegram: false,
                calendar: false,
                ..Profile::default()
            },
            CONFIG,
        );
        assert!(!args.contains("telegram") && !args.contains("search_events"));
        assert!(
            args.contains("--disable apps")
                && args.contains("search_notes")
                && args.contains("list_mailboxes")
        );
    }

    #[test]
    fn codex_can_further_restrict_or_disable_each_source() {
        let cfg = format!(
            r#"
            [mcp_servers.obsidian]
            command="test"
            enabled_tools=["read_note","search_notes","write_note"]
            disabled_tools=["search_notes"]
            [mcp_servers.telegram-fedora]
            command="ssh"
            enabled=false
            [mcp_servers.email-fedora]
            command="ssh"
            enabled_tools=[]
            [apps.{CALENDAR}.tools.search_events]
            enabled=false
        "#
        );
        let args = flags(Profile::default(), &cfg);
        assert!(args.contains("read_note") && args.contains("tools.read_event.enabled=true"));
        for key in [
            "search_notes",
            "write_note",
            "get_note_outline",
            "telegram-fedora",
            "email-fedora",
            "search_events",
        ] {
            assert!(!args.contains(key));
        }
        let args = flags(Profile::default(), "[features]\napps=false");
        assert!(args.contains("--disable apps") && !args.contains("mcp_servers."));
    }
}
