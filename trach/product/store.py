"""SQLite storage for one college. One connection, one lock; every write is a transaction."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS staff (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, salt BLOB NOT NULL, hash BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS logins (token_hash TEXT PRIMARY KEY, staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    expires REAL NOT NULL);
CREATE TABLE IF NOT EXISTS hostels (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, draft TEXT,
    draft_inputs TEXT, published_at TEXT);
CREATE TABLE IF NOT EXISTS rooms (id INTEGER PRIMARY KEY, hostel_id INTEGER NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
    number TEXT NOT NULL, capacity INTEGER NOT NULL CHECK (capacity IN (2, 3)), UNIQUE (hostel_id, number));
CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT, roll TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
    hostel_id INTEGER NOT NULL REFERENCES hostels(id), token TEXT NOT NULL UNIQUE,
    stage TEXT NOT NULL DEFAULT 'invited' CHECK (stage IN ('invited','started','submitted','opted_out')),
    guardian TEXT NOT NULL DEFAULT 'not_needed' CHECK (guardian IN ('not_needed','pending','confirmed')),
    consent TEXT, seed INTEGER NOT NULL, progress TEXT, record TEXT, submitted_at TEXT,
    pin_salt BLOB, pin BLOB,                                -- the student's own PIN: a link alone doesn't open answers
    pin_fails INTEGER NOT NULL DEFAULT 0, pin_wait REAL NOT NULL DEFAULT 0,     -- wrong tries, and when the next is allowed
    sealed INTEGER NOT NULL DEFAULT 0);                     -- 1: the office replaced the link, so the report stays shut
CREATE TABLE IF NOT EXISTS devices (token_hash TEXT PRIMARY KEY, student_id INTEGER NOT NULL
    REFERENCES students(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS students_hostel ON students(hostel_id, stage);
CREATE TABLE IF NOT EXISTS published (
    hostel_id INTEGER NOT NULL, room TEXT NOT NULL, version INTEGER NOT NULL, members TEXT NOT NULL,
    page TEXT NOT NULL, proposal TEXT, PRIMARY KEY (hostel_id, room));
CREATE TABLE IF NOT EXISTS agreed (student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
    version INTEGER NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS checkins (student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
    data TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS help (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    text TEXT NOT NULL, urgent INTEGER NOT NULL, at TEXT NOT NULL, done_at TEXT);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, hostel_id INTEGER,
    action TEXT NOT NULL, detail TEXT NOT NULL);
"""
LOGIN_HOURS = 12
_SCRYPT = threading.Semaphore(4)       # 16 MB and a CPU core each: a flood of logins must not take the machine


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def scrypt(password: str, salt: bytes) -> bytes:
    with _SCRYPT:
        return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)


class Store:
    def __init__(self, path: str = ":memory:"):
        self.lock = threading.RLock()
        if path != ":memory:":
            os.close(os.open(path, os.O_CREAT | os.O_RDWR, 0o600))      # answers: nobody else on the machine
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.execute("PRAGMA journal_mode = WAL")
        self.db.execute("PRAGMA secure_delete = ON")       # erased answers are overwritten, not just unlinked
        self.db.executescript(SCHEMA)
        have = {r["name"] for r in self.db.execute("PRAGMA table_info(students)")}
        for col, kind in (("pin_fails", "INTEGER"), ("pin_wait", "REAL")):          # databases made before these existed
            if col not in have:
                self.db.execute(f"ALTER TABLE students ADD COLUMN {col} {kind} NOT NULL DEFAULT 0")
        self._depth = 0

    @contextmanager
    def tx(self):
        """All or nothing. Nested use joins the outer transaction."""
        with self.lock:
            if self._depth:
                self._depth += 1
                try:
                    yield self
                finally:
                    self._depth -= 1
                return
            self.db.execute("BEGIN IMMEDIATE")
            self._depth = 1
            try:
                yield self
                self.db.execute("COMMIT")
            except BaseException:
                if self.db.in_transaction:      # a failed COMMIT (full disk) must not leave it open
                    self.db.execute("ROLLBACK")
                raise
            finally:
                self._depth = 0

    def all(self, sql: str, *args) -> list[sqlite3.Row]:
        with self.lock:
            return self.db.execute(sql, args).fetchall()

    def one(self, sql: str, *args) -> sqlite3.Row | None:
        with self.lock:
            return self.db.execute(sql, args).fetchone()

    def run(self, sql: str, *args) -> sqlite3.Cursor:
        with self.lock:
            return self.db.execute(sql, args)

    # ------------------------------------------------------------ settings and log

    def get(self, key: str, default=None):
        r = self.one("SELECT value FROM meta WHERE key = ?", key)
        return json.loads(r["value"]) if r else default

    def put(self, key: str, value) -> None:
        self.run("INSERT INTO meta VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                 key, json.dumps(value))

    def event(self, actor: str, action: str, detail: dict | None = None, hostel_id: int | None = None) -> None:
        self.run("INSERT INTO events (at, actor, hostel_id, action, detail) VALUES (?,?,?,?,?)",
                 now(), actor, hostel_id, action, json.dumps(detail or {}))

    # ------------------------------------------------------------ staff

    def set_password(self, username: str, password: str) -> None:
        salt = secrets.token_bytes(16)
        with self.tx():
            self.run("INSERT INTO staff (username, salt, hash) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE "
                     "SET salt = excluded.salt, hash = excluded.hash", username, salt, scrypt(password, salt))
            self.run("DELETE FROM logins WHERE staff_id = (SELECT id FROM staff WHERE username = ?)", username)

    def check_password(self, username: str, password: str) -> int | None:
        r = self.one("SELECT * FROM staff WHERE username = ?", username)
        salt, want = (r["salt"], r["hash"]) if r else (b"\0" * 16, b"\0" * 32)
        ok = hmac.compare_digest(scrypt(password, salt), want)     # same work for unknown users
        return r["id"] if r and ok else None

    def open_login(self, staff_id: int) -> str:
        token = secrets.token_urlsafe(32)
        with self.tx():
            self.run("DELETE FROM logins WHERE expires < ?", time.time())
            self.run("INSERT INTO logins VALUES (?,?,?)", hashlib.sha256(token.encode()).hexdigest(), staff_id,
                     time.time() + LOGIN_HOURS * 3600)
        return token

    def login_user(self, token: str) -> str | None:
        r = self.one("SELECT s.username FROM logins l JOIN staff s ON s.id = l.staff_id WHERE l.token_hash = ? "
                     "AND l.expires > ?", hashlib.sha256(token.encode()).hexdigest(), time.time())
        return r["username"] if r else None

    def close_login(self, token: str) -> None:
        self.run("DELETE FROM logins WHERE token_hash = ?", hashlib.sha256(token.encode()).hexdigest())
