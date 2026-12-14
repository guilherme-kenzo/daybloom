"""Create the host identity locally. Preserve pairings across service upgrades."""
import base64
import ipaddress
import json
import os
from pathlib import Path
import secrets
import ssl
import subprocess
import sys
import tempfile

os.umask(0o077)
root, ip, mode = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
if ipaddress.ip_address(ip) not in ipaddress.ip_network('100.64.0.0/10'):
    sys.exit('Connect this host to Tailscale first.')
url = f'https://{ip}:4749'
pair = root/'phone.daybloom'
cert, key = root/'tls.crt', root/'tls.key'
if mode == 'install' and any(p.exists() for p in (pair, cert, key)):
    if not all(p.is_file() for p in (pair, cert, key)):
        sys.exit('Incomplete identity. Restore it or explicitly rotate.')
    saved = json.loads(pair.read_bytes())
    der = ssl.PEM_cert_to_DER_cert(cert.read_text())
    if saved['url'] != url or base64.b64decode(saved['certificate']) != der:
        sys.exit('Host address or certificate changed. Explicitly rotate and reconnect.')
    sys.exit(0)

with tempfile.TemporaryDirectory(dir=root) as temp:
    new = Path(temp)
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt',
                    'ec_paramgen_curve:prime256v1', '-nodes', '-sha256', '-days', '730',
                    '-subj', f'/CN={ip}', '-addext', f'subjectAltName=IP:{ip}',
                    '-addext', 'basicConstraints=critical,CA:FALSE',
                    '-keyout', str(new/key.name), '-out', str(new/cert.name)],
                   check=True, stderr=subprocess.DEVNULL)
    der = ssl.PEM_cert_to_DER_cert((new/cert.name).read_text())
    (new/pair.name).write_text(json.dumps(dict(url=url, token=secrets.token_hex(32),
                              certificate=base64.b64encode(der).decode())))
    (root/'invite.json').unlink(missing_ok=True)
    for path in (cert, key, pair):
        (new/path.name).replace(path)
