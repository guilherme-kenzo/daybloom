use crate::storage::{atomic_write, directory};
use reqwest::{redirect::Policy, Client, Url};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{fs, path::Path, sync::OnceLock, time::Duration};
use tauri::AppHandle;
use uuid::Uuid;

const MAX: usize = 8 * 1024 * 1024 + 1024;
const CONFIG: &str = "sync-connection.json";

#[derive(Serialize, Deserialize)]
struct Connection {
    url: String,
    token: String,
    server: String,
}

fn endpoint(input: &str) -> Result<String, String> {
    let url = Url::parse(input.trim()).map_err(|_| "Enter a complete server URL.")?;
    let local = matches!(url.host_str(), Some("127.0.0.1" | "[::1]" | "localhost"));
    if !(url.scheme() == "https" || (local && url.scheme() == "http"))
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("Use an HTTPS server URL without credentials, query or fragment. HTTP is allowed on loopback only.".into());
    }
    Ok(url.as_str().trim_end_matches('/').to_owned())
}

impl Connection {
    fn village_key(&self) -> String {
        let key = format!("daybloom-village-v1:{}:{}", self.server, self.token);
        hex::encode(Sha256::digest(key.as_bytes()))
    }
    fn load(dir: &Path) -> Result<Option<Self>, String> {
        match fs::read(dir.join(CONFIG)) {
            Ok(data) => serde_json::from_slice(&data).map(Some).map_err(|_| {
                "Cannot read the sync configuration. Disconnect and reconnect.".into()
            }),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }
    fn public(&self) -> Value {
        json!({"url":self.url,"server":self.server})
    }

    async fn request(&self, action: &str, body: Value) -> Result<Value, String> {
        if !matches!(action, "read" | "write" | "village")
            || (!self.server.is_empty() && body["server"] != self.server)
        {
            return Err("The sync connection has changed.".into());
        }
        static CLIENT: OnceLock<Result<Client, String>> = OnceLock::new();
        let client = CLIENT
            .get_or_init(|| {
                Client::builder()
                    .redirect(Policy::none())
                    .connect_timeout(Duration::from_secs(5))
                    .timeout(Duration::from_secs(25))
                    .pool_idle_timeout(Duration::from_secs(55))
                    .build()
                    .map_err(|_| "Cannot initialize the network client.".into())
            })
            .as_ref()
            .map_err(Clone::clone)?;
        let raw = serde_json::to_vec(&body).map_err(|_| "Invalid sync request.")?;
        let too_large = "Workspace exceeds the 8 MiB sync limit.";
        if raw.len() > MAX {
            return Err(too_large.into());
        }
        let url = format!("{}/v1/{action}", endpoint(&self.url)?);
        let mut response = client
            .post(url)
            .bearer_auth(if action == "village" {
                self.village_key()
            } else {
                self.token.clone()
            })
            .header("Content-Type", "application/json")
            .body(raw)
            .send()
            .await
            .map_err(|_| "Server unreachable. Check the address, network and TLS certificate.")?;
        match response.status().as_u16() {
            200 => (),
            401 | 403 => return Err("Access denied. Check your sync token.".into()),
            409 => return Err("stale".into()),
            412 => {
                return Err(
                    "The server identity or history changed. Sync stopped to protect your data."
                        .into(),
                )
            }
            413 => return Err(too_large.into()),
            400 | 422 => {
                return Err("The server rejected the workspace. Check both versions.".into())
            }
            code => return Err(format!("Sync server returned HTTP {code}.")),
        }
        let mut data = Vec::new();
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|_| "Incomplete sync response.")?
        {
            if data.len() + chunk.len() > MAX {
                return Err(too_large.into());
            }
            data.extend_from_slice(&chunk);
        }
        serde_json::from_slice(&data).map_err(|_| "Invalid sync response.".into())
    }
}

#[tauri::command]
pub fn sync_settings(app: AppHandle) -> Result<Option<Value>, String> {
    Ok(Connection::load(&directory(&app)?)?.map(|c| c.public()))
}

#[tauri::command]
pub async fn sync_connect(app: AppHandle, url: String, token: String) -> Result<Value, String> {
    let mut config = Connection {
        url: endpoint(&url)?,
        token: token.trim().into(),
        server: String::new(),
    };
    if !(32..=256).contains(&config.token.len())
        || !config.token.bytes().all(|b| b.is_ascii_graphic())
    {
        return Err("Enter the full server token (32–256 characters).".into());
    }
    let read = config.request("read", json!({})).await?;
    config.server = read["server"]
        .as_str()
        .and_then(|s| Uuid::parse_str(s).ok())
        .ok_or("This address did not return a Daybloom workspace.")?
        .to_string();
    atomic_write(
        &directory(&app)?.join(CONFIG),
        &serde_json::to_vec(&config).map_err(|e| e.to_string())?,
    )?;
    Ok(config.public())
}

#[tauri::command]
pub fn sync_disconnect(app: AppHandle) -> Result<(), String> {
    match fs::remove_file(directory(&app)?.join(CONFIG)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[tauri::command]
pub async fn sync_request(app: AppHandle, action: String, body: Value) -> Result<Value, String> {
    let config = Connection::load(&directory(&app)?)?.ok_or("Sync is disconnected.")?;
    config.request(&action, body).await
}

#[tauri::command]
pub fn sync_backups(app: AppHandle) -> Result<(), String> {
    let path = directory(&app)?.join("sync-backups");
    fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    let program = if cfg!(target_os = "macos") {
        "open"
    } else if cfg!(windows) {
        "explorer"
    } else {
        "xdg-open"
    };
    std::process::Command::new(program)
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn restrict_destinations_and_keep_tokens_private() {
        for invalid in [
            "http://lan",
            "http://localhost.example.org",
            "http://127.0.0.1@evil.com",
            "https://server:pass@host",
            "https://host/?secret",
            "https://host/#secret",
            "file:///tmp",
        ] {
            assert!(endpoint(invalid).is_err());
        }
        assert_eq!(
            endpoint("https://my.server/prefix/").unwrap(),
            "https://my.server/prefix"
        );
        assert_eq!(endpoint("http://[::1]:4747/").unwrap(), "http://[::1]:4747");
        let c = Connection {
            url: "x".into(),
            token: "secret".into(),
            server: "id".into(),
        };
        assert_eq!(c.public(), json!({"url":"x","server":"id"}));
        assert_eq!(
            c.village_key(),
            "453e6c29dd6e0734ca8310a898da2feed5e05b348b3e1bd0042a0fb22ba9d42d"
        );
    }
}
