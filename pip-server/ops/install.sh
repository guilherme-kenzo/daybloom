#!/bin/bash
# User service. No root, credentials in the repository, or public listener.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH"
root="$HOME/.local/share/daybloom-pip"
bin="$HOME/.local/bin/daybloom-pip"
units="$HOME/.config/systemd/user"
config="$HOME/.config/daybloom-pip"
mode=${1:-install}
case "$mode" in
    stop) systemctl --user disable --now daybloom-pip.service; exit ;;
    install|rotate) ;;
    *) echo 'Usage: install.sh [install | rotate | stop]' >&2; exit 1 ;;
esac
src=${PIP_BINARY:-../target/release/daybloom-pip}
"$src" --version
grep -qi 'logged in using ChatGPT' < <(codex login status 2>&1) || { echo 'Sign in to Codex with ChatGPT first.' >&2; exit 1; }
ip=$(tailscale ip -4)
mkdir -p "$root" "$config" "$units" "$HOME/.local/bin"
chmod 700 "$root" "$config"
python3 credentials.py "$root" "$ip" "$mode"
install -m700 "$src" "$bin.next"
mv -f "$bin.next" "$bin"
install -m600 daybloom-pip.service "$units/daybloom-pip.service"
systemctl --user daemon-reload
systemctl --user enable daybloom-pip.service
systemctl --user restart daybloom-pip.service
python3 check.py --wait
echo 'Ready. Run daybloom-pip qr to connect a phone.'
