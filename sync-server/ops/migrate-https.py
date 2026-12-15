#!/usr/bin/env python3
"""Move an existing Mac connection to the verified HTTPS origin of the same server."""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import ssl
import tempfile
import urllib.parse
import uuid

ROOT = Path.home() / "Library/Application Support/com.daybloom.desktop"


def atomic(path, raw):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(raw)
        tmp.flush()
        os.fsync(tmp.fileno())
    os.replace(tmp.name, path)


def probe(origin, config, certificate_sha256=None):
    # Do not accept redirects, credentials in URLs or TLS verification overrides.
    url = urllib.parse.urlsplit(origin)
    if (url.scheme != "https" or not url.hostname or url.username is not None
            or url.password is not None or url.path not in ("", "/") or url.query or url.fragment
            or url.port == 0):
        raise ValueError("Pass the HTTPS origin verified in your provider's dashboard")
    if certificate_sha256 is not None:
        certificate_sha256 = certificate_sha256.replace(":", "").lower()
        if len(certificate_sha256) != 64 or not all(c in "0123456789abcdef" for c in certificate_sha256):
            raise ValueError("Expected a SHA-256 certificate fingerprint")
    ctx = ssl.create_default_context()
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2

    def check(path, code, payload=None, auth=False):
        client = http.client.HTTPSConnection(url.hostname, url.port or 443, timeout=25, context=ctx)
        headers = {"Content-Type": "application/json"}
        if auth:
            headers["Authorization"] = "Bearer " + config["token"]
        try:
            if certificate_sha256 is not None:
                # Verify this exact connection before sending any request or token.
                client.connect()
                digest = hashlib.sha256(client.sock.getpeercert(binary_form=True)).hexdigest()
                if digest != certificate_sha256:
                    raise ValueError("Unexpected TLS certificate. Configuration unchanged.")
            client.request("GET" if payload is None else "POST", path,
                           json.dumps(payload).encode() if payload is not None else None, headers)
            response = client.getresponse()
            if response.status != code:
                raise ValueError(f"{path} returned {response.status}, expected {code}")
            if auth and code == 200:
                return json.loads(response.read(8 * 1024 * 1024 + 1024))
        finally:
            client.close()

    check("/healthz", 204)
    check("/v1/read", 401, {})
    check("/v1/write", 401, {})
    check("/v1/read", 412, {"server": str(uuid.uuid4())}, True)
    data = check("/v1/read", 200, {"server": config["server"]}, True)
    if data.get("server") != config["server"] or not data.get("head") or not data.get("doc"):
        raise ValueError("Server identity or current workspace missing. Configuration unchanged.")
    print("Verified TLS, access controls, history checks and the current workspace.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Verified HTTPS origin of your existing server")
    parser.add_argument("--certificate-sha256", help="Also verify the leaf certificate from a trusted admin channel")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    os.umask(0o077)
    path = ROOT / "sync-connection.json"
    old = path.read_bytes()
    cfg = json.loads(old)
    probe(args.origin, cfg, args.certificate_sha256)
    if not args.apply:
        return
    cfg["url"] = args.origin.rstrip("/")
    if old != path.read_bytes():
        raise SystemExit("Connection changed during verification. Retry.")
    backup = ROOT / "before-https.json"
    if not backup.exists():
        atomic(backup, old)
    elif old != backup.read_bytes() and cfg["url"] != json.loads(old)["url"]:
        atomic(ROOT / f"before-https-{uuid.uuid4()}.json", old)
    raw = json.dumps(cfg, separators=(",", ":")).encode()
    atomic(path, raw)
    atomic(ROOT / "sync.daybloom", raw)
    print("Saved the HTTPS connection and private Android import file with mode 0600.")


if __name__ == "__main__":
    main()
