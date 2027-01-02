"""Create the first administrator account (one-time, CLI/environment based).

Usage (from the backend directory):
    python scripts/create_admin.py --email admin@example.com --name "Admin"
    ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=... ADMIN_NAME="Admin" python scripts/create_admin.py

When no password is supplied the script prompts for one interactively.
No administrator credentials are ever hardcoded and no HTTP endpoint can
create an administrator account.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import func, select  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import User  # noqa: E402
from app.security import hash_password  # noqa: E402


def _fail(message: str) -> int:
    print(message, file=sys.stderr)
    return 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create a Proofolio administrator account.")
    parser.add_argument("--email", default=os.getenv("ADMIN_EMAIL", ""))
    parser.add_argument("--name", default=os.getenv("ADMIN_NAME", "Proofolio Admin"))
    parser.add_argument("--password", default=os.getenv("ADMIN_PASSWORD", ""))
    args = parser.parse_args(argv)

    email = (args.email or "").strip().lower()
    if not email or "@" not in email or email.startswith("@") or email.endswith("@"):
        return _fail("A valid --email (or ADMIN_EMAIL) is required.")

    password = args.password or ""
    if not password:
        password = getpass.getpass("Admin password (min 8 characters): ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            return _fail("Passwords did not match.")
    if len(password) < 8:
        return _fail("Password must be at least 8 characters.")

    name = " ".join((args.name or "").split()) or "Proofolio Admin"

    if settings.auto_create_tables:
        Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(func.lower(User.email) == email))
        if existing:
            if existing.role == "admin":
                print("An administrator with this email already exists; no changes were made.")
                return 0
            return _fail("An account with this email already exists and is not an administrator. Use another email.")
        admin = User(
            email=email,
            password_hash=hash_password(password),
            full_name=name,
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.commit()

    print(f"Administrator account created for {email}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
