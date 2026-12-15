"""Exercise the same pinned HTTPS profile exchange Android uses. Never log secrets."""
import argparse
import atexit
import base64
import hashlib
import http.client
import json
import os
from pathlib import Path
import secrets
import socket
import ssl
import time
from urllib.parse import urlsplit

def load(relay=False):
    if relay:
        root=Path.home()/'.local/share/daybloom-pip-relay'
        cfg=json.loads((root/'relay.json').read_bytes())
        # Exercise the device registry without consuming an outstanding QR.
        # The credential lives only for this diagnostic process.
        cfg['token']=secrets.token_hex(32)
        digest=hashlib.sha256(cfg['token'].encode()).hexdigest()
        path=root/'devices'/digest[:16]
        path.parent.mkdir(mode=0o700,exist_ok=True)
        with path.open('x') as f:
            atexit.register(path.unlink,missing_ok=True)
            f.write(f'{digest} {int(time.time())}')
        return cfg
    default = Path.home()/'.local/share/daybloom-pip/phone.daybloom'
    return json.loads(Path(os.environ.get('PIP_FILE', default)).read_bytes())

def request(cfg, action, payload, token=None, status=200):
    dest = urlsplit(cfg['url'])
    der = base64.b64decode(cfg['certificate'])
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.load_verify_locations(cadata=der)
    client = http.client.HTTPSConnection(dest.hostname, dest.port, context=ctx,
                                         timeout=195 if action=='ask' else 6)
    try:
        if cfg.get('relay') and not cfg.get('public'):
            raw=socket.create_connection((cfg['listen'],4750),timeout=client.timeout)
            client.sock=ctx.wrap_socket(raw,server_hostname=dest.hostname)
            client.auto_open=False
        else:
            client.connect()
        if client.sock.getpeercert(binary_form=True) != der:
            raise ValueError('Wrong certificate')
        client.request('POST', '/v1/'+action, json.dumps(payload),
            {'Content-Type':'application/json', 'Authorization':'Bearer '+(token or cfg['token'])})
        result = client.getresponse()
        if result.status != status:
            raise RuntimeError(f'{action} expected {status}, got {result.status}')
        return json.loads(result.read()) if status==200 else None
    finally:
        client.close()

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--wait', action='store_true')
    parser.add_argument('--live', action='store_true', help='Use Codex with a synthetic prompt')
    parser.add_argument('--relay', action='store_true', help='Check the dedicated relay instance on the host')
    parser.add_argument('--public', action='store_true', help='Test via public DNS with --relay')
    args = parser.parse_args()
    os.umask(0o077)
    cfg = load(args.relay)
    cfg['public']=args.public
    for i in range(30):
        try:
            info = request(cfg,'profile',{})
            break
        except (OSError, RuntimeError):
            if not args.wait or i==29:
                raise
            time.sleep(0.5)
    print('HTTPS and profile OK. Configured sources:', ', '.join(info['available']))
    request(cfg,'profile',{},token='invalid',status=401)
    for endpoint in ['read','write','exec']:
        request(cfg,endpoint,{},status=404)
    print('Invalid token and unrelated operations rejected.')
    if args.live:
        prompt = dict(today='2026-12-14',tomorrow='2026-12-15',tasks=[],projects=[],
                      request='Create one task called Water basil for tomorrow. No tool calls.')
        result = request(cfg,'ask',dict(context=json.dumps(prompt),profile=info['profile']))
        actions = json.loads(result['reply'])['actions']
        if len(actions)!=1 or actions[0]['kind']!='create' or actions[0]['date']!='2026-12-15':
            raise RuntimeError('Unexpected reply for sample task')
        print('Live Codex reply validated. No workspace was changed.')
