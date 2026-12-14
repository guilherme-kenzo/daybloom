#!/bin/bash
set -euo pipefail
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
cd "$(dirname "$0")"
root="$HOME/Library/Application Support/com.daybloom.desktop"
dir="$root/mobile"
label=com.daybloom.mobile
plist="$HOME/Library/LaunchAgents/$label.plist"
session=gui/$(id -u)
if [[ ${1:-} == stop ]]; then
  launchctl bootout "$session/$label" 2>/dev/null || true
  rm -f "$plist" "$dir/phone.daybloom" "$dir/tls.key"
  echo 'Android access revoked.'
  exit
fi
node=$(command -v node)
ip=$(tailscale ip -4)
[[ "$ip" =~ ^100\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'Connect Tailscale first.'; exit 1; }
mkdir -p "$dir" "$HOME/Library/LaunchAgents"
chmod 700 "$dir"
if [[ -e "$dir/phone.daybloom" && ${1:-} != rotate ]]; then
  [[ ${DAYBLOOM_QUIET:-} == 1 ]] || open -R "$dir/phone.daybloom"
  echo 'Use the existing private pairing file. Run with rotate to replace the phone, or stop to revoke.'
  exit
fi
binary=./daybloom
if ! [[ -x "$binary" ]]; then
  cargo build --locked --release --manifest-path ../../src-tauri/Cargo.toml
  binary=../../src-tauri/target/release/daybloom
fi
launchctl bootout "$session/$label" 2>/dev/null || true
install -m 700 "$binary" "$dir/daybloom"
install -m 600 gateway.mjs "$dir/gateway.mjs"
openssl req -x509 -newkey rsa:3072 -nodes -subj "/CN=$ip" -addext "subjectAltName=IP:$ip" -days 730 -keyout "$dir/tls.key" -out "$dir/tls.crt" 2>/dev/null
"$node" --input-type=module - "$root" "$dir" "$ip" <<'JS'
import { readFileSync,writeFileSync } from 'node:fs'
import { randomBytes,X509Certificate } from 'node:crypto'
const [root,dir,ip]=process.argv.slice(2)
const certificate=new X509Certificate(readFileSync(dir+'/tls.crt')).raw.toString('base64')
writeFileSync(dir+'/phone.daybloom',JSON.stringify({url:'https://'+ip+':4749',certificate,token:randomBytes(32).toString('hex')}),{mode:0o600})
JS
/usr/bin/python3 - "$plist" "$node" "$dir" "$label" <<'PY'
import sys,plistlib
path,node,folder,label=sys.argv[1:]
with open(path,'wb') as f:
 plistlib.dump(dict(Label=label,ProgramArguments=[node,folder+'/gateway.mjs'],RunAtLoad=True,KeepAlive=True,ThrottleInterval=20),f)
PY
launchctl bootstrap "$session" "$plist"
echo 'Keep phone.daybloom private. Transfer via Taildrop and choose it under More → Settings → Pip on Android.'
[[ ${DAYBLOOM_QUIET:-} == 1 ]] || open -R "$dir/phone.daybloom"
