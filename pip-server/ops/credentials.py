"""Create the host identity locally. Preserve pairings across service upgrades."""
import base64
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import ssl
import subprocess
import sys
import tempfile

os.umask(0o077)
root, ip, mode = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
if ipaddress.ip_address(ip) not in ipaddress.ip_network('100.64.0.0/10'):
    sys.exit('Connect this host to Tailscale first.')
if mode not in ('install','rotate') or len(sys.argv) not in (4,6):
    sys.exit('Expected root, IP, mode and optionally relay hostname and private proxy IP.')
relay = len(sys.argv) == 6
if relay:
    host, proxy = sys.argv[4:]
    if (len(host)>253 or '.' not in host or not re.fullmatch(r'[a-z]{2,63}',host.split('.')[-1])
            or host.split('.')[-1] in ('localhost','lan','local','internal','arpa')
            or not all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?',part) for part in host.split('.'))):
        sys.exit('Pass a DNS hostname without scheme, port or path.')
    if ipaddress.ip_address(proxy) not in ipaddress.ip_network('100.64.0.0/10') or proxy == ip:
        sys.exit('Expected the private IPv4 address of a separate proxy.')
    identity = dict(url='https://'+host, relay=True, listen=ip, proxy=proxy)
    san = 'DNS:'+host
else:
    identity = dict(url=f'https://{ip}:4749')
    host = ip
    san = 'IP:'+ip
pair = root/('relay.json' if relay else 'phone.daybloom')
if (root/('phone.daybloom' if relay else 'relay.json')).exists():
    sys.exit('Use separate directories for relay and direct identities.')
cert, key = root/'tls.crt', root/'tls.key'
if mode == 'install' and any(p.exists() for p in (pair, cert, key)):
    if not all(p.is_file() for p in (pair, cert, key)):
        sys.exit('Incomplete identity. Restore it or explicitly rotate.')
    saved = json.loads(pair.read_bytes())
    der = ssl.PEM_cert_to_DER_cert(cert.read_text())
    if any(saved.get(k) != v for k,v in identity.items()) or base64.b64decode(saved['certificate']) != der:
        sys.exit('Host address or certificate changed. Explicitly rotate and reconnect.')
    sys.exit(0)

with tempfile.TemporaryDirectory(dir=root) as temp:
    new = Path(temp)
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt',
                    'ec_paramgen_curve:prime256v1', '-nodes', '-sha256', '-days', '730',
                    '-subj', '/CN=Daybloom Pip', '-addext', f'subjectAltName={san}',
                    '-addext', 'basicConstraints=critical,CA:FALSE',
                    '-keyout', str(new/key.name), '-out', str(new/cert.name)],
                   check=True, stderr=subprocess.DEVNULL)
    der = ssl.PEM_cert_to_DER_cert((new/cert.name).read_text())
    if not relay:
        identity['token']=secrets.token_hex(32)
    identity['certificate']=base64.b64encode(der).decode()
    (new/pair.name).write_text(json.dumps(identity))
    (root/'invite.json').unlink(missing_ok=True)
    if relay and (root/'devices').exists():
        (root/'devices').rename(root/('revoked-'+secrets.token_hex(8)))
    for path in (cert, key, pair):
        (new/path.name).replace(path)
