//! Pinned mobile HTTPS. Both modes listen only on a private tailnet address.
mod devices;
use axum::{
    body::to_bytes,
    extract::{ConnectInfo, Path as Route, Request, State},
    http::{header, HeaderMap, StatusCode as Status},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use axum_server::tls_rustls::RustlsConfig;
use base64::{engine::general_purpose::STANDARD, Engine};
use daybloom_pip_core::{mobile, pip, storage::atomic_write};
use qrcode::{render::svg, QrCode};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    env, fs, io,
    net::{Ipv4Addr, SocketAddr},
    path::{Path, PathBuf},
    process::Stdio,
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use subtle::ConstantTimeEq;
use tokio::{
    io::AsyncWriteExt,
    process::Command,
    sync::{watch, Semaphore},
    time::timeout,
};
use uuid::Uuid;

const MAX: usize = 8 * 1024 * 1024 + 1024;
const DENIED: Status = Status::UNAUTHORIZED;
const FAILED: Status = Status::BAD_GATEWAY;
type ResultAny<T> = Result<T, Box<dyn std::error::Error>>;

struct Host {
    root: PathBuf,
    credentials: Value,
    slot: Semaphore,
    stop: watch::Sender<()>,
}
fn root() -> PathBuf {
    env::var_os("DAYBLOOM_ROOT")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            let dir = if env::args()
                .next()
                .as_deref()
                .and_then(|v| Path::new(v).file_name())
                .is_some_and(|n| n == "daybloom-pip-relay")
            {
                "daybloom-pip-relay"
            } else {
                "daybloom-pip"
            };
            PathBuf::from(env::var_os("HOME").expect("HOME required"))
                .join(".local/share")
                .join(dir)
        })
}
fn private_ip(s: &str) -> ResultAny<Ipv4Addr> {
    let ip: Ipv4Addr = s.parse()?;
    let [a, b, _, _] = ip.octets();
    if a != 100 || !(64..=127).contains(&b) {
        return Err("Expected a private Tailscale IPv4 address".into());
    }
    Ok(ip)
}
fn address(url: &str) -> ResultAny<SocketAddr> {
    let host = url
        .strip_prefix("https://")
        .and_then(|v| v.strip_suffix(":4749"))
        .ok_or("Private HTTPS required")?;
    Ok((private_ip(host)?, 4749).into())
}
fn listener(cfg: &Value) -> ResultAny<SocketAddr> {
    let url = cfg["url"].as_str().ok_or("Missing URL")?;
    if cfg["relay"] != true {
        return address(url);
    }
    if !url.strip_prefix("https://").is_some_and(devices::valid_dns) || cfg.get("token").is_some() {
        return Err("Invalid relay identity".into());
    }
    let listen = private_ip(cfg["listen"].as_str().ok_or("Missing private listener")?)?;
    let proxy = private_ip(cfg["proxy"].as_str().ok_or("Missing private relay")?)?;
    if listen == proxy {
        return Err("The relay must be a different host".into());
    }
    Ok((listen, 4750).into())
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
fn authorized(headers: &HeaderMap, expected: &str) -> bool {
    let Some(token) = headers
        .get(header::AUTHORIZATION)
        .and_then(|h| h.as_bytes().strip_prefix(b"Bearer "))
    else {
        return false;
    };
    expected.len() >= 32 && bool::from(token.ct_eq(expected.as_bytes()))
}

// A QR is a single-use, short-lived invitation. The actual device credential
// only crosses the pinned TLS connection after confirmation on the phone.
fn invite(root: &Path, cfg: Value) -> ResultAny<Value> {
    let der = STANDARD.decode(cfg["certificate"].as_str().ok_or("No certificate")?)?;
    let pin = STANDARD.encode(Sha256::digest(der));
    let key = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let ticket = json!({"created":now(),"token":key});
    atomic_write(&root.join("invite.json"), &serde_json::to_vec(&ticket)?)?;
    Ok(json!({"url":cfg["url"],"pin":pin,"token":key,"pairing":"daybloom-pip-v1"}))
}
fn redeem(root: &Path, headers: &HeaderMap, at: u64) -> Result<(), Status> {
    let path = root.join("invite.json");
    let ticket: Value =
        serde_json::from_slice(&fs::read(&path).map_err(|_| DENIED)?).map_err(|_| DENIED)?;
    let age = at
        .checked_sub(ticket["created"].as_u64().ok_or(DENIED)?)
        .ok_or(DENIED)?;
    if age >= 300 || !authorized(headers, ticket["token"].as_str().ok_or(DENIED)?) {
        return Err(DENIED);
    }
    // Unlink before replying. At most one request can claim the file.
    fs::remove_file(path).map_err(|_| DENIED)
}

// Drop the process group on cancellation, connection loss or timeout. The
// worker executes the same validated request path as the Mac, via stdin.
struct Group(i32);
impl Drop for Group {
    fn drop(&mut self) {
        if self.0 > 1 {
            // SAFETY: this child started in its own process group.
            unsafe {
                libc::kill(-self.0, libc::SIGKILL);
            }
        }
    }
}
async fn worker(host: &Host, args: Value) -> Result<Value, Status> {
    let mut cancel = host.stop.subscribe();
    let mut process = Command::new(env::current_exe().map_err(|_| FAILED)?)
        .arg("--mobile-pip")
        .env("DAYBLOOM_ROOT", &host.root)
        .current_dir(&host.root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .process_group(0)
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| FAILED)?;
    let mut group = Group(process.id().ok_or(FAILED)? as i32);
    let run = async {
        process
            .stdin
            .take()
            .ok_or(FAILED)?
            .write_all(args.to_string().as_bytes())
            .await
            .map_err(|_| FAILED)?;
        let output = process.wait_with_output().await.map_err(|_| FAILED)?;
        group.0 = 0;
        if !output.status.success() || output.stdout.len() > MAX {
            return Err(FAILED);
        }
        serde_json::from_slice(&output.stdout).map_err(|_| FAILED)
    };
    tokio::select! {
        _=cancel.changed()=>Err(Status::CONFLICT),
        result=timeout(Duration::from_secs(185),run)=>result.map_err(|_|Status::GATEWAY_TIMEOUT)?,
    }
}
async fn dispatch(host: &Host, action: &str, req: Request) -> Result<Value, Status> {
    let relay = host.credentials["relay"] == true;
    if action == "pair" {
        redeem(&host.root, req.headers(), now())?;
        let token = if relay {
            devices::issue(&host.root).map_err(|_| FAILED)?
        } else {
            host.credentials["token"]
                .as_str()
                .ok_or(FAILED)?
                .to_string()
        };
        return Ok(json!({"token":token,"certificate":host.credentials["certificate"]}));
    }
    if !matches!(action, "profile" | "preferences" | "ask" | "cancel") {
        return Err(Status::NOT_FOUND);
    }
    let device = if relay {
        let id = devices::authenticate(&host.root, req.headers()).ok_or(DENIED)?;
        Some(id)
    } else if authorized(
        req.headers(),
        host.credentials["token"].as_str().ok_or(DENIED)?,
    ) {
        None
    } else {
        return Err(DENIED);
    };
    if action == "cancel" {
        let _ = host.stop.send(());
        return Ok(json!({}));
    }
    let bytes = timeout(Duration::from_secs(12), to_bytes(req.into_body(), MAX))
        .await
        .map_err(|_| Status::REQUEST_TIMEOUT)?
        .map_err(|_| Status::PAYLOAD_TOO_LARGE)?;
    let input: Value = serde_json::from_slice(&bytes).map_err(|_| Status::BAD_REQUEST)?;
    if !input.is_object() {
        return Err(Status::BAD_REQUEST);
    }
    let request = json!({"action":action,"profile":input["profile"],"context":input["context"]});
    let _permit = if action != "profile" {
        Some(
            host.slot
                .try_acquire()
                .map_err(|_| Status::TOO_MANY_REQUESTS)?,
        )
    } else {
        None
    };
    if action == "ask" {
        return worker(host, request).await;
    }
    let mut info = mobile::handle(&host.root, request).map_err(|_| FAILED)?;
    info["host"] =
        json!(env::var("DAYBLOOM_PIP_NAME").unwrap_or_else(|_| "Pip server".to_string()));
    info["version"] = json!(env!("CARGO_PKG_VERSION"));
    if let Some(id) = device {
        info["device"] = json!(id);
    }
    Ok(info)
}
async fn api(
    State(host): State<Arc<Host>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    Route(action): Route<String>,
    req: Request,
) -> Response {
    if host.credentials["relay"] == true {
        let ip = peer.ip().to_string();
        if host.credentials["proxy"] != ip && host.credentials["listen"] != ip {
            return DENIED.into_response();
        }
    }
    let (status, body) = match dispatch(&host, &action, req).await {
        Ok(value) => (Status::OK, value),
        Err(status) => (status, json!({})),
    };
    (status, [(header::CACHE_CONTROL, "no-store")], Json(body)).into_response()
}

fn main() -> ResultAny<()> {
    // Codex may filter inherited environment variables when launching MCP.
    // Resolve the same adapter file from HOME in every entry point, before
    // starting the runtime or any worker threads.
    if env::var_os("DAYBLOOM_PIP_CONFIG").is_none() {
        let home = PathBuf::from(env::var_os("HOME").ok_or("HOME required")?);
        env::set_var(
            "DAYBLOOM_PIP_CONFIG",
            home.join(".config/daybloom-pip/adapters.toml"),
        );
    }
    if let Some(code) = pip::launch_server() {
        std::process::exit(code)
    }
    let mode = env::args().nth(1).unwrap_or_else(|| "serve".into());
    if mode == "--mobile-pip" {
        std::process::exit(mobile::serve())
    }
    if mode == "--version" {
        println!("daybloom-pip {}", env!("CARGO_PKG_VERSION"));
        return Ok(());
    }
    let root = root();
    let relay = root.join("relay.json").try_exists()?;
    let cfg: Value = serde_json::from_slice(&fs::read(root.join(if relay {
        "relay.json"
    } else {
        "phone.daybloom"
    }))?)?;
    if relay != (cfg["relay"] == true) {
        return Err("Inconsistent Pip identity".into());
    }
    let addr = listener(&cfg)?;
    match mode.as_str() {
        "devices" if relay => devices::list(&root),
        "revoke" if relay => {
            let id = env::args()
                .nth(2)
                .ok_or("Pass the device ID from daybloom-pip devices")?;
            devices::revoke(&root, &id)?;
            println!("Device revoked.");
            Ok(())
        }
        "qr" | "qr-svg" | "qr-png" => {
            let ticket = invite(&root, cfg)?;
            let code = QrCode::with_error_correction_level(
                ticket.to_string().as_bytes(),
                qrcode::EcLevel::M,
            )?;
            if mode == "qr-png" {
                use std::io::IsTerminal;
                if io::stdout().is_terminal() {
                    return Err("Redirect qr-png to a private image file.".into());
                }
                let width = code.width();
                let size = (width + 8) * 8;
                let mut pixels = vec![255; size * size];
                for y in 0..width * 8 {
                    for x in 0..width * 8 {
                        if code[(x / 8, y / 8)] == qrcode::Color::Dark {
                            pixels[(y + 32) * size + x + 32] = 0;
                        }
                    }
                }
                let mut png = png::Encoder::new(io::stdout().lock(), size as u32, size as u32);
                png.set_color(png::ColorType::Grayscale);
                png.set_depth(png::BitDepth::Eight);
                png.write_header()?.write_image_data(&pixels)?;
            } else if mode == "qr-svg" {
                println!(
                    "{}",
                    code.render::<svg::Color>().min_dimensions(640, 640).build()
                );
            } else {
                println!(
                    "{}",
                    code.render::<qrcode::render::unicode::Dense1x2>()
                        .light_color(qrcode::render::unicode::Dense1x2::Dark)
                        .dark_color(qrcode::render::unicode::Dense1x2::Light)
                        .build()
                );
            }
            eprintln!(
                "Open Connect Pip → Scan QR on Android. Single use. Expires in five minutes."
            );
            Ok(())
        }
        "serve" => tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()?
            .block_on(serve(root, addr, cfg)),
        _ => Err(
            "Usage: daybloom-pip [serve | qr | qr-svg | qr-png | devices | revoke ID | --version]"
                .into(),
        ),
    }
}
async fn serve(root: PathBuf, addr: SocketAddr, cfg: Value) -> ResultAny<()> {
    rustls::crypto::aws_lc_rs::default_provider()
        .install_default()
        .map_err(|_| io::Error::other("TLS configuration failed"))?;
    let tls = RustlsConfig::from_pem_file(root.join("tls.crt"), root.join("tls.key")).await?;
    let host = Host {
        root,
        credentials: cfg,
        slot: Semaphore::new(1),
        stop: watch::channel(()).0,
    };
    let app = Router::new()
        .route("/v1/{action}", post(api))
        .with_state(Arc::new(host));
    axum_server::bind_rustls(addr, tls)
        .serve(app.into_make_service_with_connect_info::<SocketAddr>())
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    fn headers(token: &str) -> HeaderMap {
        let mut h = HeaderMap::new();
        h.insert(
            header::AUTHORIZATION,
            format!("Bearer {token}").parse().unwrap(),
        );
        h
    }
    fn sample() -> Value {
        json!({"token":Uuid::new_v4().simple().to_string(),"url":"https://100.64.0.1:4749","certificate":"ZHVtbXk="})
    }
    #[test]
    fn private_listener_only() {
        let relay = json!({"relay":true,"listen":"100.65.0.2","proxy":"100.65.0.3","url":"https://pip.example.org"});
        assert_eq!(listener(&relay).unwrap().to_string(), "100.65.0.2:4750");
        for (field, value) in [
            ("listen", "0.0.0.0"),
            ("listen", "127.0.0.1"),
            ("proxy", "10.0.0.1"),
            ("proxy", "100.65.0.2"),
            ("url", "http://pip.example.org"),
            ("url", "https://pip.example.org/"),
            ("url", "https://127.0.0.1"),
            ("url", "https://user@pip.example.org"),
            ("token", "shared"),
        ] {
            let mut invalid = relay.clone();
            invalid[field] = json!(value);
            assert!(listener(&invalid).is_err());
        }
        assert!(address("https://100.64.0.1:4749").is_ok());
        assert!(address("https://100.127.255.254:4749").is_ok());
        for url in [
            "https://0.0.0.0:4749",
            "https://100.128.1.2:4749",
            "https://example.org:4749",
            "https://user@pip.example.org",
            "https://example.org/",
            "https://127.0.0.1",
            "https://localhost",
            "https://pip.local",
            "https://pip..org",
            "https://-pip.example.org",
            "http://100.65.0.1:4749",
            "https://100.66.0.1:443",
        ] {
            assert!(address(url).is_err());
        }
    }

    #[test]
    fn qr_is_ephemeral_single_use_and_revocable() {
        let dir = env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&dir).unwrap();
        let credentials = sample();
        let make = || invite(&dir, credentials.clone()).unwrap();
        let first = make();
        let ticket = make();
        assert_ne!(ticket["token"], credentials["token"]);
        assert!(ticket.get("certificate").is_none());
        assert_eq!(
            STANDARD
                .decode(ticket["pin"].as_str().unwrap())
                .unwrap()
                .len(),
            32
        );
        let auth = headers(ticket["token"].as_str().unwrap());
        let created: Value =
            serde_json::from_slice(&fs::read(dir.join("invite.json")).unwrap()).unwrap();
        let start = created["created"].as_u64().unwrap();
        assert_eq!(
            redeem(&dir, &headers(first["token"].as_str().unwrap()), start),
            Err(DENIED)
        );
        assert_eq!(redeem(&dir, &auth, start + 300), Err(DENIED));
        assert_eq!(redeem(&dir, &auth, start - 1), Err(DENIED));
        assert!(redeem(&dir, &auth, start + 299).is_ok());
        assert_eq!(redeem(&dir, &auth, start + 299), Err(DENIED));
        fs::remove_dir(dir).unwrap();
    }
    #[tokio::test]
    async fn relay_devices_are_independently_revocable() {
        let root = env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&root).unwrap();
        let cfg = json!({"relay":true,"certificate":"ZHVtbXk=","url":"https://pip.example.org"});
        let host = Host {
            root: root.clone(),
            credentials: cfg.clone(),
            slot: Semaphore::new(1),
            stop: watch::channel(()).0,
        };
        let req = |value: &Value| {
            let mut req = Request::new(Body::from("{}"));
            *req.headers_mut() = headers(value["token"].as_str().unwrap());
            req
        };
        let mut paired = Vec::new();
        for _ in 0..2 {
            let qr = invite(&root, cfg.clone()).unwrap();
            let phone = dispatch(&host, "pair", req(&qr)).await.unwrap();
            assert_eq!(dispatch(&host, "pair", req(&qr)).await, Err(DENIED));
            assert_eq!(dispatch(&host, "profile", req(&qr)).await, Err(DENIED));
            let info = dispatch(&host, "profile", req(&phone)).await.unwrap();
            assert!(info["token"].is_null());
            paired.push((phone, info["device"].as_str().unwrap().to_string()));
        }
        assert_ne!(paired[0].1, paired[1].1);
        assert!(devices::revoke(&root, "../phone.daybloom").is_err());
        devices::revoke(&root, &paired[0].1).unwrap();
        for action in ["ask", "profile", "preferences", "cancel"] {
            assert_eq!(
                dispatch(&host, action, req(&paired[0].0)).await,
                Err(DENIED)
            );
        }
        assert!(dispatch(&host, "profile", req(&paired[1].0)).await.is_ok());
        fs::remove_dir_all(root).unwrap();
    }
    #[tokio::test]
    async fn pairing_and_privilege_boundaries() {
        let root = env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&root).unwrap();
        let cfg = sample();
        let host = Host {
            root: root.clone(),
            credentials: cfg.clone(),
            slot: Semaphore::new(1),
            stop: watch::channel(()).0,
        };
        let req = |credential: &Value, body: Value| {
            let mut req = Request::new(Body::from(body.to_string()));
            *req.headers_mut() = headers(credential["token"].as_str().unwrap());
            req
        };
        let invitation = invite(&root, cfg.clone()).unwrap();
        let ticket = || req(&invitation, json!({}));
        assert_eq!(dispatch(&host, "ask", ticket()).await, Err(DENIED));
        assert_eq!(
            dispatch(&host, "pair", ticket()).await.unwrap()["token"],
            cfg["token"]
        );
        assert_eq!(dispatch(&host, "pair", ticket()).await, Err(DENIED));
        let regular = || req(&cfg, json!({"action":"ask"}));
        for route in ["read", "write", "sync", "exec"] {
            assert_eq!(
                dispatch(&host, route, regular()).await,
                Err(Status::NOT_FOUND)
            );
        }
        let mut info = dispatch(&host, "profile", regular()).await.unwrap();
        assert!(info["token"].is_null());
        info["profile"]["shell"] = json!(true);
        let result = dispatch(&host, "preferences", req(&cfg, info))
            .await
            .unwrap();
        assert_eq!(result["profile"]["shell"], false);
        let lock = host.slot.acquire().await.unwrap();
        assert_eq!(
            dispatch(&host, "ask", regular()).await,
            Err(Status::TOO_MANY_REQUESTS)
        );
        let mut cancelled = host.stop.subscribe();
        dispatch(&host, "cancel", regular()).await.unwrap();
        cancelled.changed().await.unwrap();
        drop(lock);
        fs::remove_dir_all(root).unwrap();
    }
}
