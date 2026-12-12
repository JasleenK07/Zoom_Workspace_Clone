import hashlib
import hmac
import os
import random
import re
import secrets
import sqlite3
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

DB = str(Path(__file__).with_name("zoom.db"))
SECRET_FILE = Path(__file__).with_name(".jwt_secret")
JWT_ALGORITHM = "HS256"
JWT_EXP_HOURS = 24


def load_jwt_secret() -> str:
    env_secret = os.environ.get("JWT_SECRET", "").strip()
    if env_secret:
        return env_secret
    if SECRET_FILE.exists():
        stored = SECRET_FILE.read_text(encoding="utf-8").strip()
        if stored:
            return stored
    generated = secrets.token_urlsafe(48)
    SECRET_FILE.write_text(generated, encoding="utf-8")
    return generated


JWT_SECRET = load_jwt_secret()

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS meetings(
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, title TEXT NOT NULL, description TEXT DEFAULT '',
  host_id INTEGER NOT NULL REFERENCES users(id), is_instant INTEGER DEFAULT 0,
  scheduled_at TEXT, duration_min INTEGER DEFAULT 30,
  status TEXT DEFAULT 'scheduled' CHECK(status IN ('scheduled','live','ended')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS participants(
  id INTEGER PRIMARY KEY, meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL, joined_at TEXT DEFAULT CURRENT_TIMESTAMP, left_at TEXT,
  is_host INTEGER DEFAULT 0, is_muted INTEGER DEFAULT 0, is_cam_off INTEGER DEFAULT 0,
  last_seen_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_meet_sched ON meetings(scheduled_at);
"""


def db():
    c = sqlite3.connect(DB, timeout=10.0, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    c.execute("PRAGMA journal_mode=WAL")
    c.execute("PRAGMA busy_timeout=5000")
    return c


@contextmanager
def get_db(write: bool = False):
    c = db()
    try:
        if write:
            c.execute("BEGIN IMMEDIATE")
        yield c
        if write:
            c.execute("COMMIT")
    except Exception:
        if write:
            try:
                c.execute("ROLLBACK")
            except sqlite3.Error:
                pass
        raise
    finally:
        c.close()


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        return False
    parts = stored.split("$")
    if len(parts) != 3:
        return False
    try:
        salt = bytes.fromhex(parts[1])
        expected = bytes.fromhex(parts[2])
    except ValueError:
        return False
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return hmac.compare_digest(derived, expected)


def create_access_token(user: dict) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user["id"]),
        "email": user["email"],
        "name": user["name"],
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_EXP_HOURS)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid authentication token.")


def get_optional_user(authorization: Optional[str] = Header(default=None)) -> Optional[dict]:
    if not authorization:
        return None
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Invalid authorization header.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    payload = decode_token(token)
    try:
        uid = int(payload["sub"])
    except (KeyError, ValueError):
        raise HTTPException(401, "Invalid authentication token.")
    with get_db() as c:
        u = c.execute("SELECT id, name, email FROM users WHERE id=?", (uid,)).fetchone()
        if not u:
            raise HTTPException(401, "User account no longer exists.")
        return dict(u)


def require_user(user: Optional[dict] = Depends(get_optional_user)) -> dict:
    if not user:
        raise HTTPException(401, "Authentication required. Please sign in.")
    return user


def new_code(c):
    while True:
        code = str(random.randint(10**9, 10**10 - 1))
        if not c.execute("SELECT 1 FROM meetings WHERE code=?", (code,)).fetchone():
            return code


def ensure_migrations(c):
    user_cols = {r["name"] for r in c.execute("PRAGMA table_info(users)").fetchall()}
    if "password_hash" not in user_cols:
        c.execute("ALTER TABLE users ADD COLUMN password_hash TEXT DEFAULT ''")
    if "created_at" not in user_cols:
        c.execute("ALTER TABLE users ADD COLUMN created_at TEXT")

    part_cols = {r["name"] for r in c.execute("PRAGMA table_info(participants)").fetchall()}
    additions = {
        "is_host": "INTEGER DEFAULT 0",
        "is_muted": "INTEGER DEFAULT 0",
        "is_cam_off": "INTEGER DEFAULT 0",
        "last_seen_at": "TEXT",
    }
    for col, ddl in additions.items():
        if col not in part_cols:
            c.execute(f"ALTER TABLE participants ADD COLUMN {col} {ddl}")


def seed_demo_account(c):
    demo = c.execute("SELECT id FROM users WHERE lower(email)=lower(?)", ("demo@zoom.local",)).fetchone()
    if demo:
        demo_id = demo["id"]
    else:
        cur = c.execute(
            "INSERT INTO users(name,email,password_hash) VALUES(?,?,?)",
            ("Demo User", "demo@zoom.local", hash_password("ZoomDemo123")),
        )
        demo_id = cur.lastrowid

    now = datetime.now()
    meetings = [
        ("Quarterly Product Planning", "Align priorities, milestones, and owners for the next quarter.", now + timedelta(days=1, hours=2), 60, "scheduled"),
        ("Customer Success Check-in", "Review onboarding progress and next steps with the customer team.", now + timedelta(days=3, hours=4), 30, "scheduled"),
        ("Engineering Sprint Review", "Demo completed work and discuss improvements for the next sprint.", now + timedelta(days=7, hours=1), 45, "scheduled"),
        ("Marketing Campaign Retrospective", "Review campaign results, learnings, and follow-up actions.", now - timedelta(days=1), 45, "ended"),
        ("Design System Workshop", "Finalize component priorities and accessibility improvements.", now - timedelta(days=3), 60, "ended"),
        ("Weekly Leadership Sync", "Share team updates, risks, and decisions.", now - timedelta(days=6), 30, "ended"),
    ]
    for title, description, scheduled_at, duration, status in meetings:
        exists = c.execute("SELECT 1 FROM meetings WHERE host_id=? AND title=?", (demo_id, title)).fetchone()
        if not exists:
            c.execute(
                "INSERT INTO meetings(code,title,description,host_id,scheduled_at,duration_min,status) VALUES(?,?,?,?,?,?,?)",
                (new_code(c), title, description, demo_id, scheduled_at.isoformat(timespec="minutes"), duration, status),
            )


def init_db():
    with get_db() as c:
        c.executescript(SCHEMA)
        ensure_migrations(c)
        if not c.execute("SELECT 1 FROM users").fetchone():
            c.execute("BEGIN IMMEDIATE")
            c.execute(
                "INSERT INTO users(name,email,password_hash) VALUES('Alex Morgan','alex@example.com',?)",
                (hash_password("ZoomDemo123!"),),
            )
            now = datetime.now()
            seed = [
                ("Weekly Team Sync", "Sprint progress and blockers", now + timedelta(hours=3), 45, "scheduled"),
                ("Design Review", "Review new dashboard mockups", now + timedelta(days=1, hours=1), 60, "scheduled"),
                ("Client Onboarding Call", "Kickoff with Acme Corp", now + timedelta(days=2), 30, "scheduled"),
                ("Product Roadmap Planning", "Q1 roadmap", now - timedelta(days=1), 60, "ended"),
                ("1:1 with Manager", "", now - timedelta(days=3), 30, "ended"),
                ("Engineering Standup", "", now - timedelta(days=5), 15, "ended"),
            ]
            for t, d, when, dur, st in seed:
                c.execute(
                    "INSERT INTO meetings(code,title,description,host_id,scheduled_at,duration_min,status) VALUES(?,?,?,1,?,?,?)",
                    (new_code(c), t, d, when.isoformat(timespec="minutes"), dur, st),
                )
            c.execute("COMMIT")
        seed_demo_account(c)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Zoom Workplace API", lifespan=lifespan)

cors_env = os.environ.get("CORS_ORIGINS", "")
allow_origins = (
    [o.strip() for o in cors_env.split(",") if o.strip()]
    if cors_env
    else ["http://localhost:3000", "http://127.0.0.1:3000"]
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


class RegisterRequest(BaseModel):
    full_name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class Instant(BaseModel):
    title: str = ""


class Schedule(BaseModel):
    title: str
    description: str = ""
    scheduled_at: str
    duration_min: int = Field(default=30, ge=5, le=480)


class Join(BaseModel):
    display_name: str
    is_muted: bool = False
    is_cam_off: bool = False


class ParticipantState(BaseModel):
    is_muted: Optional[bool] = None
    is_cam_off: Optional[bool] = None


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def row(r):
    return dict(r)


def normalize_code(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) != 10:
        raise HTTPException(422, "Invalid meeting ID format. Enter a 10-digit meeting ID.")
    return digits


def fetch_meeting_by_code(c, code: str):
    clean = normalize_code(code)
    r = c.execute(
        "SELECT m.*, u.name host_name FROM meetings m JOIN users u ON u.id=m.host_id WHERE code=?",
        (clean,),
    ).fetchone()
    if not r:
        raise HTTPException(404, "Invalid meeting ID. Check it and try again.")
    return row(r)


def finalize_stale_empty_meetings(c, host_id: int):
    """Mark past or abandoned instant meetings with zero active participants as ended."""
    cutoff = (datetime.now() - timedelta(minutes=15)).isoformat(timespec="minutes")
    c.execute(
        """
        UPDATE meetings
        SET status='ended'
        WHERE host_id=?
          AND status!='ended'
          AND NOT EXISTS (
              SELECT 1 FROM participants p WHERE p.meeting_id=meetings.id AND p.left_at IS NULL
          )
          AND (
              (is_instant=1 AND scheduled_at<?)
              OR (is_instant=0 AND scheduled_at<?)
          )
        """,
        (host_id, cutoff, cutoff),
    )


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/auth/register")
def register(b: RegisterRequest):
    name = (b.full_name or "").strip()
    email = (b.email or "").strip().lower()
    password = b.password or ""

    if len(name) < 2 or len(name) > 80:
        raise HTTPException(422, "Full name must be between 2 and 80 characters.")
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Please enter a valid email address.")
    if len(password) < 6 or len(password) > 128:
        raise HTTPException(422, "Password must be at least 6 characters.")

    pw_hash = hash_password(password)
    with get_db(write=True) as c:
        existing = c.execute("SELECT 1 FROM users WHERE lower(email)=?", (email,)).fetchone()
        if existing:
            raise HTTPException(409, "An account with this email already exists.")
        cur = c.execute(
            "INSERT INTO users(name, email, password_hash) VALUES(?, ?, ?)",
            (name, email, pw_hash),
        )
        user = {"id": cur.lastrowid, "name": name, "email": email}

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/api/auth/login")
def login(b: LoginRequest):
    email = (b.email or "").strip().lower()
    password = b.password or ""
    if not email or not password:
        raise HTTPException(422, "Email and password are required.")

    with get_db() as c:
        u = c.execute(
            "SELECT id, name, email, password_hash FROM users WHERE lower(email)=?",
            (email,),
        ).fetchone()
        if not u or not verify_password(password, u["password_hash"] or ""):
            raise HTTPException(401, "Invalid email or password.")
        user = {"id": u["id"], "name": u["name"], "email": u["email"]}

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/api/auth/me")
def me(user: dict = Depends(require_user)):
    return user


@app.post("/api/meetings/instant")
def instant(b: Instant, user: dict = Depends(require_user)):
    first = user["name"].split(" ")[0] if user["name"] else "My"
    title = (b.title or "").strip() or f"{first}'s Meeting"
    if len(title) > 120:
        raise HTTPException(422, "Title must be 120 characters or fewer.")
    with get_db(write=True) as c:
        code = new_code(c)
        c.execute(
            "INSERT INTO meetings(code,title,host_id,is_instant,scheduled_at,status) VALUES(?,?,?,1,?,'live')",
            (code, title, user["id"], datetime.now().isoformat(timespec="minutes")),
        )
        return row(c.execute("SELECT * FROM meetings WHERE code=?", (code,)).fetchone())


@app.post("/api/meetings/schedule")
def schedule(b: Schedule, user: dict = Depends(require_user)):
    title = (b.title or "").strip()
    if not title:
        raise HTTPException(422, "Title is required.")
    if len(title) > 120:
        raise HTTPException(422, "Title must be 120 characters or fewer.")
    desc = (b.description or "").strip()
    if len(desc) > 500:
        raise HTTPException(422, "Description must be 500 characters or fewer.")
    try:
        parsed_dt = datetime.fromisoformat(b.scheduled_at.strip())
    except ValueError:
        raise HTTPException(422, "Invalid scheduled date/time format.")

    with get_db(write=True) as c:
        code = new_code(c)
        c.execute(
            "INSERT INTO meetings(code,title,description,host_id,scheduled_at,duration_min) VALUES(?,?,?,?,?,?)",
            (code, title, desc, user["id"], parsed_dt.isoformat(timespec="minutes"), b.duration_min),
        )
        return row(c.execute("SELECT * FROM meetings WHERE code=?", (code,)).fetchone())


@app.get("/api/meetings/upcoming")
def upcoming(user: dict = Depends(require_user)):
    cut = (datetime.now() - timedelta(minutes=15)).isoformat(timespec="minutes")
    with get_db(write=True) as c:
        finalize_stale_empty_meetings(c, user["id"])
        rows = c.execute(
            "SELECT * FROM meetings WHERE host_id=? AND status!='ended' AND is_instant=0 AND scheduled_at>=? ORDER BY scheduled_at ASC",
            (user["id"], cut),
        ).fetchall()
        return [row(r) for r in rows]


@app.get("/api/meetings/recent")
def recent(user: dict = Depends(require_user)):
    cut = (datetime.now() - timedelta(minutes=15)).isoformat(timespec="minutes")
    with get_db(write=True) as c:
        finalize_stale_empty_meetings(c, user["id"])
        rows = c.execute(
            """
            SELECT * FROM meetings
            WHERE host_id=?
              AND (
                status='ended'
                OR is_instant=1
                OR (status!='ended' AND scheduled_at<?)
              )
            ORDER BY scheduled_at DESC, id DESC
            LIMIT 20
            """,
            (user["id"], cut),
        ).fetchall()
        return [row(r) for r in rows]


@app.get("/api/meetings/{code}")
def get_meeting(code: str):
    with get_db() as c:
        return fetch_meeting_by_code(c, code)


@app.get("/api/meetings/{code}/state")
def get_meeting_state(code: str):
    with get_db() as c:
        m = fetch_meeting_by_code(c, code)
        parts = c.execute(
            "SELECT * FROM participants WHERE meeting_id=? AND left_at IS NULL ORDER BY id ASC",
            (m["id"],),
        ).fetchall()
        return {"meeting": m, "participants": [row(r) for r in parts]}


@app.post("/api/meetings/{code}/join")
def join(code: str, b: Join, user: Optional[dict] = Depends(get_optional_user)):
    name = (b.display_name or "").strip()
    if not name:
        raise HTTPException(422, "Name is required.")
    if len(name) > 80:
        raise HTTPException(422, "Name must be 80 characters or fewer.")

    with get_db(write=True) as c:
        m = fetch_meeting_by_code(c, code)
        if m["status"] == "ended":
            raise HTTPException(410, "This meeting has ended.")

        active_host = c.execute(
            "SELECT 1 FROM participants WHERE meeting_id=? AND is_host=1 AND left_at IS NULL",
            (m["id"],),
        ).fetchone()
        is_host = 1 if (user and user["id"] == m["host_id"] and not active_host) else 0

        cur = c.execute(
            """
            INSERT INTO participants(meeting_id, display_name, is_host, is_muted, is_cam_off, last_seen_at)
            VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            """,
            (m["id"], name, is_host, int(b.is_muted), int(b.is_cam_off)),
        )
        c.execute("UPDATE meetings SET status='live' WHERE id=?", (m["id"],))
        return {"participant_id": cur.lastrowid, "is_host": bool(is_host)}


@app.get("/api/meetings/{code}/participants")
def participants(code: str):
    with get_db() as c:
        m = fetch_meeting_by_code(c, code)
        rows = c.execute(
            "SELECT * FROM participants WHERE meeting_id=? AND left_at IS NULL ORDER BY id ASC",
            (m["id"],),
        ).fetchall()
        return [row(r) for r in rows]


@app.patch("/api/participants/{pid}")
def update_participant(pid: int, b: ParticipantState):
    if pid <= 0:
        raise HTTPException(422, "Invalid participant ID.")
    with get_db(write=True) as c:
        p = c.execute("SELECT * FROM participants WHERE id=?", (pid,)).fetchone()
        if not p:
            raise HTTPException(404, "Participant not found.")
        if p["left_at"] is not None:
            raise HTTPException(410, "Participant has already left.")
        muted = int(b.is_muted) if b.is_muted is not None else p["is_muted"]
        cam_off = int(b.is_cam_off) if b.is_cam_off is not None else p["is_cam_off"]
        c.execute(
            "UPDATE participants SET is_muted=?, is_cam_off=?, last_seen_at=CURRENT_TIMESTAMP WHERE id=?",
            (muted, cam_off, pid),
        )
        return {"ok": True, "is_muted": bool(muted), "is_cam_off": bool(cam_off)}


@app.post("/api/participants/{pid}/leave")
def leave(pid: int):
    if pid <= 0:
        raise HTTPException(422, "Invalid participant ID.")
    with get_db(write=True) as c:
        p = c.execute("SELECT * FROM participants WHERE id=?", (pid,)).fetchone()
        if not p:
            return {"ok": True, "remaining": 0, "meeting_status": None}

        if p["left_at"] is None:
            c.execute("UPDATE participants SET left_at=CURRENT_TIMESTAMP WHERE id=?", (pid,))

        remaining = c.execute(
            "SELECT COUNT(*) FROM participants WHERE meeting_id=? AND left_at IS NULL",
            (p["meeting_id"],),
        ).fetchone()[0]

        m = c.execute("SELECT * FROM meetings WHERE id=?", (p["meeting_id"],)).fetchone()
        new_status = m["status"] if m else None
        if m and m["status"] != "ended" and remaining == 0:
            if m["is_instant"]:
                new_status = "ended"
            else:
                try:
                    sched_dt = datetime.fromisoformat(m["scheduled_at"])
                    cutoff = datetime.now() - timedelta(minutes=15)
                    new_status = "ended" if sched_dt < cutoff else "scheduled"
                except (TypeError, ValueError):
                    new_status = "scheduled"
            c.execute("UPDATE meetings SET status=? WHERE id=?", (new_status, m["id"]))

        return {"ok": True, "remaining": remaining, "meeting_status": new_status}


@app.post("/api/meetings/{code}/end")
def end_meeting(code: str, user: dict = Depends(require_user)):
    with get_db(write=True) as c:
        m = fetch_meeting_by_code(c, code)
        if m["host_id"] != user["id"]:
            raise HTTPException(403, "Only the meeting host can end the meeting for all.")
        if m["status"] == "ended":
            return {"ok": True, "status": "ended"}

        c.execute(
            "UPDATE participants SET left_at=CURRENT_TIMESTAMP WHERE meeting_id=? AND left_at IS NULL",
            (m["id"],),
        )
        c.execute("UPDATE meetings SET status='ended' WHERE id=?", (m["id"],))
        return {"ok": True, "status": "ended"}
