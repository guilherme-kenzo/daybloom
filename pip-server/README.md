# Daybloom Pip on Linux

Run Codex and the mobile Pip profile without installing the desktop app. Android can connect through a TCP relay over the regular internet or directly over Tailscale. Workspace sync is independent. The Pip host has no workspace database, sync credentials, general command endpoint or public listener.

## Relay for phones without a VPN

Use Android 0.10.1 or newer. The phone connects to a dedicated hostname on port 443. A TCP proxy on a small VPS passes the original TLS stream over Tailscale to the Linux host. A one-time QR pins the host's exact certificate. Keep the TLS private key on the Linux host. A browser will not trust this self-signed certificate.

1. Set up Tailscale between the two servers. Limit the VPS to the host's TCP 4750 in the tailnet access policy when possible. This connection needs neither Funnel nor a public listener on the Linux host. Check key expiry on both machines.
2. On the VPS, use [the HAProxy template](ops/haproxy.cfg.example) with your own values. It assumes a trusted PROXY v2 load balancer passing through TCP 443. For a direct public listener, bind the public port and remove the two load-balancer-specific `tcp-request connection` rules. Forward only the exact SNI hostname. Keep sync on a separate route. Check the configuration with `haproxy -c -f /etc/haproxy/haproxy.cfg` before starting the proxy.
3. On the Linux host install the prerequisites below and sign in to Codex. From an extracted release or a checkout built with `cargo build --release --locked`, run these commands with your own host and the **VPS** tailnet IPv4 address.

```sh
./ops/install-relay.sh pip.example.org 100.64.0.3
python3 ops/check.py --relay --public
~/.local/bin/daybloom-pip-relay qr
```

4. On Android, open **More → Settings → Pip → Manage** or **Connect Pip**. Scan the QR, check the domain and confirm. Each QR works once for five minutes. Scan a fresh code for every phone. The host receives chat context and forwards requests to Codex. The relay can observe traffic timing, sizes and hostname. It cannot read the pinned TLS stream. Keep it in TCP mode.

**Device access.** In Manage, match the displayed device ID with `~/.local/bin/daybloom-pip-relay devices`. Use `~/.local/bin/daybloom-pip-relay revoke ID` to reject subsequent requests from one phone. Disconnecting on the phone only removes its own copy. Revocation does not interrupt a request already accepted. The host retains SHA-256 credential digests in `~/.local/share/daybloom-pip-relay/devices/`. Paired devices share the host's mobile tool profile and a single request slot. Use `qr-png` to generate a private image if needed.

**Operations.** Run `python3 ops/check.py --relay` locally or add `--public` to use public DNS. Both check authentication without consuming an open invitation. Add `--live` for a synthetic Codex request. Check `systemctl --user status daybloom-pip-relay` and enable linger as described below. Reinstalling preserves the certificate and pairings. Use `./ops/install-relay.sh HOST VPS_IP rotate` to replace the two-year certificate and invalidate every device. Back up the host's private state first.

Direct and relay installations have separate identities, ports and user services. When migrating, keep the original host profile at its existing location. The relay installer links that policy and copies the initial mobile preferences. For a relay-only installation set the limits in `~/.local/share/daybloom-pip-relay/pip-profile.json`. Disable the direct service after moving old clients if you no longer use it.

## Direct private installation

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

## Direct private pairing

Connect Tailscale on the phone. Open **Ask Pip → Scan QR** or **More → Settings → Connect Pip**. With a wide terminal on the host, run `~/.local/bin/daybloom-pip qr`. For a private image use `umask 077` followed by `~/.local/bin/daybloom-pip qr-png > pip.png`. Scan it within five minutes, check the destination and tap **Connect**. A newer QR invalidates the previous one. The code includes the server address, certificate fingerprint and one-time token. Keep it private and remove the image after use.

Alternatively, transfer `~/.local/share/daybloom-pip/phone.daybloom` privately and choose **Choose file**. Older Android builds call this **Pair Mac**. The file holds the full persistent credential. Never paste it into chat, logs or Git. Delete transfer copies. **Test connection** checks the current server profile. **Manage** lets you switch servers or forget the saved connection without affecting tasks.

## Access and maintenance

- The service uses the host's signed-in Codex CLI and a separate phone profile in `~/.local/share/daybloom-pip/phone/`. Chats and drafts stay on the device. Chat requests include recent messages, task details, projects and goals. No recording is sent to the server.
- By default the host allows the same curated reads as desktop Pip with the shell disabled. To restrict them, create `~/.local/share/daybloom-pip/pip-profile.json` with all six boolean fields `enabled`, `obsidian`, `telegram`, `email`, `calendar`, `shell`. Phone choices can narrow those permissions. Protect the service account and its local tools accordingly.
- Pip uses the named stdio MCP definitions `obsidian`, `telegram-fedora`, `email-fedora` from Codex and the Google Calendar connector. Optional `~/.config/daybloom-pip/adapters.toml` can supply missing stdio definitions with the same TOML syntax. Existing definitions and restrictions take precedence. Prefer absolute paths. Keep this file private.
- Set an optional friendly name with `DAYBLOOM_PIP_NAME=Home` in `~/.config/daybloom-pip/server.env`, then restart with `systemctl --user restart daybloom-pip`. Use `python3 ops/check.py --live` to test a synthetic task with your subscription. It never applies the returned action.
- Install an updated build with the same install command. It preserves the token and certificate. To revoke all paired phones, replace a lost credential, renew the two-year certificate or change the host address, use `./ops/install.sh rotate` and pair again. **Disconnect Pip** alone forgets the phone's copy. The service uses one shared device credential and a single active request at a time.
- Stop the service with `./ops/install.sh stop`. Reinstalling with the same identity restores access. Rotate first if you need permanent revocation. The Mac can continue serving its own independent pairing.
