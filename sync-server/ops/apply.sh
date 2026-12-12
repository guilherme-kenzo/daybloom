#!/bin/bash
# Run on the VPS as root, from a private staging directory. No user data in stdout.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
test "$(id -u)" = 0
for tool in systemctl flock python3 openssl sha256sum; do command -v "$tool" >/dev/null; done
exec 9>/run/lock/daybloom-update.lock
flock -n 9 || { echo 'Another Daybloom deployment is running.' >&2; exit 1; }
sha256sum --check SHA256SUMS
[[ "$(cat ARCH)" == "$(uname -m)" ]]
service=daybloom-sync.service
binary=/usr/local/bin/daybloom-sync
unit=/etc/systemd/system/$service
db=/var/lib/daybloom-sync/daybloom.sqlite3
secret=/etc/daybloom-sync/token
backups=/var/backups/daybloom-sync
expected=''

probe() {
  python3 - "$expected" <<'PY'
import json, pathlib, sys, time, urllib.request, uuid
from urllib.error import HTTPError, URLError

secret = pathlib.Path('/etc/daybloom-sync/token').read_text().strip()
client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
base = 'http://127.0.0.1:4747'
for attempt in range(20):
    try:
        with client.open(base + '/healthz', timeout=2) as response:
            if response.status != 204:
                sys.exit('Bad health response')
        break
    except URLError:
        time.sleep(0.25)
else:
    sys.exit('Health check failed')
req = urllib.request.Request(base + '/v1/read', b'{}', {'Content-Type': 'application/json'})
try:
    client.open(req, timeout=3)
except HTTPError as error:
    if error.code != 401:
        raise
else:
    sys.exit('Unauthenticated request was accepted')
req.add_header('Authorization', 'Bearer ' + secret)
with client.open(req, timeout=10) as response:
    identity = str(uuid.UUID(json.load(response)['server']))
if sys.argv[1] and identity != sys.argv[1]:
    sys.exit('Server identity changed')
PY
}

rollback() {
  trap - EXIT
  echo 'Upgrade failed. Restoring the previous service and executable.' >&2
  install -m 0755 previous-bin "$binary.restore"
  mv -f "$binary.restore" "$binary"
  install -m 0644 previous-unit "$unit"
  systemctl daemon-reload
  systemctl reset-failed "$service" || true
  systemctl restart "$service"
  probe
  echo 'Previous server is healthy. Database left in place.' >&2
  exit 1
}

if [[ -e "$binary" || -e "$unit" || -e "$db" || -e "$secret" ]]; then
  # A partial installation must never silently become a new, empty server.
  [[ -s "$binary" && -s "$unit" && -s "$db" && -s "$secret" ]] ||
    { echo 'Incomplete installation. Inspect the database and token before proceeding.' >&2; exit 1; }
  systemctl is-active --quiet "$service"
  cp "$binary" previous-bin
  cp "$unit" previous-unit
  install -d -m 0700 "$backups"
  backup=$(mktemp "$backups/pre-upgrade-XXXXXXXX.sqlite3")
  trap rollback EXIT
  systemctl stop "$service"
  expected=$(python3 - "$db" "$backup" <<'PY'
import sqlite3, sys, uuid
src = sqlite3.connect('file:' + sys.argv[1] + '?mode=ro', uri=True)
dest = sqlite3.connect(sys.argv[2])
src.backup(dest)
if dest.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
    sys.exit('Database backup verification failed')
print(uuid.UUID(dest.execute('SELECT id FROM identity WHERE singleton=1').fetchone()[0]))
PY
  )
  echo "Verified backup at $backup"
fi

./install.sh
systemctl is-active --quiet "$service"
probe
trap - EXIT
if [[ -n "$expected" ]]; then
  # Rotate only our own snapshots after a successful upgrade.
  python3 - "$backups" <<'PY'
import pathlib, sys
copies = pathlib.Path(sys.argv[1]).glob('pre-upgrade-????????.sqlite3')
for old in sorted(copies, key=lambda path: path.stat().st_mtime_ns, reverse=True)[3:]:
    old.unlink()
PY
fi
echo 'Authenticated Daybloom health check passed.'
