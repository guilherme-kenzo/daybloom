# Daybloom Pip on Linux

Run Codex and the mobile Pip profile without installing the desktop app. The Android client sends chat context directly to this user service over private Tailscale HTTPS. Workspace sync remains independent. The server has no workspace database, sync credentials, command endpoint or public listener.

## Install as your normal Linux user

Install Tailscale, Python 3, OpenSSL 3, systemd and Codex CLI. Sign in to Tailscale, then use `codex login` with your ChatGPT account. Check `codex login status`. The service looks for Codex in `~/.local/bin`, `/usr/local/bin` and the system PATH.

Extract the Linux x86-64 archive and run `./ops/install.sh` in its directory. For a source build, install a Rust toolchain, CMake and a C compiler, then run these commands from the pip-server directory.

```sh
cargo test --locked --workspace
cargo build --release --locked
./ops/install.sh
systemctl --user status daybloom-pip
python3 ops/check.py
```

Use `loginctl show-user "$USER" -p Linger` to check whether the user service can run between logins. To enable that behavior on a host you administer, use `loginctl enable-linger "$USER"`. The server binds only to the local Tailscale IPv4 address on TCP 4749. Allow the phone to reach that port within your tailnet. No public port, SSH tunnel, domain or Tailscale Funnel is needed.

## Pair the phone

Connect Tailscale on the phone. Open **Ask Pip → Scan QR** or **More → Settings → Connect Pip**. With a wide terminal on the host, run `~/.local/bin/daybloom-pip qr`. For a private image use `umask 077` followed by `~/.local/bin/daybloom-pip qr-png > pip.png`. Scan it within five minutes, check the destination and tap **Connect**. A newer QR invalidates the previous one. The code includes the server address, certificate fingerprint and one-time token. Keep it private and remove the image after use.

Alternatively, transfer `~/.local/share/daybloom-pip/phone.daybloom` privately and choose **Choose file**. Older Android builds call this **Pair Mac**. The file holds the full persistent credential. Never paste it into chat, logs or Git. Delete transfer copies. **Test connection** checks the current server profile. **Manage** lets you switch servers or forget the saved connection without affecting tasks.

## Access and maintenance

- The service uses the host's signed-in Codex CLI and a separate phone profile in `~/.local/share/daybloom-pip/phone/`. Chats and drafts stay on the device. Chat requests include recent messages, task details, projects and goals. No recording is sent to the server.
- By default the host allows the same curated reads as desktop Pip with the shell disabled. To restrict them, create `~/.local/share/daybloom-pip/pip-profile.json` with all six boolean fields `enabled`, `obsidian`, `telegram`, `email`, `calendar`, `shell`. Phone choices can narrow those permissions. Protect the service account and its local tools accordingly.
- Pip uses the named stdio MCP definitions `obsidian`, `telegram-fedora`, `email-fedora` from Codex and the Google Calendar connector. Optional `~/.config/daybloom-pip/adapters.toml` can supply missing stdio definitions with the same TOML syntax. Existing definitions and restrictions take precedence. Prefer absolute paths. Keep this file private.
- Set an optional friendly name with `DAYBLOOM_PIP_NAME=Home` in `~/.config/daybloom-pip/server.env`, then restart with `systemctl --user restart daybloom-pip`. Use `python3 ops/check.py --live` to test a synthetic task with your subscription. It never applies the returned action.
- Install an updated build with the same install command. It preserves the token and certificate. To revoke all paired phones, replace a lost credential, renew the two-year certificate or change the host address, use `./ops/install.sh rotate` and pair again. **Disconnect Pip** alone forgets the phone's copy. The service uses one shared device credential and a single active request at a time.
- Stop the service with `./ops/install.sh stop`. Reinstalling with the same identity restores access. Rotate first if you need permanent revocation. The Mac can continue serving its own independent pairing.
