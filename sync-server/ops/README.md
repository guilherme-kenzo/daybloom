# Daybloom on a small Debian VPS

The Rust service listens only on the VPS at `127.0.0.1:4747`. Clients connect to the VPS over HTTPS. The Mac can be asleep and the phone can use any network. SSH is used for maintenance and deployment. The server operator can read the database. Keep your own off-machine backups and check the provider's remaining prepaid balance regularly.

## HTTPS on your own domain

Use [Caddyfile](Caddyfile) with Caddy 2.11 or later when the provider can forward TCP 443 directly or route it by SNI with **TLS passthrough**. Set `SYNC_HOST` to the public DNS name, `SYNC_BIND` to the guest address receiving traffic (defaults to loopback) and `SYNC_PORT` to the internal destination port (default 8443). Set these in the Caddy service environment and validate with the same values before starting Caddy. Keep the Rust service bound to loopback.

Point only the chosen DNS name at the TCP entry point. The entry point must forward the original TLS handshake, including [TLS-ALPN-01](https://letsencrypt.org/docs/challenge-types/#tls-alpn-01) for certificate issuance and renewal. An HTTP reverse proxy that terminates TLS upstream or a public high port alone will not work with this configuration. If TCP 443 is unavailable, use [DNS-01](https://letsencrypt.org/docs/challenge-types/#dns-01-challenge) with narrowly scoped DNS credentials and a dedicated public port instead.

If the TCP load balancer prepends a PROXY v2 header, create `listeners/proxy.caddy` next to the Caddyfile. Replace the documentation range below with the *internal* source range supplied by your provider. Omit this file for direct TCP. The listener must parse the header before TLS. Keep the public port at 443 and the Caddy global `https_port` equal to the actual guest listener so certificate validation uses that same socket.

```caddyfile
listener_wrappers {
    proxy_protocol {
        timeout 3s
        allow 192.0.2.0/24
        fallback_policy reject
    }
    tls
}
```

Check that only GET/HEAD on `/healthz` and POST on `/v1/read` and `/v1/write` reach the service. Never forward Pip, the Caddy admin API or the database. Configure the load balancer to probe TCP or `/healthz`, since the root returns 404.

## Alternative HTTPS on a shared IPv4 address

Install [Tailscale from the official Debian repository](https://pkgs.tailscale.com/stable/#debian-trixie) on the server. Use a dedicated hostname and restrict access to other devices using your tailnet policy. Do not advertise routes or an exit node. Sign in to your own network, then use [Funnel](https://tailscale.com/docs/features/tailscale-funnel) to expose only the local Daybloom HTTP listener.

```sh
tailscale up --hostname=daybloom-sync --accept-dns=false --accept-routes=false --ssh=false
tailscale funnel --bg --https=443 http://127.0.0.1:4747
tailscale funnel status
```

Funnel gives the machine a public HTTPS address, so anyone can reach the API. All workspace reads and writes require the bearer token. Check the server node's authorization expiry, DNS and automatic certificate renewal. Do not expose the Pip agent, database or service port directly. To take HTTPS offline use `tailscale funnel --https=443 off` on the server. A reverse proxy on your own hostname is also supported.

## Move an existing connection

Take a SQLite snapshot and back up the Mac workspace. Keep the old address available until every client has moved. Verify the origin against your server before using the migration utility. It sends the existing token only to the specified HTTPS origin, refuses redirects, checks for 204 on health, 401 on unauthorized reads and writes, 412 on incorrect history, and a matching nonempty workspace.

For TLS passthrough, compare the certificate with the one on the guest before sending a token. From a trusted SSH session on the guest use the actual listener address and server name. Copy only the SHA-256 fingerprint after the equals sign.

```sh
openssl s_client -connect "$SYNC_BIND:$SYNC_PORT" -servername "$SYNC_HOST" </dev/null 2>/dev/null | openssl x509 -noout -fingerprint -sha256
```

Set `ORIGIN` and `FINGERPRINT` on the Mac. This extra check applies only during migration. Clients continue to verify the hostname and CA chain normally after certificate renewal.

```sh
python3 sync-server/ops/migrate-https.py "$ORIGIN" --certificate-sha256 "$FINGERPRINT"
python3 sync-server/ops/migrate-https.py "$ORIGIN" --certificate-sha256 "$FINGERPRINT" --apply
```

The second invocation preserves the previous configuration as `before-https.json` (a unique suffix protects later backups) and creates a private `sync.daybloom` import file beside the Mac's `sync-connection.json`. Store these outside the repository. Reopen Settings after relaunching to refresh a cached address. Use the [Android setup guide](../../android/README.md) on the phone. Confirm successful sync from both clients before retiring the old endpoint.

## Deploy a tested build

The [Sync server workflow](../../.github/workflows/sync-server.yml) runs on changes to the server, sync client and tests. It builds a static x86-64 Linux binary, runs Rust and multi-client tests, and exercises a systemd installation, a second deployment, corrupted downloads and a failed start. Only a successful main build publishes the binary and its checksum. The artifact expires after 14 days. Use **Actions → Sync server → Run workflow** on main to rebuild.

On the admin Mac, use the repository root and a signed-in GitHub CLI.

```sh
sync-server/ops/deploy.sh --verify-only
sync-server/ops/deploy.sh
ssh -F ~/.ssh/daybloom/config daybloom-admin 'systemctl status daybloom-sync --no-pager'
```

The second command deploys the last passing main push or manual build. The commit must be in your local history and the local server files and workflow must match it. SSH host key checking is mandatory. No SSH credentials are stored in Actions. No compiler, Node, Docker or CI agent is installed on the VPS.

The remote installer expects a fresh x86-64 systemd host with Bash, Python 3 with SQLite, OpenSSL, OpenSSH, tar, coreutils and flock. On upgrade it briefly stops sync, backs up SQLite, checks the copy, then switches binaries. It checks health, authentication and server identity. If the replacement fails, the previous binary and service file are restored. The database is never automatically rolled back. If the upgrade reports an error, check `journalctl -u daybloom-sync` before retrying.

The last three successful pre-upgrade snapshots are kept under `/var/backups/daybloom-sync` after rotation. These are local recovery copies. They cannot protect against deletion of the VPS. Keep independent [desktop and database backups](../README.md#backups-and-recovery). The service token is outside the database.

## SSH access

This Mac's dedicated OpenSSH configuration is in `~/.ssh/daybloom/config`. Use `ssh -F ~/.ssh/daybloom/config daybloom-admin` for maintenance. Keep the private `admin` key on the admin Mac. The server's Ed25519 host key is pinned in `~/.ssh/daybloom/known_hosts`. If a connection reports that the key changed, verify the new machine and its fingerprint in a trusted provider console before updating the pin.

### Legacy loopback transport

For older installations only. Normal HTTPS clients use a URL and token. The tunnel account accepts only signed SSH public-key authentication. It cannot start a shell, run commands, use SFTP, create reverse forwards, or reach other ports. To pair another computer, create a fresh device key on that computer in a private directory. Never overwrite an existing key.

```sh
install -d -m 700 ~/.ssh/daybloom
ssh-keygen -t ed25519 -f ~/.ssh/daybloom/tunnel -C daybloom-tunnel
```

The unattended macOS launcher uses a dedicated key without a passphrase, restricted on the server. Protect it with device encryption. Transfer only the new `tunnel.pub` to the admin Mac. Authorize it from the repository root.

```sh
sync-server/ops/add-device.sh /path/to/new-device/tunnel.pub
```

Copy the verified host pin and the connection settings to the new device, excluding the admin block and both private keys. For a fresh setup, use the following template. Replace the SSH address and port with those assigned by the provider. Use the admin block on the admin Mac only.

```sshconfig
Host daybloom-admin
  User root
  IdentityFile ~/.ssh/daybloom/admin

Host daybloom-tunnel
  User daybloom-link
  IdentityFile ~/.ssh/daybloom/tunnel
  LocalForward 127.0.0.1:4747 127.0.0.1:4747
  ExitOnForwardFailure yes
  ServerAliveInterval 30
  ServerAliveCountMax 3
  RequestTTY no

Host daybloom-admin daybloom-tunnel
  HostName YOUR_SSH_HOST
  Port YOUR_SSH_PORT
  UserKnownHostsFile ~/.ssh/daybloom/known_hosts
  StrictHostKeyChecking yes
  HostKeyAlgorithms ssh-ed25519
  UpdateHostKeys no
  IdentitiesOnly yes
  IdentityAgent none
  ForwardAgent no
  BatchMode yes
  ConnectTimeout 10
  PasswordAuthentication no
```

Start the persistent tunnel on macOS, or run the foreground SSH command on another OpenSSH client.

```sh
sync-server/ops/install-tunnel-macos.sh
# Foreground option
ssh -NT -F ~/.ssh/daybloom/config daybloom-tunnel
```

Check `curl -i http://127.0.0.1:4747/healthz` for HTTP 204. Pair in **Settings → Sync across computers → Set up** using the local URL and the service token. Retrieve the token privately from `/etc/daybloom-sync/token` through the admin connection and transfer it in a password manager. Never paste it in a ticket, chat, or repository. See [first pairing and conflict resolution](../README.md#connect-each-computer) before merging existing workspaces.

To restart the Mac tunnel, run `launchctl kickstart -k gui/$(id -u)/com.daybloom.sync-tunnel`. To uninstall it, disconnect Daybloom first, then run the following.

```sh
plist="$HOME/Library/LaunchAgents/com.daybloom.sync-tunnel.plist"
launchctl bootout "gui/$(id -u)" "$plist"
rm "$plist"
```

For a lost device, remove that key from `/home/daybloom-link/.ssh/authorized_keys` over the admin connection, end that device's SSH session and rotate the server token. Reconnect the remaining devices with the new token.
