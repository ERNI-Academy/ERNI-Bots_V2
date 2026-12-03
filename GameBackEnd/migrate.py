"""Database setup for containers: what startup.sh runs before the server.

Several replicas can start at the same time, and the migration scripts aren't
safe to run concurrently, so they run under a Postgres advisory lock: one
replica migrates while the others wait, then find nothing left to do. It waits
for the database first, because a new pod can't always reach it right away.

Failure handling matches startup.sh: create_db.py and the seed are best effort,
a failed migration stops the pod.
"""

import os
import subprocess
import sys
import time

from sqlalchemy import text

from db import engine

# Any fixed number, the same in every replica.
LOCK_ID = 7242026


def wait_for_database(attempts: int = 30, delay: float = 2) -> None:
    for attempt in range(1, attempts + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return
        except Exception as exc:  # any connection error means "not reachable yet"
            print(f"[migrate] database not reachable ({attempt}/{attempts}): {type(exc).__name__}", flush=True)
            time.sleep(delay)
    sys.exit("[migrate] database unreachable, giving up")


def run(script: str, required: bool) -> None:
    print(f"[migrate] {script}", flush=True)
    result = subprocess.run([sys.executable, script], check=False)
    if result.returncode != 0 and required:
        sys.exit(f"[migrate] {script} failed, aborting")


def main() -> None:
    wait_for_database()
    postgres = engine.dialect.name == "postgresql"
    with engine.connect() as conn:
        if postgres:
            conn.execute(text("SELECT pg_advisory_lock(:id)"), {"id": LOCK_ID})
        try:
            run("create_db.py", required=False)
            run("scripts/migrate_player_season_stats.py", required=True)
            run("scripts/migrate_battle_player_guess.py", required=True)
            run("scripts/migrate_teams.py", required=True)
            if os.getenv("SEED_DB", "false") == "true":
                run("scripts/seed.py", required=False)
        finally:
            if postgres:
                conn.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": LOCK_ID})
    print("[migrate] done", flush=True)


if __name__ == "__main__":
    main()
