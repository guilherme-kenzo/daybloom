#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ "$(id -u)" != 0 ]; then
  echo 'Run sudo ./install.sh in the extracted Linux package.' >&2
  exit 1
fi
command -v systemctl >/dev/null
command -v openssl >/dev/null
test -x ./daybloom-sync
case "$(uname -m)" in
  aarch64|arm64) arch=aarch64 ;;
  x86_64|amd64) arch=x86_64 ;;
  *) echo 'Build from source for this architecture.' >&2; exit 1 ;;
esac
if [ -f ARCH ] && [ "$(cat ARCH)" != "$arch" ]; then
  echo "Use the $arch package for this machine." >&2
  exit 1
fi
install -d -m 0700 /etc/daybloom-sync
if [ ! -e /etc/daybloom-sync/token ]; then
  (umask 077 && openssl rand -hex 32 > /etc/daybloom-sync/token)
fi
test -s /etc/daybloom-sync/token
install -D -m 0755 daybloom-sync /usr/local/bin/daybloom-sync.new
mv -f /usr/local/bin/daybloom-sync.new /usr/local/bin/daybloom-sync
install -m 0644 daybloom-sync.service /etc/systemd/system/daybloom-sync.service
systemctl daemon-reload
systemctl enable daybloom-sync.service
systemctl restart daybloom-sync.service
echo 'Daybloom listens on 127.0.0.1:4747. Read README.md to connect your devices.'
