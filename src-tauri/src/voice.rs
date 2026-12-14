#[cfg(target_os = "macos")]
mod mac {
    use std::{
        ffi::{c_char, CStr, CString},
        sync::{mpsc, Mutex},
        time::Duration,
    };
    static REPLY: Mutex<Option<mpsc::Sender<Result<String, String>>>> = Mutex::new(None);
    extern "C" {
        fn daybloom_speak(locale: *const c_char, reply: extern "C" fn(i32, *const c_char));
        pub fn daybloom_mute(cancel: i32);
    }
    extern "C" fn finish(code: i32, p: *const c_char) {
        // Swift owns this string for the duration of the callback.
        let text = unsafe { CStr::from_ptr(p) }.to_string_lossy().into_owned();
        if let Ok(mut guard) = REPLY.lock() {
            if let Some(tx) = guard.take() {
                let _ = tx.send(if code == 0 { Ok(text) } else { Err(text) });
            }
        }
    }
    pub async fn start(locale: String) -> Result<String, String> {
        let tag = CString::new(locale).map_err(|_| "Invalid language.")?;
        let (tx, rx) = mpsc::channel();
        {
            let mut guard = REPLY.lock().map_err(|_| "Speech unavailable.")?;
            if guard.is_some() {
                return Err("Already dictating.".into());
            }
            *guard = Some(tx);
            // Swift copies the language immediately and dispatches to its main queue.
            unsafe {
                daybloom_speak(tag.as_ptr(), finish);
            }
        }
        tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(Duration::from_secs(120)))
            .await
            .map_err(|_| "Dictation ended.")?
            .map_err(|_| {
                unsafe { daybloom_mute(1) };
                "Dictation timed out."
            })?
    }
}

#[tauri::command]
pub async fn dictate(locale: String) -> Result<String, String> {
    #[cfg(target_os = "macos")]
    return mac::start(locale).await;
    #[cfg(not(target_os = "macos"))]
    {
        let _ = locale;
        Err("Use your keyboard’s voice input on this device.".into())
    }
}

#[tauri::command]
pub fn dictate_stop(cancel: bool) {
    #[cfg(target_os = "macos")]
    unsafe {
        mac::daybloom_mute(cancel as i32)
    }
    #[cfg(not(target_os = "macos"))]
    let _ = cancel;
}
