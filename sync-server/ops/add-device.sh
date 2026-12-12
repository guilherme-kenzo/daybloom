#!/bin/bash
# Authorize one device's public key for loopback sync, with no shell or file access.
set -euo pipefail
key=${1:?Specify the path of the device Ed25519 public key}
ssh-keygen -lf "$key" >/dev/null
read -r algorithm material _ < "$key"
[[ "$algorithm" == ssh-ed25519 && "$material" =~ ^[A-Za-z0-9+/]{68}$ ]]
ssh -T -F "$HOME/.ssh/daybloom/config" -o StrictHostKeyChecking=yes daybloom-admin \
  "bash -se -- $material" <<'SERVER'
set -euo pipefail
umask 077
account=daybloom-link
home=/home/$account
policy=/etc/ssh/sshd_config.d/01-daybloom-link.conf
if ! id "$account" >/dev/null 2>&1; then
  [[ ! -e "$home" ]]
  useradd --system --no-create-home --home-dir "$home" --shell /usr/sbin/nologin "$account"
fi
[[ $(getent passwd "$account" | cut -d: -f6,7) == "$home:/usr/sbin/nologin" ]]
# Root owns the key list. The device can neither modify it nor start a session.
install -d -o root -g root -m 0755 "$home" "$home/.ssh"
if [[ ! -f "$policy" ]]; then
  trap 'rm -f "$policy"' EXIT
  cat > "$policy" <<'POLICY'
Match User daybloom-link
    AuthenticationMethods publickey
    AllowTcpForwarding local
    PermitOpen 127.0.0.1:4747
    PermitListen none
    AllowStreamLocalForwarding no
    AllowAgentForwarding no
    X11Forwarding no
    PermitTunnel no
    MaxSessions 0
    PermitTTY no
Match all
POLICY
  sshd -t
  systemctl reload ssh
  trap - EXIT
fi
effective=$(sshd -T -C user="$account",host=localhost,addr=127.0.0.1)
for rule in 'maxsessions 0' 'allowtcpforwarding local' 'permitopen 127.0.0.1:4747' \
  'allowstreamlocalforwarding no' 'authenticationmethods publickey'; do
  grep -Fxq "$rule" <<< "$effective"
done
keys=$home/.ssh/authorized_keys
entry="restrict,port-forwarding,permitopen=\"127.0.0.1:4747\" ssh-ed25519 $1"
touch "$keys"
chmod 0644 "$keys"
if ! grep -Fxq "$entry" "$keys"; then printf '%s\n' "$entry" >> "$keys"; fi
ssh-keygen -lf "$keys"
SERVER
