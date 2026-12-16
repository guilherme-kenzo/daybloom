"""Small authenticated HTTP service, reachable only through the private proxy."""

import hmac
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from director import CAST, Director, check, complete, describe, number, validate
from memory import Limit, Store

MAX_BODY = 16384


class Village:
    def __init__(self, director):
        self.director = director
        self.lock = threading.Lock()
        self.next_try = 0
        self.failures = 0

    def request(self, data):
        farm = data["farm"]
        check(number(farm))
        op = data["op"]
        d = self.director
        if op == "status":
            calls, cost = d.db.usage()
            return {"state": "ready", "limit": d.limit, "used": calls, "cost": cost}
        if op == "history":
            who = data.get("actor", "")
            before = data.get("before", 2**53 - 1)
            check((who == "" or who in CAST) and number(before))
            entries, more = d.db.history(farm, who, before)
            return {"entries": entries, "more": more}
        check(op in ("confirm", "plan"))
        if op == "plan":
            if type(data["scene"]) is dict and "version" not in data["scene"]:
                return {"state": "upgrade"}
            validate(data["scene"])
        else:
            receipt = data["receipt"]
            check(
                number(receipt["turn"])
                and type(receipt["id"]) is str
                and type(receipt["outcome"]) is str
                and 0 < len(receipt["outcome"]) <= 1600
            )
        # Only one writer/inference sequence. No request queue on mobile reconnects.
        if not self.lock.acquire(False):
            return {"state": "thinking"}
        try:
            if op == "confirm":
                d.db.confirm(farm, receipt, describe, complete)
                return {"state": "saved"}
            if time.monotonic() < self.next_try:
                return {"state": "resting"}
            try:
                plan = d.plan(farm, data["scene"])
            except Limit:
                return {"state": "limit"}
            except Exception as e:  # noqa: BLE001 - redact third-party errors at the HTTP boundary
                self.failures += 1
                self.next_try = time.monotonic() + min(
                    900, 15 * 2 ** min(6, self.failures)
                )
                print("Decision unavailable", type(e).__name__, flush=True)
                return {"state": "resting"}
            self.failures = 0
            return {"state": "ready", "plan": plan}
        finally:
            self.lock.release()


class Handler(BaseHTTPRequestHandler):
    timeout = 12

    def log_message(self, *args):
        pass

    def respond(self, code, data):
        raw = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        if self.path != "/v1/village":
            return self.respond(404, {})
        if not hmac.compare_digest(
            self.headers.get("Authorization", "").encode(), self.server.auth
        ):
            return self.respond(401, {})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BODY or self.headers.get("Transfer-Encoding"):
                return self.respond(413, {})
            data = json.loads(self.rfile.read(size))
            check(data["server"] == self.server.workspace)
            result = self.server.village.request(data)
        except (KeyError, TypeError, ValueError, RecursionError):
            return self.respond(400, {})
        except Exception as e:  # noqa: BLE001 - redact third-party errors at the HTTP boundary
            print("Request unavailable", type(e).__name__, flush=True)
            return self.respond(503, {})
        self.respond(200, result)


class Server(ThreadingHTTPServer):
    def verify_request(self, request, address):
        return address[0] == self.proxy

    def handle_error(self, request, address):
        print("Connection interrupted", flush=True)


if __name__ == "__main__":
    os.umask(0o077)
    env = os.environ
    key = env["VILLAGE_KEY"]
    check(re.fullmatch("[a-f0-9]{64}", key))
    path = Path(env.get("VILLAGE_DATA", Path.home() / ".local/share/daybloom-village"))
    path.mkdir(parents=True, exist_ok=True)
    director = Director(
        Store(path / "village.sqlite"),
        env["OPENROUTER_API_KEY"],
        int(env.get("DAILY_CALLS", "1800")),
    )
    with Server((env["VILLAGE_BIND"], int(env.get("PORT", "4751"))), Handler) as server:
        server.proxy = env["VILLAGE_PROXY"]
        server.auth = ("Bearer " + key).encode()
        server.workspace = env["VILLAGE_WORKSPACE"]
        server.village = Village(director)
        server.serve_forever()
