"""Keep two verified, private SQLite snapshots, including active WAL transactions."""

import os
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path


def snapshot(root):
    source = root / "village.sqlite"
    if not source.is_file():
        raise FileNotFoundError(source)
    with tempfile.TemporaryDirectory(dir=root) as folder:
        temp = Path(folder) / "snapshot"
        with (
            closing(sqlite3.connect(source)) as db,
            closing(sqlite3.connect(temp)) as backup,
        ):
            db.backup(backup, pages=256)
            backup.execute("PRAGMA journal_mode=DELETE")
            if backup.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
                raise RuntimeError("Snapshot verification failed")
        latest = root / "latest.sqlite"
        if latest.exists():
            os.replace(latest, root / "previous.sqlite")
        os.replace(temp, latest)


if __name__ == "__main__":
    os.umask(0o077)
    snapshot(
        Path(
            os.environ.get(
                "VILLAGE_DATA", Path.home() / ".local/share/daybloom-village"
            )
        )
    )
