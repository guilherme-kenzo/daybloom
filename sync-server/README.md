# Daybloom sync

One Rust process hosts one private workspace. All devices with the same token can read and change everything. Use a separate process, port, secret and database for each independent workspace. The desktop app works offline and starts with sync off.

For the managed Debian host, see the [deployment and HTTPS runbook](ops/README.md). The commands below also work for a standalone installation.

## Install on a small Linux box

The static packages include SQLite. Choose `x86_64` for an Intel or AMD server or `aarch64` for a 64-bit ARM machine. Check with `uname -m`. Transfer the matching archive to the box and compare its SHA-256 digest with the release checksums. For a modern systemd host with OpenSSL, run the following in the extracted directory.

```sh
sudo ./install.sh
systemctl status daybloom-sync
curl -i http://127.0.0.1:4747/healthz
sudo cat /etc/daybloom-sync/token
```

The health check returns HTTP 204. Store the token in your password manager. The installer generates it on first install and preserves it on upgrades. It installs the executable in `/usr/local/bin` and the unit in `/etc/systemd/system`. Keep the persistent directory `/var/lib/daybloom-sync` on a local filesystem. Use `journalctl -u daybloom-sync` to diagnose startup failures. Use systemd drop-ins for local overrides. The unit uses systemd credentials and a dynamic service account.

### Connect each computer

1. Use the same HTTPS origin on desktop and Android. [Use your own domain with Caddy](ops/README.md#https-on-your-own-domain) on a VPS with TCP passthrough, or use [Tailscale Funnel](ops/README.md#alternative-https-on-a-shared-ipv4-address) if you have no domain.
2. For always-on access, you can instead serve HTTPS at your own hostname through a reverse proxy to `127.0.0.1:4747`. Forward the Authorization header, allow a 9 MiB request body, and disable caching. For example, a Caddy site can use the configuration below. Use the HTTPS site URL in Daybloom.
3. Open **Settings → Sync across computers → Set up** in the desktop app. Enter the base URL and token, then choose **Connect & merge**. Start with the computer containing your main farm. Wait for **Synced at** before adding the next computer. Each new device brings its existing work into the shared workspace.
4. Use **Settings → Manage → Sync now** before switching computers if you want the latest farm position immediately. **Disconnect** removes the saved token and leaves the workspace and its last common version on this device. Reconnecting to the same server can still reconcile offline changes.

```caddyfile
sync.example.com {
    reverse_proxy 127.0.0.1:4747
}
```

Only the loopback addresses `127.0.0.1`, `[::1]` and `localhost` accept HTTP in the desktop client. The server speaks HTTP. Keep its raw port private. The server operator can read workspace data. There is **no end-to-end encryption**. Use a trusted host and protect the database, recovery copies and token. The token is stored separately in the app data directory as `sync-connection.json`, with owner-only permissions on Unix. It is excluded from exports, checkpoints and sync payloads. Rotate by replacing the token file, restarting the service and reconnecting clients.

## Run directly or build from source

To build from the repository, run `cargo build --locked --release --manifest-path sync-server/Cargo.toml` with Rust and a C compiler. The executable is `sync-server/target/release/daybloom-sync`. The desktop app and Node are unnecessary on the server. The source repository also includes `sync-server/package.sh` for packaging existing `aarch64-unknown-linux-musl` and `x86_64-unknown-linux-musl` release builds.

For a standalone run, use a private directory. Generate the token only once.

```sh
umask 077
mkdir -p "$HOME/.daybloom-sync"
cd "$HOME/.daybloom-sync"
test -e token || openssl rand -hex 32 > token
DAYBLOOM_TOKEN_FILE="$PWD/token" /path/to/daybloom-sync
```

| Environment variable | Default or purpose |
| --- | --- |
| `DAYBLOOM_TOKEN_FILE` | File containing a random 32–256 character printable ASCII token. Takes precedence over the environment token. |
| `DAYBLOOM_TOKEN` | Alternative token for secret injection. A token is required to serve. |
| `DAYBLOOM_DB` | `data/daybloom.sqlite3` relative to the working directory. The systemd unit sets an absolute path. |
| `DAYBLOOM_BIND` | `127.0.0.1:4747` |

## What happens during sync

- Tasks, board order, projects, daily goals and one farm travel together. Display options and radio settings stay local. The first server copy supplies the starter examples. Edited examples become real tasks. Equal titles with distinct IDs remain distinct.
- Planner edits trigger a check after the undo window. Incoming changes wait for open editors and assistant proposals. The app also checks at startup, on focus, when connectivity returns and about every 30 seconds. Retries back off to five minutes. Automatic farm-only writes normally wait for five minutes of simulated change. A purchase or pause is sent promptly.
- Devices compare their last shared version with both current copies. Independent fields merge, and different days keep separate goals. A task deleted on one device disappears from unchanged devices. A concurrent edit keeps the task. Deleting a project detaches its tasks. A single list reorder survives, and the committed order takes precedence if both lists moved.
- Concurrent notes and goals retain both texts. An alternate task title goes into notes. Concurrent status changes prefer completion, then in progress. An intentional reopen after sync is respected. A scheduled date and time move together. For incompatible values such as different priorities, the committed value wins and the original local copy is archived.
- The farm keeps one simulation timeline. For separate farms the greater turn count wins, with ties going to the server. For related farms an explicit pause or resume takes priority. Otherwise the further simulation leads, garden timers never stack, and missing companion purchases are applied when affordable. Parallel harvests, experience and balances do not add together. Divergent farms can lose details of one timeline, so export both before first pairing if each matters.
- A changed version transfers the full shared JSON snapshot, limited to 8 MiB. An unchanged check returns only metadata. All writes compare their parent revision in a SQLite transaction. A stale writer fetches and merges again. Clients save pending writes together with the workspace before sending. Compact revision receipts let a device distinguish a lost reply from an unsent change. Changed server identity or missing base history stops sync for inspection.

## Backups and recovery

Use **Settings → Export backup** regularly. Keep an independent off-machine copy. The app retains up to 20 ordinary pre-merge copies and 20 conflict copies in separate rotations. Find them under **Settings → Manage → Open recovery folder** or **Set up** when disconnected. Ordinary farm ticks do not rotate those files. Inspect the JSON for individual values, or disconnect and use **Import backup** to restore an entire local copy. Reconnecting after an import merges the restored workspace as a fresh device.

The server keeps the 64 newest compressed snapshots and the last available snapshot per UTC day within the past 30 days. Older receipts keep only revision metadata and a digest. For the installed service, list retained versions and export a standalone Daybloom backup on the box.

```sh
umask 077
db=/var/lib/daybloom-sync/daybloom.sqlite3
sudo env DAYBLOOM_DB="$db" /usr/local/bin/daybloom-sync history
sudo env DAYBLOOM_DB="$db" /usr/local/bin/daybloom-sync export REVISION_ID > recovered.json
```

For a database backup, use SQLite's online backup command or stop the service and copy the database directory. Check backups independently. For example, if the SQLite CLI is installed, use `sudo sqlite3 "$db" ".backup /root/daybloom-backup.sqlite3"` and `sudo sqlite3 /root/daybloom-backup.sqlite3 'PRAGMA integrity_check;'`.

If a server is replaced or rolled back, stop syncing and export each device first. Prefer recovering the latest intact database with its identity and revision history. A client whose common revision is missing will refuse to overwrite the server. To rebuild from scratch, start a separate empty database, restore the desired backup on one disconnected device, and connect it first. Review other devices before reconnecting them. Joining with old unlinked data can reintroduce old tasks. Keep all original copies until verified.
