#!/bin/bash
# Destructive only inside a disposable, fresh GitHub-hosted Ubuntu runner.
set -euo pipefail
cd "$(dirname "$0")"
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
[[ ! -e /etc/daybloom-sync && ! -e /usr/local/bin/daybloom-sync && ! -e /var/lib/daybloom-sync ]]
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp ../install.sh ../daybloom-sync.service apply.sh "$stage/"
cp ../target/release/daybloom-sync "$stage/daybloom-sync"
cd "$stage"
uname -m > ARCH
sha256sum daybloom-sync > SHA256SUMS
sudo ./apply.sh
token_hash=$(sudo sha256sum /etc/daybloom-sync/token)
db=/var/lib/daybloom-sync/daybloom.sqlite3
identity=$(sudo sqlite3 -readonly "$db" 'SELECT id FROM identity')
test -n "$identity"
sudo ./apply.sh
sudo cmp -s daybloom-sync /usr/local/bin/daybloom-sync
# A corrupted download must fail before stopping the service.
pid=$(systemctl show -p MainPID --value daybloom-sync)
cp daybloom-sync good
printf 'damaged' > daybloom-sync
if sudo ./apply.sh; then exit 1; fi
[[ "$pid" == "$(systemctl show -p MainPID --value daybloom-sync)" ]]
# A valid checksum cannot guarantee startup. Exercise automatic rollback as well.
printf '#!/bin/sh\nexit 1\n' > daybloom-sync
sha256sum daybloom-sync > SHA256SUMS
if sudo ./apply.sh; then exit 1; fi
systemctl is-active --quiet daybloom-sync
sudo cmp -s good /usr/local/bin/daybloom-sync
[[ "$token_hash" == "$(sudo sha256sum /etc/daybloom-sync/token)" ]]
[[ "$identity" == "$(sudo sqlite3 -readonly "$db" 'SELECT id FROM identity')" ]]
[[ $(sudo find /var/backups/daybloom-sync -name 'pre-upgrade-*.sqlite3' | wc -l) == 2 ]]
[[ $(curl -fsS -o /dev/null -w '%{http_code}' http://127.0.0.1:4747/healthz) == 204 ]]
echo 'Fresh install, upgrade, integrity rejection and rollback passed.'
