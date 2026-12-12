mod store;

use axum::{
    extract::{DefaultBodyLimit, Request, State},
    http::{header, HeaderValue, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde_json::Value;
use std::{
    env, fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};
use store::{Read, Store, Write};
use subtle::ConstantTimeEq;
use tokio::{net::TcpListener, sync::Semaphore, task::spawn_blocking, time::timeout};

#[derive(Clone)]
struct App {
    db: Arc<Mutex<Store>>,
    auth: Arc<String>,
    slots: Arc<Semaphore>,
}

async fn authorize(State(app): State<App>, req: Request, next: Next) -> Response {
    let supplied = req
        .headers()
        .get(header::AUTHORIZATION)
        .map(|h| h.as_bytes())
        .unwrap_or_default();
    if !bool::from(app.auth.as_bytes().ct_eq(supplied)) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let Ok(_permit) = app.slots.try_acquire() else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    let mut response = timeout(Duration::from_secs(20), next.run(req))
        .await
        .unwrap_or_else(|_| StatusCode::REQUEST_TIMEOUT.into_response());
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

async fn database(
    app: App,
    operation: impl FnOnce(&mut Store) -> store::Result<Value> + Send + 'static,
) -> store::Result<Json<Value>> {
    spawn_blocking(move || {
        let mut db = app
            .db
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        operation(&mut db).map(Json)
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
}

async fn read(State(app): State<App>, Json(req): Json<Read>) -> store::Result<Json<Value>> {
    database(app, move |db| db.read(req)).await
}
async fn write(State(app): State<App>, Json(req): Json<Write>) -> store::Result<Json<Value>> {
    database(app, move |db| db.write(req)).await
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let arg = env::args().nth(1);
    let path =
        PathBuf::from(env::var_os("DAYBLOOM_DB").unwrap_or_else(|| "data/daybloom.sqlite3".into()));
    if let Some(mode) = arg {
        if !path.is_file() {
            return Err("No database found. Check DAYBLOOM_DB.".into());
        }
        let db = Store::open(&path).map_err(|_| "Database unreadable")?;
        match mode.as_str() {
            "history" => db.history().map_err(|_| "History unavailable")?,
            "export" => db
                .export(&env::args().nth(2).ok_or("Specify a revision ID")?)
                .map_err(|_| "Snapshot unavailable")?,
            _ => return Err("Usage: daybloom-sync [history | export ID]".into()),
        }
        return Ok(());
    }
    let token = match env::var_os("DAYBLOOM_TOKEN_FILE") {
        Some(file) => fs::read_to_string(file)?.trim().to_owned(),
        None => env::var("DAYBLOOM_TOKEN").unwrap_or_default(),
    };
    if !(32..=256).contains(&token.len()) || !token.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("Set DAYBLOOM_TOKEN_FILE or DAYBLOOM_TOKEN to a random secret of 32–256 printable ASCII characters.".into());
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        if !path.try_exists()? {
            fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .mode(0o600)
                .open(&path)?;
        }
    }
    let db = Store::open(&path).map_err(|_| "Unable to open the database. Startup stopped.")?;
    db.verify().map_err(|_| {
        "Damaged latest snapshot. Use history and export to recover an earlier revision."
    })?;
    let state = App {
        db: Arc::new(Mutex::new(db)),
        auth: Arc::new(format!("Bearer {token}")),
        slots: Arc::new(Semaphore::new(4)),
    };
    let router = Router::new()
        .route("/v1/read", post(read))
        .route("/v1/write", post(write))
        .layer(DefaultBodyLimit::max(store::LIMIT + 1024))
        .layer(middleware::from_fn_with_state(state.clone(), authorize))
        .route("/healthz", get(|| async { StatusCode::NO_CONTENT }))
        .with_state(state);
    let addr = env::var("DAYBLOOM_BIND").unwrap_or_else(|_| "127.0.0.1:4747".into());
    let listener = TcpListener::bind(&addr).await?;
    println!("Daybloom sync listening on {}", listener.local_addr()?);
    axum::serve(listener, router).await?;
    Ok(())
}
