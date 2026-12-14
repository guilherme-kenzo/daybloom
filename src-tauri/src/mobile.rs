// A single request over stdin/stdout. The gateway never accepts a command or a path.
use crate::{agent, pip};
use serde_json::{json, Value};
use std::path::Path;

fn constrain(mut chosen: pip::Profile, mac: pip::Profile) -> pip::Profile {
    chosen.enabled &= mac.enabled;
    chosen.email &= mac.email;
    chosen.telegram &= mac.telegram;
    chosen.calendar &= mac.calendar;
    chosen.obsidian &= mac.obsidian;
    chosen.shell &= mac.shell;
    chosen
}

fn handle(root: &Path, input: Value) -> Result<Value, String> {
    let device = root.join("phone");
    std::fs::create_dir_all(&device).map_err(|e| e.to_string())?;
    let mac = pip::read(root)?;
    let selected = || serde_json::from_value(input["profile"].clone()).map_err(|e| e.to_string());
    let profile = match input["action"].as_str() {
        Some("profile") => constrain(pip::read(&device)?, mac),
        Some("preferences") => {
            let profile = constrain(selected()?, mac);
            pip::write(&device, profile)?;
            profile
        }
        Some("ask") => {
            let profile = constrain(pip::read(&device)?, mac);
            if selected()? != profile {
                return Err("Profile changed".into());
            }
            let context = input["context"].as_str().ok_or("Missing context")?;
            let request: Value = serde_json::from_str(context).map_err(|e| e.to_string())?;
            if request["request"]
                .as_str()
                .unwrap_or_default()
                .trim()
                .is_empty()
            {
                return Err("Missing request".into());
            }
            let reply = agent::run(device.join("assistant"), context.to_owned(), profile)?;
            return Ok(json!({"reply":reply}));
        }
        _ => return Err("Invalid operation".into()),
    };
    let mut info = serde_json::to_value(pip::settings(profile)).map_err(|e| e.to_string())?;
    info["limits"] = json!(mac);
    Ok(info)
}

pub fn serve() -> i32 {
    let Ok(root) = std::env::var("DAYBLOOM_ROOT") else {
        return 1;
    };
    let Ok(input) = serde_json::from_reader(std::io::stdin().lock()) else {
        return 1;
    };
    match handle(Path::new(&root), input) {
        Ok(response) => {
            println!("{response}");
            0
        }
        Err(_) => 1, // CLI diagnostics may include private data.
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn device_cannot_extend_desktop_access() {
        let requested = pip::Profile {
            shell: true,
            ..Default::default()
        };
        let mac = pip::Profile {
            enabled: false,
            email: false,
            ..Default::default()
        };
        assert_eq!(constrain(requested, mac), mac);
        assert_eq!(constrain(mac, requested), mac);
    }
}
