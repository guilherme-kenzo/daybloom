"""Read sync-connection.json from stdin. Write only to a private service.env."""

import hashlib
import json
import sys
import uuid

if sys.stdout.isatty():
    raise SystemExit("Pipe the result to a private service.env file.")
config = json.load(sys.stdin)
server = str(uuid.UUID(config["server"]))
token = config["token"]
print("VILLAGE_WORKSPACE=" + server)
print(
    "VILLAGE_KEY="
    + hashlib.sha256(f"daybloom-village-v1:{server}:{token}".encode()).hexdigest()
)
