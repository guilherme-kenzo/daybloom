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
