"""Private file permissions, credential rotation and refusal to silently change hosts."""
import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile

with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    def provision(mode='install', ip='100.64.0.3', success=True):
        result=subprocess.run([sys.executable, 'ops/credentials.py', d, ip, mode],capture_output=True)
        assert (result.returncode==0)==success
    provision(ip='127.0.0.1',success=False)
    provision()
    file=root/'phone.daybloom'
    original=json.loads(file.read_bytes())
    for f in [file, root/'tls.crt', root/'tls.key']:
        assert stat.S_IMODE(f.stat().st_mode)==0o600
    provision()
    provision(ip='100.64.0.4',success=False)
    assert original==json.loads(file.read_bytes())
    (root/'invite.json').touch()
    provision('rotate')
    rotated=json.loads(file.read_bytes())
    assert original['certificate']!=rotated['certificate']
    assert original['token']!=rotated['token']
    assert not (root/'invite.json').exists()

with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    def relay(host='pip.example.org',proxy='100.64.0.2',mode='install',success=True):
        result=subprocess.run([sys.executable,'ops/credentials.py',d,'100.64.0.3',mode,host,proxy],capture_output=True)
        assert (result.returncode==0)==success, result.stderr
    for invalid in ['example.org:443','foo.local','localhost','https://a.b','1.2.3.4','evil/../../etc','a..b','bad@host.tld']:
        relay(host=invalid,success=False)
    for invalid in ['100.64.0.3','127.0.0.1','0.0.0.0','192.168.1.1']:
        relay(proxy=invalid,success=False)
    relay()
    pair=root/'relay.json'
    initial=json.loads(pair.read_bytes())
    assert 'token' not in initial and initial['url']=='https://pip.example.org'
    subprocess.run(['openssl','verify','-CAfile',str(root/'tls.crt'),'-verify_hostname',
                    'pip.example.org',str(root/'tls.crt')],check=True,capture_output=True)
    (root/'devices').mkdir()
    relay()
    relay(host='changed.example.org',success=False)
    assert json.loads(pair.read_bytes())==initial and (root/'devices').exists()
    relay(mode='rotate')
    assert json.loads(pair.read_bytes())!=initial and not (root/'devices').exists()
