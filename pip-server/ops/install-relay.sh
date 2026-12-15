#!/bin/bash
# Separate identity so existing direct clients can migrate independently.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH"
if [[ $# -lt 2 || $# -gt 3 ]]; then
  echo 'Usage: install-relay.sh HOSTNAME PROXY_TAILSCALE_IPV4 [install|rotate]' >&2
  exit 1
fi
src=${PIP_BINARY:-../target/release/daybloom-pip}
"$src" --version
grep -qi 'logged in using ChatGPT' < <(codex login status 2>&1) || { echo 'Sign in to Codex with ChatGPT first.' >&2; exit 1; }
ip=$(tailscale ip -4)
root="$HOME/.local/share/daybloom-pip-relay"
private="$HOME/.local/share/daybloom-pip"
bin="$HOME/.local/bin/daybloom-pip-relay"
units="$HOME/.config/systemd/user"
mkdir -p "$root" "$units" "$HOME/.local/bin" "$HOME/.config/daybloom-pip"
chmod 700 "$root"
if [[ ! -e "$root/relay.json" && -d "$private" ]]; then
  # Keep the host limits in force, including subsequent permission changes.
  if [[ ! -e "$root/pip-profile.json" && ! -L "$root/pip-profile.json" ]]; then
    ln -s "$private/pip-profile.json" "$root/pip-profile.json"
  fi
  if [[ -f "$private/phone/pip-profile.json" && ! -e "$root/phone/pip-profile.json" ]]; then
    install -Dm600 "$private/phone/pip-profile.json" "$root/phone/pip-profile.json"
  fi
fi
python3 credentials.py "$root" "$ip" "${3:-install}" "$1" "$2"
install -m700 "$src" "$bin.next"
mv -f "$bin.next" "$bin"
install -m600 daybloom-pip-relay.service "$units/"
systemctl --user daemon-reload
systemctl --user enable daybloom-pip-relay.service
systemctl --user restart daybloom-pip-relay.service
python3 check.py --relay --wait
echo 'Verify the public route with check.py --relay --public before issuing a QR.'
