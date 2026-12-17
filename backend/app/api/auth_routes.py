import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import sqlite3
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel

from app.database.database import get_db

router = APIRouter()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000)
    return f"pbkdf2_sha256${salt}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, salt, expected = encoded.split("$", 2)
        if algorithm != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, AttributeError):
        return False


def seed_auth_users(db: sqlite3.Connection) -> None:
    users = (
        ("operator", "Chief Operator", "operator123", "Operator"),
        ("supervisor", "Shift Supervisor", "supervisor123", "Supervisor"),
        ("admin", "Plant Administrator", "admin123", "Admin"),
    )
    for username, display_name, password, role in users:
        if not db.execute("SELECT 1 FROM users WHERE username = ?", (username,)).fetchone():
            db.execute(
                "INSERT INTO users (username, display_name, password_hash, role, active) VALUES (?, ?, ?, ?, 1)",
                (username, display_name, hash_password(password), role),
            )
    db.commit()


class LoginRequest(BaseModel):
    username: str
    password: str


def get_session_user(authorization: str | None = Header(default=None), db: sqlite3.Connection = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    token = authorization.removeprefix("Bearer ").strip()
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    row = db.execute(
        """
        SELECT u.id, u.username, u.display_name, u.role
        FROM auth_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND s.expires_at > ? AND u.active = 1
        """,
        (token, now),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid")
    return dict(row)


@router.post("/login")
def login(request: LoginRequest, db: sqlite3.Connection = Depends(get_db)):
    seed_auth_users(db)
    row = db.execute(
        "SELECT id, username, display_name, password_hash, role, active FROM users WHERE username = ?",
        (request.username.strip().lower(),),
    ).fetchone()
    if not row or not row["active"] or not verify_password(request.password, row["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    token = secrets.token_urlsafe(32)
    created = datetime.now(timezone.utc)
    expires = created + timedelta(hours=8)
    db.execute(
        "INSERT INTO auth_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token, row["id"], created.isoformat(timespec="seconds"), expires.isoformat(timespec="seconds")),
    )
    db.execute("DELETE FROM auth_sessions WHERE expires_at <= ?", (created.isoformat(timespec="seconds"),))
    db.commit()

    return {
        "token": token,
        "user": {
            "id": row["id"],
            "username": row["username"],
            "displayName": row["display_name"],
            "role": row["role"],
        },
    }


@router.get("/me")
def get_me(user=Depends(get_session_user)):
    return {"user": user}


@router.post("/logout")
def logout(authorization: str | None = Header(default=None), db: sqlite3.Connection = Depends(get_db), user=Depends(get_session_user)):
    token = authorization.removeprefix("Bearer ").strip()
    db.execute("DELETE FROM auth_sessions WHERE token = ?", (token,))
    db.commit()
    return {"ok": True}
