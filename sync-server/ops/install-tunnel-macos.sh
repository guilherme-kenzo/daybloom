#!/bin/bash
# Launch a loopback-only tunnel on login and reconnect after network interruptions.
set -euo pipefail
umask 077
[[ $(uname -s) == Darwin ]]
agent=com.daybloom.sync-tunnel
domain=gui/$(id -u)
plist="$HOME/Library/LaunchAgents/$agent.plist"
config="$HOME/.ssh/daybloom/config"
[[ -s "$config" && -s "$HOME/.ssh/daybloom/tunnel" && -s "$HOME/.ssh/daybloom/known_hosts" ]]
if launchctl print "$domain/$agent" >/dev/null 2>&1; then
  echo "Tunnel is installed. Use launchctl kickstart -k $domain/$agent to reconnect."
  exit 0
fi
if lsof -nP -iTCP:4747 -sTCP:LISTEN >/dev/null; then
  echo 'Port 4747 is busy. Inspect the listener before starting the tunnel.' >&2
  exit 1
fi
mkdir -p "$(dirname "$plist")"
python3 - "$agent" "$plist" "$config" <<'PY'
import os, plistlib, sys, tempfile
name, path, config = sys.argv[1:]
with tempfile.NamedTemporaryFile(dir=os.path.dirname(path), delete=False) as out:
    plistlib.dump({
        'Label': name,
        'ProgramArguments': ['/usr/bin/ssh', '-NT', '-F', config,
                             '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
                             '-o', 'ExitOnForwardFailure=yes', 'daybloom-tunnel'],
        'RunAtLoad': True,
        'KeepAlive': True,
        'ThrottleInterval': 20,
        'ProcessType': 'Background',
    }, out)
os.replace(out.name, path)
PY
plutil -lint "$plist"
launchctl bootstrap "$domain" "$plist"
for _ in {1..20}; do
  if [[ $(curl --noproxy '*' -s -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:4747/healthz) == 204 ]]; then
    echo 'Daybloom tunnel ready on http://127.0.0.1:4747'
    exit 0
  fi
  sleep 1
done
echo 'The tunnel is installed but the server has not answered yet.' >&2
exit 1
