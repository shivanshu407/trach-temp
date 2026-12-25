"""The college's intake: list -> survey -> draft rooms -> approval -> publication -> check-in.

Owns the workflow and storage. Placement, edits, locks and approval checks are the warden
engine's (``trach.api.Hostel``); survey answers are replayed through ``instrument.Session`` so
the server never trusts numbers computed in a browser.
"""
from __future__ import annotations

import csv
import hashlib
import hmac
import io
import json
import re
import secrets
import sys
import threading
import time
import traceback
from datetime import date, timedelta

import numpy as np

from ..api import REASON_CODES, ApiError, Hostel
from ..chemistry import PRODUCT_WEIGHT
from ..instrument.adaptive import Responses, Session
from ..instrument.items import CONTENT, INSTRUMENT_VERSION
from ..model import INTENSITY, N_LEVELS, T, TOPIC_INDEX, TOPICS, UNKNOWN, Cohort, Room
from ..ops import swap_exchange
from ..persona import DECK_VERSION, build_report, score_deck
from ..persona.content import CARDS, QUESTS
from ..persona.score import DeckResult
from ..scoring import Scorer, ScoringConfig
from . import pages
from .store import Store, now, scrypt

RULESET = ScoringConfig(robust_samples=8, chemistry=PRODUCT_WEIGHT, version="product-v1")
MAX_ROWS, MAX_ANSWERS = 6000, 200
ROLL = re.compile(r"^[A-Za-z0-9][A-Za-z0-9/_.-]{1,29}$")
STAGES = ("setup", "open", "closed")
FEELING = ("great", "fine", "bumpy", "bad")
WANTS = ("nothing", "rules", "talk", "move")
CONSENT_VERSION = "1"
VERSIONS = [INSTRUMENT_VERSION, DECK_VERSION]          # kept with every answer, because questions change
PIN_TRIES, PIN_WAIT, PIN_WAIT_MAX = 5, 900, 86400      # free tries, then a wait that doubles up to a day
ALIAS = {"roll": ("roll", "roll no", "roll number", "roll_no", "rollno", "id", "student id", "registration number", "reg no"),
         "name": ("name", "student name", "full name", "student"),
         "hostel": ("hostel", "block", "hostel name", "building"),
         "room": ("room", "room number", "room no", "number", "room_id"),
         "beds": ("beds", "capacity", "size", "sharing")}


def _text(v, field: str, limit: int) -> str:
    v = " ".join(str(v or "").split())
    if not v or len(v) > limit:
        raise ApiError(400, f"{field} must be 1 to {limit} characters")
    return v


def read_table(text: str, need: tuple[str, ...]) -> list[dict]:
    """CSV (or a paste from a spreadsheet) with a header row -> dicts with our column names."""
    if not isinstance(text, str) or not text.strip():
        raise ApiError(400, "The file is empty")
    text = text.lstrip("\ufeff\r\n")
    head = text.splitlines()[0]
    try:
        rows = list(csv.reader(io.StringIO(text), delimiter=max(",;\t", key=head.count)))
    except csv.Error:
        raise ApiError(400, "That file couldn't be read. Save it as CSV and try again.") from None
    names = [c.strip().lower() for c in rows[0]]
    at = {k: next((i for i, n in enumerate(names) if n in al), None) for k, al in ALIAS.items()}
    missing = [k for k in need if at[k] is None]
    if missing:
        raise ApiError(400, f"Couldn't find a column for: {', '.join(missing)}. The first row should name the columns.")
    out = [{k: (" ".join(r[i].split()) if i is not None and i < len(r) else "") for k, i in at.items()} | {"line": n}
           for n, r in enumerate(rows[1:], 2) if any(c.strip() for c in r)]
    if len(out) > MAX_ROWS:
        raise ApiError(400, f"At most {MAX_ROWS} rows at once")
    return out


def csv_text(rows) -> str:
    """CSV that a spreadsheet can't mistake for formulas."""
    buf = io.StringIO()
    w = csv.writer(buf)
    for r in rows:
        w.writerow([("'" + c) if isinstance(c, str) and c[:1] in "=+-@\t\r" else c for c in r])
    return buf.getvalue()


def replay(seed: int, answers) -> Session:
    """Run a browser's answer log through the reference engine; refuses anything it would refuse."""
    if not isinstance(answers, list) or len(answers) > MAX_ANSWERS:
        raise ApiError(400, "That answer list isn't valid")
    s = Session(seed=seed)
    try:
        for iid, v in answers:
            s.next_item()
            kind = s.asked[iid].kind
            s.answer(iid, tuple(v) if isinstance(v, list) and kind in ("tolerance", "bws", "firm_resolve") else v)
    except (LookupError, ValueError, TypeError, ArithmeticError, AttributeError, RuntimeError):
        raise ApiError(400, "Those answers don't fit the survey. Please reload the page and check them.") from None
    return s


def responses_dict(r: Responses, deck: DeckResult) -> dict:
    """What matching reads. How sociable someone is and how they raise a problem come from the
    deck, which asks both sideways, so the survey doesn't ask them outright as well."""
    keep = ("behaviour", "flex", "pref", "acc", "weight")
    return {**{k: [int(x) for x in getattr(r, k)] for k in keep}, "sociability": deck.sociability(),
            "interests": int(r.interests), "conflict_style": deck.conflict_style(), "flags": list(r.flags)}


NO_ANSWERS = {"behaviour": [UNKNOWN] * T, "flex": [UNKNOWN] * T,
              "pref": [int(N_LEVELS[t] - 1) if INTENSITY[t] else 0 for t in range(T)],
              "acc": [int(x) - 1 for x in N_LEVELS], "weight": [1] * T,
              "sociability": 2, "interests": 0, "conflict_style": 1, "traits": [0.0, 0.0, 0.0]}


def cohort_of(rows: list[tuple[str, dict]]) -> Cohort:
    col = lambda k, dt: np.array([r[k] for _, r in rows], dt)  # noqa: E731
    c = Cohort(np.array([i for i, _ in rows]), *(col(k, np.int8) for k in ("behaviour", "flex", "pref", "acc", "weight")),
               col("sociability", np.int8), col("interests", np.uint16), col("conflict_style", np.int8), {},
               col("traits", np.float32))
    c.validate()
    return c


class Service:
    def __init__(self, store: Store):
        self.s = store
        self._hostels: dict[int, tuple[str, str, Hostel]] = {}  # hostel id -> (inputs hash, stored draft, engine state)
        self._jobs: dict[int, dict] = {}
        self._solving = threading.Lock()        # one match at a time: five hostels at once would only be slower
        self._erasures = 0
        self.try_link = ""                      # the demo's survey for visitors of the front page
        self._jobs_lock = threading.Lock()

    # ------------------------------------------------------------ college settings

    def settings(self) -> dict:
        today = date.today()
        return {"college": "Your college", "stage": "setup", "contact": "the hostel office", "food_rule": "",
                "closes": (today + timedelta(days=7)).isoformat(), "rooms_out": (today + timedelta(days=14)).isoformat(),
                "move_in": (today + timedelta(days=21)).isoformat()} | self.s.get("settings", {})

    def save_settings(self, actor: str, body: dict) -> dict:
        cur = self.settings()
        for k in ("college", "contact"):
            if k in body:
                cur[k] = _text(body[k], k.capitalize(), 80)
        if "food_rule" in body:         # what the college allows in every room; the survey asks what each student eats there
            cur["food_rule"] = _text(body["food_rule"], "The food rule", 200) if str(body["food_rule"] or "").strip() else ""
        for k in ("closes", "rooms_out", "move_in"):
            if k in body:
                try:
                    cur[k] = date.fromisoformat(str(body[k])).isoformat()
                except ValueError:
                    raise ApiError(400, "Dates look like 2027-07-15") from None
        if "stage" in body:
            if body["stage"] not in STAGES:
                raise ApiError(400, "Unknown survey stage")
            cur["stage"] = body["stage"]
        with self.s.tx():
            self.s.put("settings", cur)
            self.s.event(actor, "settings", cur)
        return cur

    # ------------------------------------------------------------ hostels, students, rooms

    def _hostel_id(self, name: str) -> int:
        r = self.s.one("SELECT id FROM hostels WHERE name = ?", name)
        return r["id"] if r else self.s.run("INSERT INTO hostels (name) VALUES (?)", _text(name, "Hostel", 60)).lastrowid

    def _hostel(self, hid) -> dict:
        r = self.s.one("SELECT * FROM hostels WHERE id = ?", hid)
        if not r:
            raise ApiError(404, "No such hostel")
        return dict(r)

    def _unpublished(self, hid: int) -> None:
        if self._hostel(hid)["published_at"]:
            raise ApiError(409, "Rooms in this hostel are already published, so its lists are frozen")

    def import_students(self, actor: str, text: str, hostel: str = "") -> dict:
        rows, seen, bad = read_table(text, ("roll", "name")), set(), []
        for r in rows:
            r["hostel"] = r["hostel"] or hostel.strip()
            key = r["roll"].lower()
            if not ROLL.match(r["roll"]):
                bad.append(f"Row {r['line']}: '{r['roll'][:30]}' isn't a valid roll number")
            elif key in seen:
                bad.append(f"Row {r['line']}: roll number {r['roll']} appears twice")
            elif not r["name"] or len(r["name"]) > 80:
                bad.append(f"Row {r['line']}: the name is missing or too long")
            elif not r["hostel"]:
                bad.append(f"Row {r['line']}: no hostel. Add a hostel column or type one name for everyone")
            seen.add(key)
        if bad:
            raise ApiError(400, "Nothing was imported. Fix these rows and try again.", problems=bad[:20], more=max(0, len(bad) - 20))
        added = updated = 0
        with self.s.tx():
            for r in rows:
                hid = self._hostel_id(r["hostel"])
                old = self.s.one("SELECT id, hostel_id FROM students WHERE roll = ?", r["roll"])
                if old:
                    if old["hostel_id"] != hid:
                        self._unpublished(old["hostel_id"])
                        self._unpublished(hid)
                    self.s.run("UPDATE students SET name = ?, hostel_id = ? WHERE id = ?", r["name"], hid, old["id"])
                    updated += 1
                else:
                    self._unpublished(hid)
                    self.s.run("INSERT INTO students (roll, name, hostel_id, token, seed) VALUES (?,?,?,?,?)",
                               r["roll"], r["name"], hid, secrets.token_urlsafe(16), secrets.randbelow(2**31))
                    added += 1
            self.s.event(actor, "import_students", {"added": added, "updated": updated})
        return {"added": added, "updated": updated}

    def import_rooms(self, actor: str, hid: int, text: str) -> dict:
        rows, seen = read_table(text, ("room",)), {}
        for r in rows:
            beds = r["beds"] or "2"
            if beds not in ("2", "3"):
                raise ApiError(400, f"Row {r['line']}: beds must be 2 or 3")
            if r["room"].lower() in seen or not 0 < len(r["room"]) <= 20:
                raise ApiError(400, f"Row {r['line']}: room '{r['room'][:20]}' is repeated or not valid")
            seen[r["room"].lower()] = (r["room"], int(beds))
        return self._set_rooms(actor, hid, list(seen.values()))

    def make_rooms(self, actor: str, hid: int, prefix: str, first: int, count: int, beds: int = 2) -> dict:
        prefix = str(prefix or "").strip()
        if not (all(isinstance(x, int) for x in (first, count, beds)) and beds in (2, 3) and 1 <= count <= 3000
                and 0 <= first <= 99999 and len(prefix) <= 10):
            raise ApiError(400, "Give a first number, how many rooms (up to 3,000), and 2 or 3 beds")
        width = len(str(first + count - 1))
        return self._set_rooms(actor, hid, [(f"{prefix}{first + i:0{width}d}", beds) for i in range(count)])

    def _set_rooms(self, actor: str, hid: int, rooms: list[tuple[str, int]]) -> dict:
        with self.s.tx():
            self._unpublished(hid)
            self.s.run("DELETE FROM rooms WHERE hostel_id = ?", hid)
            for number, beds in rooms:
                self.s.run("INSERT INTO rooms (hostel_id, number, capacity) VALUES (?,?,?)", hid, number, beds)
            self.s.event(actor, "set_rooms", {"rooms": len(rooms), "beds": sum(b for _, b in rooms)}, hid)
        return {"rooms": len(rooms), "beds": sum(b for _, b in rooms)}

    def room_list(self, hid: int) -> dict:
        """The rooms this hostel has, as the office typed them. Says nothing about who lives where."""
        self._hostel(hid)
        return {"rooms": [{"room": r["number"], "beds": r["capacity"]} for r in
                          self.s.all("SELECT number, capacity FROM rooms WHERE hostel_id = ? ORDER BY number", hid)]}

    def _student(self, sid) -> dict:
        r = self.s.one("SELECT * FROM students WHERE id = ?", sid)
        if not r:
            raise ApiError(404, "No such student")
        return dict(r)

    def students(self, hid=None, stage: str = "", q: str = "", limit: int = 100, offset: int = 0) -> dict:
        where, args = ["1=1"], []
        if hid:
            where.append("s.hostel_id = ?"); args.append(hid)  # noqa: E702
        if stage == "guardian":
            where.append("s.guardian = 'pending' AND s.stage = 'submitted'")
        elif stage:
            where.append("s.stage = ?"); args.append(stage)  # noqa: E702
        if q:
            q = q[:80]
            like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            where.append("(s.name LIKE ? ESCAPE '\\' OR s.roll LIKE ? ESCAPE '\\')"); args += [like, like]  # noqa: E702
        w = " AND ".join(where)
        total = self.s.one(f"SELECT COUNT(*) n FROM students s WHERE {w}", *args)["n"]
        rows = self.s.all(f"SELECT s.id, s.roll, s.name, s.stage, s.guardian, s.token, h.name hostel FROM students s "
                          f"JOIN hostels h ON h.id = s.hostel_id WHERE {w} ORDER BY s.roll LIMIT ? OFFSET ?", *args,
                          max(1, min(int(limit), 500)), max(0, int(offset)))
        return {"total": total, "students": [dict(r) for r in rows]}

    def links_csv(self, base: str, only_waiting: bool = False) -> str:
        cond = "WHERE s.stage IN ('invited','started')" if only_waiting else ""
        rows = self.s.all(f"SELECT s.roll, s.name, h.name hostel, s.token, s.stage FROM students s JOIN hostels h "
                          f"ON h.id = s.hostel_id {cond} ORDER BY s.roll")
        return csv_text([("roll", "name", "hostel", "link", "status")]
                        + [(r["roll"], r["name"], r["hostel"], f"{base}/s/{r['token']}", r["stage"]) for r in rows])

    def student_action(self, actor: str, sid: int, action: str) -> dict:
        with self.s.tx():
            st = self._student(sid)
            if action == "guardian_ok":
                if st["guardian"] != "pending":
                    raise ApiError(409, "No guardian permission is waiting for this student")
                self.s.run("UPDATE students SET guardian = 'confirmed' WHERE id = ?", sid)
            elif action == "reopen":
                self._unpublished(st["hostel_id"])
                if st["stage"] not in ("submitted", "opted_out"):
                    raise ApiError(409, "This survey is already open")
                # Back to the start unless the student's own PIN still guards what they answered.
                own = st["pin"] is not None and st["consent"] and st["stage"] == "submitted"
                self.s.run("UPDATE students SET stage = ?, record = NULL, submitted_at = NULL, sealed = 0, consent = ?, "
                           "progress = ? WHERE id = ?", "started" if own else "invited", st["consent"] if own else None,
                           st["progress"] if own else None, sid)
            elif action == "new_link":
                # The PIN goes with the old link, so whoever holds the new one must not find answers
                # behind it: an open survey starts again, a sent one stays in use but shut.
                self.s.run("UPDATE students SET token = ?, pin = NULL, pin_salt = NULL, pin_fails = 0, pin_wait = 0, progress = NULL, "
                           "sealed = (stage = 'submitted'), consent = CASE stage WHEN 'started' THEN NULL ELSE consent END, "
                           "stage = CASE stage WHEN 'started' THEN 'invited' ELSE stage END WHERE id = ?",
                           secrets.token_urlsafe(16), sid)
                self.s.run("DELETE FROM devices WHERE student_id = ?", sid)
            elif action == "erase":
                self.s.run("UPDATE students SET stage = 'opted_out', consent = NULL, progress = NULL, record = NULL, "
                           "submitted_at = NULL, sealed = 0 WHERE id = ?", sid)
                self.s.run("DELETE FROM checkins WHERE student_id = ?", sid)
                r = self._published(self._by_token(st["token"]))
                if r:           # their promises and interests are answers too
                    page = json.loads(r["page"])
                    page["promises"][json.loads(r["members"]).index(sid)] = []
                    self.s.run("UPDATE published SET page = ? WHERE hostel_id = ? AND room = ?",
                               json.dumps(page | {"shared": []}), r["hostel_id"], r["room"])
            elif action == "remove":
                self._unpublished(st["hostel_id"])
                self.s.run("DELETE FROM students WHERE id = ?", sid)
            else:
                raise ApiError(400, "Unknown action")
            self.s.event(actor, action, {"roll": st["roll"]}, st["hostel_id"])
        if action in ("erase", "remove"):
            with self.s.lock:
                self._hostels.pop(st["hostel_id"], None)
                self.s.run("PRAGMA wal_checkpoint(TRUNCATE)")       # no copy left in the write-ahead log
        return {"ok": True}

    def overview(self) -> dict:
        out = []
        for h in self.s.all("SELECT * FROM hostels ORDER BY name"):
            stages = {r["stage"]: r["n"] for r in self.s.all(
                "SELECT stage, COUNT(*) n FROM students WHERE hostel_id = ? GROUP BY stage", h["id"])}
            guardian = self.s.one("SELECT COUNT(*) n FROM students WHERE hostel_id = ? AND guardian = 'pending' "
                                  "AND stage = 'submitted'", h["id"])["n"]
            rm = self.s.one("SELECT COUNT(*) n, COALESCE(SUM(capacity),0) beds FROM rooms WHERE hostel_id = ?", h["id"])
            snap = json.loads(h["draft"]) if h["draft"] else None
            out.append({"id": h["id"], "name": h["name"], "students": sum(stages.values()),
                        **{k: stages.get(k, 0) for k in ("invited", "started", "submitted", "opted_out")},
                        "guardian_pending": guardian, "rooms": rm["n"], "beds": rm["beds"],
                        "drafted": sum(len(e["members"]) for e in snap["entries"]) if snap else 0,
                        "approved": bool(snap and snap["approval"]), "published_at": h["published_at"]})
        return {"settings": self.settings(), "hostels": out,
                "open_help": self.s.one("SELECT COUNT(*) n FROM help WHERE done_at IS NULL")["n"]}

    # ------------------------------------------------------------ the student's survey

    def _by_token(self, token: str) -> dict:
        r = self.s.one("SELECT s.*, h.published_at FROM students s JOIN hostels h ON h.id = s.hostel_id "
                       "WHERE s.token = ?", token)
        if not r:
            raise ApiError(404, "This link doesn't work any more. Ask your hostel office for a new one.")
        return dict(r)

    # The office hands out the links, so a link alone must not open a student's answers. The
    # student picks a PIN at the start; their browser then holds a device key.

    def guard(self, token: str, device: str) -> None:
        st = self._by_token(token)
        if st["pin"] is not None and not self.s.one("SELECT 1 FROM devices WHERE student_id = ? AND token_hash = ?",
                                                    st["id"], hashlib.sha256(device.encode()).hexdigest()):
            raise ApiError(401, "Enter your PIN to open this", pin=True, name=pages.first_name(st["name"]))

    def _new_device(self, sid: int) -> str:
        key = secrets.token_urlsafe(24)
        self.s.run("INSERT INTO devices VALUES (?,?)", hashlib.sha256(key.encode()).hexdigest(), sid)
        self.s.run("DELETE FROM devices WHERE student_id = ? AND rowid NOT IN (SELECT rowid FROM devices WHERE "
                   "student_id = ? ORDER BY rowid DESC LIMIT 10)", sid, sid)
        return key

    def unlock(self, token: str, pin) -> str | None:
        """A device key for the right PIN, None for a wrong one. The office has every link and a PIN
        has only 10,000 values, so wrong tries are counted in the database and soon cost a day each.
        A try is counted before it is checked, so a burst of requests can't slip through."""
        with self.s.tx():
            st = self._by_token(token)
            if st["pin"] is None or not re.fullmatch(r"[0-9]{4}", str(pin)):
                return None
            left = st["pin_wait"] - time.time()
            if left > 0:
                wait = f"{int(left // 60) + 1} minutes" if left < 5400 else f"{round(left / 3600)} hours"
                raise ApiError(429, f"Too many tries. Wait {wait} and try again, or ask the hostel office for a new link.")
            n = st["pin_fails"] + 1
            wait = min(PIN_WAIT * 2 ** min(n - PIN_TRIES, 20), PIN_WAIT_MAX) if n >= PIN_TRIES else 0
            self.s.run("UPDATE students SET pin_fails = ?, pin_wait = ? WHERE id = ?", n, time.time() + wait, st["id"])
        if not hmac.compare_digest(scrypt(str(pin), st["pin_salt"]), st["pin"]):
            return None
        with self.s.tx():
            if self._by_token(token)["pin"] != st["pin"]:       # replaced while we were checking
                return None
            self.s.run("UPDATE students SET pin_fails = 0, pin_wait = 0 WHERE id = ?", st["id"])
            return self._new_device(st["id"])

    def begin(self, token: str, adult, pin) -> tuple[dict, str | None]:
        """Agree and choose a PIN in one step: (state, device key or None if a PIN was already set)."""
        st = self._by_token(token)
        self._survey_open(st)
        ready = None if st["pin"] is not None else self._hash_pin(pin)      # slow, so not inside the transaction
        with self.s.tx():
            now_ = self._by_token(token)
            if ready and now_["pin"] is not None:
                raise ApiError(401, "Enter your PIN to open this", pin=True, name=pages.first_name(st["name"]))
            state = self.consent(token, True, adult)
            if ready:
                self.s.run("UPDATE students SET pin_salt = ?, pin = ? WHERE id = ?", *ready, st["id"])
            return state, self._new_device(st["id"]) if ready else None

    @staticmethod
    def _hash_pin(pin) -> tuple[bytes, bytes]:
        if not re.fullmatch(r"[0-9]{4}", str(pin or "")):
            raise ApiError(400, "Choose a PIN of 4 digits")
        salt = secrets.token_bytes(16)
        return salt, scrypt(str(pin), salt)

    def set_pin(self, token: str, pin) -> str | None:
        """First-time PIN; returns the device key, or None when one is already set."""
        with self.s.tx():
            st = self._by_token(token)
            if st["pin"] is not None:
                return None
            self.s.run("UPDATE students SET pin_salt = ?, pin = ? WHERE id = ?", *self._hash_pin(pin), st["id"])
            return self._new_device(st["id"])

    def _survey_open(self, st: dict) -> None:
        if self.settings()["stage"] != "open":
            raise ApiError(409, "The survey isn't open right now. Ask your hostel office if you think it should be.")
        if st["published_at"]:
            raise ApiError(409, "Rooms in your hostel are already out, so its survey has closed.")
        if st["stage"] == "submitted":
            raise ApiError(409, "Your answers are already in. The hostel office can reopen them if something changed.")

    def student_state(self, token: str) -> dict:
        st = self._by_token(token)
        cfg = self.settings()
        out = {"name": pages.first_name(st["name"]), "college": cfg["college"], "contact": cfg["contact"],
               "food_rule": cfg["food_rule"], "office_note": pages.office_note(cfg["contact"]),
               "stage": st["stage"], "survey": "closed" if st["published_at"] else cfg["stage"], "seed": st["seed"], "guardian": st["guardian"],
               "consent": bool(st["consent"]), "dates": {k: cfg[k] for k in ("closes", "rooms_out", "move_in")},
               "instrument": INSTRUMENT_VERSION, "deck": DECK_VERSION}
        if st["stage"] == "started":
            p = json.loads(st["progress"]) if st["progress"] else {}
            # Answers to an older set of questions can't be carried on: the survey starts again.
            out["progress"] = p if p.pop("versions", None) == VERSIONS else None
        out["sealed"] = bool(st["sealed"])
        if st["stage"] == "submitted" and not st["sealed"]:
            report = self._report(json.loads(st["record"]))
            if report:
                out["report"] = report
        room = self._room_of(st)
        if room:
            out["room"] = room
        return out

    @staticmethod
    def _report(record: dict) -> dict | None:
        """The report as it was made on submitting, so an upgrade never changes it or loses it."""
        if "report" in record or record.get("versions") != VERSIONS:
            return record.get("report")
        d = record["deck"]
        return build_report(score_deck(d["cards"], d["quests"], d["ms"]), record["responses"]["behaviour"])

    def consent(self, token: str, agree, adult) -> dict:
        with self.s.tx():
            st = self._by_token(token)
            self._survey_open(st)
            if agree is False:
                self.s.run("UPDATE students SET stage = 'opted_out', consent = NULL, progress = NULL WHERE id = ?", st["id"])
                return self.student_state(token)
            if agree is not True or not isinstance(adult, bool):
                raise ApiError(400, "Please tick the box and say whether you're 18 or older.")
            self.s.run("UPDATE students SET stage = 'started', guardian = ?, consent = ? WHERE id = ?",
                       "not_needed" if adult else "confirmed" if st["guardian"] == "confirmed" else "pending",
                       json.dumps({"at": now(), "version": CONSENT_VERSION, "adult": adult}), st["id"])
            return self.student_state(token)

    def _started(self, token: str) -> dict:
        st = self._by_token(token)
        self._survey_open(st)
        if st["stage"] != "started" or not st["consent"]:
            raise ApiError(409, "Please read how your answers are used and agree first.")
        return st

    @staticmethod
    def _deck(body: dict) -> dict:
        cards, quests, ms = body.get("cards", {}), body.get("quests", []), body.get("ms", [])
        try:
            score_deck(cards, quests)
        except ValueError as e:
            raise ApiError(400, f"Those picks aren't valid: {e}") from None
        if not (isinstance(ms, list) and len(ms) <= len(CARDS) and all(type(x) in (int, float) and x == x for x in ms)):
            raise ApiError(400, "Those picks aren't valid")
        return {"cards": cards, "quests": quests, "ms": [round(min(max(x, 0), 600_000)) for x in ms]}

    def save_progress(self, token: str, body: dict) -> dict:
        with self.s.tx():
            st = self._started(token)
            answers = body.get("answers", [])
            replay(st["seed"], answers)
            self.s.run("UPDATE students SET progress = ? WHERE id = ?",
                       json.dumps({"answers": answers, **self._deck(body), "versions": VERSIONS}), st["id"])
        return {"saved": True}

    def submit(self, token: str, body: dict) -> dict:
        with self.s.tx():
            st = self._started(token)
            s = replay(st["seed"], body.get("answers"))
            if not s.complete:
                raise ApiError(400, "A few questions about the room are still open.")
            deck = self._deck(body)
            if any(deck["cards"].get(c.id) is None for c in CARDS) or len(deck["quests"]) != len(QUESTS):
                raise ApiError(400, "A few cards are still open.")
            scored = score_deck(**deck)
            record = {"responses": responses_dict(s.responses(), scored), "deck": deck,
                      "traits": scored.match_row().round(4).tolist(),
                      "versions": VERSIONS}
            record["report"] = self._report(record)
            self.s.run("UPDATE students SET stage = 'submitted', record = ?, progress = ?, submitted_at = ? WHERE id = ?",
                       json.dumps(record), json.dumps({"answers": body["answers"], **deck, "versions": VERSIONS}), now(), st["id"])
            return self.student_state(token)

    # ------------------------------------------------------------ matching

    def _inputs(self, hid: int) -> tuple[list[dict], list[tuple[str, dict]], list[Room]]:
        students = [dict(r) for r in self.s.all("SELECT id, roll, name, stage, guardian, record FROM students "
                                                "WHERE hostel_id = ? ORDER BY id", hid)]
        rows = []
        for st in students:
            usable = st["stage"] == "submitted" and st["guardian"] != "pending"
            rec = json.loads(st["record"]) if usable else None
            st["answered"] = usable
            rows.append((f"#{st['id']}", {**rec["responses"], "traits": rec["traits"]} if rec else NO_ANSWERS))
        rooms = [Room(r["number"], r["capacity"]) for r in
                 self.s.all("SELECT number, capacity FROM rooms WHERE hostel_id = ? ORDER BY number", hid)]
        return students, rows, rooms

    def _engine(self, hid: int) -> tuple[Hostel, dict[str, dict], bool]:
        """(engine state, students by engine id, are the inputs unchanged since the draft?) Reads and
        builds under the store lock, and rebuilds whenever the stored draft isn't the one in memory."""
        with self.s.lock:
            h = self._hostel(hid)
            digest, by_id, rows, rooms = self._read(hid)
            cached = self._hostels.get(hid)
            if not cached or cached[:2] != (digest, h["draft"]):
                self._hostels[hid] = cached = (digest, h["draft"], self._build(h, rows, rooms))
            return cached[2], by_id, h["draft_inputs"] == digest

    def _read(self, hid: int) -> tuple[str, dict[str, dict], list, list[Room]]:
        students, rows, rooms = self._inputs(hid)
        digest = hashlib.sha256(json.dumps([rows, [(r.room_id, r.capacity) for r in rooms]], sort_keys=True)
                                .encode()).hexdigest()
        return digest, {f"#{s['id']}": s for s in students}, rows, rooms

    @staticmethod
    def _build(h: dict, rows: list, rooms: list[Room]) -> Hostel:
        if not rows:
            raise ApiError(409, "Import this hostel's students first")
        eng = Hostel(cohort=cohort_of(rows), rooms=rooms, name=h["name"], cfg=RULESET, time_limit=60)
        if h["draft"]:
            eng.restore(json.loads(h["draft"]))
        return eng

    def _idle(self, hid: int) -> None:
        if self._jobs.get(hid, {}).get("running"):
            raise ApiError(409, "Matching is running for this hostel. Wait for it to finish.")

    def _keep(self, hid: int, eng: Hostel) -> None:
        # Without per-student burdens: they come from answers, and the product never shows them.
        text = json.dumps(eng.snapshot() | {"baseline": {}})
        self.s.run("UPDATE hostels SET draft = ? WHERE id = ?", text, hid)
        if hid in self._hostels:
            self._hostels[hid] = (self._hostels[hid][0], text, eng)

    def match(self, actor: str, hid: int, keep_locked: bool = False) -> dict:
        """Place everyone, now. ``keep_locked`` keeps locked rooms and changes as little else as
        possible. The solve runs on its own copy and outside any database transaction, so students
        can keep saving and a match that fails or is killed leaves the last draft as it was."""
        with self._solving:
            with self.s.lock:
                self._unpublished(hid)
                h, erasures = self._hostel(hid), self._erasures
                digest, by_id, rows, rooms = self._read(hid)
            if len(rows) < 2 or not rooms:
                raise ApiError(409, "Add this hostel's students (at least two) and rooms first")
            eng = self._build(h, rows, rooms)
            eng.approval = None
            out = eng.rerun() if keep_locked and eng.entries else eng.run("automatic")
            with self.s.tx():
                self._unpublished(hid)
                if self._erasures != erasures or self._hostel(hid)["draft"] != h["draft"]:
                    raise ApiError(409, "Something changed while matching ran, so its result wasn't kept. Match again.")
                self._hostels[hid] = (digest, h["draft"], eng)
                self._keep(hid, eng)
                self.s.run("UPDATE hostels SET draft_inputs = ? WHERE id = ?", digest, hid)
                self.s.event(actor, "rematch" if keep_locked else "match", {"seconds": out["seconds"]}, hid)
        return self.draft(hid)

    def start_match(self, actor: str, hid: int, keep_locked: bool = False) -> dict:
        """``match`` in the background; ``draft`` reports ``running`` and any error."""
        self._unpublished(hid)
        with self._jobs_lock:
            if self._jobs.get(hid, {}).get("running"):
                raise ApiError(409, "Matching is already running for this hostel")
            self._jobs[hid] = {"running": True, "error": None}

        def work():
            err = None
            try:
                self.match(actor, hid, keep_locked)
            except ApiError as e:
                err = e.message
            except Exception as e:  # noqa: BLE001 - the message may hold answers: it goes to the server's own log
                err = "Matching stopped unexpectedly. Your last draft is unchanged."
                traceback.print_exc(file=sys.stderr)
                self.s.event("system", "match_failed", {"error": type(e).__name__}, hid)
            finally:
                self._jobs[hid] = {"running": False, "error": err}
        threading.Thread(target=work, daemon=True).start()
        return {"running": True}

    def _room_row(self, eng: Hostel, e, by_id: dict) -> dict:
        sc = eng._room_scores(e.group)
        fl = eng._flags(e)
        ids = [eng._sid(s) for s in e.group]
        reasons = []
        if len(e.group) < 2:
            reasons.append("One student on their own")
        if sc["review"]:
            reasons.append("Works only if unanswered questions turn out fine")
        if not sc["feasible"]:
            reasons.append("No longer works after new answers")
        if fl["high_burden"]:
            reasons.append("One side gives a lot")
        if fl["fragile"]:
            reasons.append("Close to someone's limit")
        if not all(by_id[i]["answered"] for i in ids):
            reasons.append("Based on few answers")
        return {"room": e.key, "beds": e.capacity, "locked": e.locked, "edited": e.edited,
                "members": [{"id": by_id[i]["id"], "roll": by_id[i]["roll"], "name": by_id[i]["name"],
                             "answered": by_id[i]["answered"]} for i in ids],
                "comfort": pages.comfort(sc["max_burden"]), "attention": reasons,
                # Two against one is left out: it is read off who is sociable, and staff read no traits.
                "review": sc["review"] or not sc["feasible"] or fl["high_burden"] or len(e.group) < 2}

    def draft(self, hid: int) -> dict:
        h = self._hostel(hid)
        job = self._jobs.get(hid, {"running": False, "error": None})
        if not h["draft"] or job["running"]:
            return {"hostel": {"id": hid, "name": h["name"]}, "rooms": [], "unplaced": [], "ready": False, **job}
        eng, by_id, current = self._engine(hid)
        with eng.lock:
            left = len(by_id) - sum(len(e.group) for e in eng.entries.values())
            odd = left == 1 and len(by_id) % 2 and all(r.capacity == 2 for r in eng.rooms)
            eng._prime([e.group for e in eng.entries.values()])
            rooms = [self._room_row(eng, e, by_id) for e in eng.entries.values()]
            placed = {m["id"] for r in rooms for m in r["members"]}
            text = {"firm": "No room here works for them yet. Talk to them about options.",
                    "missing": "Too few answers to place safely. Ask them to finish the survey.",
                    "room": "No beds left. Add a room.", "packing": "Fits some rooms, but those were better used. Place by hand."}
            if odd:
                text["room"] = text["packing"] = ("One student is left over because the number is odd. Make one room a 3-bed "
                                                  "room and match again, or give them a room of their own.")
            unplaced = [{"id": s["id"], "roll": s["roll"], "name": s["name"], "answered": s["answered"],
                         "reason": text.get(eng.reasons.get(eng.row[i], "packing").split(":")[0].split()[0], text["packing"])}
                        for i, s in by_id.items() if s["id"] not in placed]
            return {"hostel": {"id": hid, "name": h["name"]}, "ready": True, **job, "rooms": rooms, "unplaced": unplaced,
                    "version": eng.version, "approved": eng.approval is not None, "published_at": h["published_at"],
                    "stale": not current, "seconds": (eng.last_job or {}).get("seconds"),
                    "free_rooms": len(eng.rooms) - len(eng.entries)}

    def room(self, hid: int, key: str) -> dict:
        eng, by_id, _ = self._engine(hid)
        with eng.lock:
            e = eng._entry(key)
            out = self._room_row(eng, e, by_id)
            # With one answer in the room, its rules are that student's own limits: roommates only.
            if len(e.group) >= 2 and sum(m["answered"] for m in out["members"]) != 1 and eng._room_scores(e.group)["feasible"]:
                page = pages.room_page(eng.scorer, e.group, [m["name"] for m in out["members"]])
                out.update(why=pages.why_lines(eng.scorer, e.group), rules=pages.for_staff(page["rules"]), talk=pages.for_staff(page["talk"]))
            return out

    def _edit(self, eng: Hostel, edit) -> list:
        if not (isinstance(edit, list) and len(edit) == 3 and edit[0] in ("swap", "move")):
            raise ApiError(400, "Choose two students to swap, or a student and a room")
        return [edit[0], f"#{edit[1]}", f"#{edit[2]}" if edit[0] == "swap" else str(edit[2])]

    def check_edit(self, hid: int, edit) -> dict:
        self._unpublished(hid)
        self._idle(hid)
        eng, by_id, _ = self._engine(hid)
        with eng.lock:
            res, changes = eng._check(self._edit(eng, edit))
            safe = {i: s["roll"] for i, s in sorted(by_id.items(), key=lambda x: -len(x[0]))}
            out = {"allowed": res["allowed"], "reasons": pages.neutral_reasons(res["reasons"], safe), "rooms": []}
            for key, g in changes if res["allowed"] else []:
                if g:
                    now_ = eng._room_scores(eng.entries[key].group) if eng.entries[key].group else None
                    out["rooms"].append({"room": key, "before": pages.comfort(now_["max_burden"]) if now_ else None,
                                         "after": pages.comfort(eng._room_scores(g)["max_burden"])})
            return out

    def apply_edit(self, actor: str, hid: int, edit, reason: str, note: str = "", version=None) -> dict:
        """``version``: the draft the warden was looking at; refused if someone changed it since."""
        if not isinstance(reason, str) or reason not in REASON_CODES:
            raise ApiError(400, "Choose a reason for this change")
        with self.s.tx():
            self._unpublished(hid)
            self._idle(hid)
            eng, by_id, _ = self._engine(hid)
            if not self.check_edit(hid, edit)["allowed"]:
                raise ApiError(409, "That move isn't possible")
            if version is not None and version != eng.version:
                raise ApiError(409, "Someone changed this draft since you opened it. Look again.")
            eng.apply(self._edit(eng, edit), reason, str(note)[:300])
            self._keep(hid, eng)
            rolls = [by_id[f"#{x}"]["roll"] if f"#{x}" in by_id else str(x)[:20] for x in edit[1:]]
            self.s.event(actor, "edit", {"kind": edit[0], "who": rolls, "reason": reason, "note": str(note)[:300]}, hid)
        return self.draft(hid)

    def lock(self, actor: str, hid: int, key: str, locked: bool) -> dict:
        with self.s.tx():
            self._unpublished(hid)
            self._idle(hid)
            eng, _, _ = self._engine(hid)
            eng.set_lock(key, bool(locked))
            self._keep(hid, eng)
            self.s.event(actor, "lock" if locked else "unlock", {"room": key}, hid)
        return {"ok": True}

    def approve(self, actor: str, hid: int) -> dict:
        with self.s.tx():
            self._unpublished(hid)
            self._idle(hid)
            eng, _, current = self._engine(hid)
            if not current:
                raise ApiError(409, "Answers or rooms changed after this draft. Match again first.")
            out = eng.approve()
            self._keep(hid, eng)
            if not out["approved"]:
                fails = [c["check"] + (f" ({', '.join(c['detail'][:5])})" if c["detail"] else "")
                         for c in out["checks"] if not c["ok"]]
                raise ApiError(409, "Not ready to approve. Still failing: " + "; ".join(fails))
            self.s.event(actor, "approve", {"rooms": out["approval"]["rooms"], "placed": out["approval"]["placed"]}, hid)
        return self.draft(hid)

    def unapprove(self, actor: str, hid: int) -> dict:
        with self.s.tx():
            self._unpublished(hid)
            self._idle(hid)
            eng, _, _ = self._engine(hid)
            eng.approval = None
            self._keep(hid, eng)
            self.s.event(actor, "unapprove", {}, hid)
        return self.draft(hid)

    def publish(self, actor: str, hid: int) -> dict:
        with self.s.tx():
            self._unpublished(hid)
            self._idle(hid)
            eng, by_id, current = self._engine(hid)
            if not eng.approval or not current:
                raise ApiError(409, "Approve the current draft before publishing it")
            for e in eng.entries.values():
                self._write_room(hid, eng.scorer, e.key, e.group, by_id, eng, 1)
            self.s.run("UPDATE hostels SET published_at = ? WHERE id = ?", now(), hid)
            self.s.event(actor, "publish", {"rooms": len(eng.entries)}, hid)
        return self.draft(hid)

    def _write_room(self, hid: int, scorer: Scorer, key: str, group, by_id: dict, eng: Hostel, version: int) -> None:
        ids = [eng._sid(s) for s in group]
        page = pages.room_page(scorer, tuple(group), [by_id[i]["name"] for i in ids])
        self.s.run("INSERT INTO published (hostel_id, room, version, members, page) VALUES (?,?,?,?,?) ON CONFLICT"
                   "(hostel_id, room) DO UPDATE SET version = excluded.version, members = excluded.members, "
                   "page = excluded.page, proposal = NULL",
                   hid, key, version, json.dumps([by_id[i]["id"] for i in ids]), json.dumps(page))
        for i in ids:           # nobody has agreed to these rules yet, whatever they agreed to in another room
            self.s.run("DELETE FROM agreed WHERE student_id = ?", by_id[i]["id"])

    def rooms_csv(self, hid: int) -> str:
        d = self.draft(hid)
        if not d["ready"]:
            raise ApiError(409, "There's no draft to download yet")
        return csv_text([("room", "roll", "name")] + [(r["room"], m["roll"], m["name"]) for r in d["rooms"] for m in r["members"]])

    # ------------------------------------------------------------ after publication: the student's room

    def _published(self, st: dict):
        if not st["published_at"]:
            return None
        return next((r for r in self.s.all("SELECT p.* FROM published p, json_each(p.members) m WHERE p.hostel_id = ? "
                                           "AND m.value = ?", st["hostel_id"], st["id"])), None)

    def _room_of(self, st: dict) -> dict | None:
        r = self._published(st)
        if r is None:
            return None
        members, page = json.loads(r["members"]), json.loads(r["page"])
        me = members.index(st["id"])
        ag = {x["student_id"]: x["version"] for x in self.s.all(
            f"SELECT * FROM agreed WHERE student_id IN ({','.join('?' * len(members))})", *members)}
        done = self.s.one("SELECT 1 FROM checkins WHERE student_id = ?", st["id"])
        opens = date.fromisoformat(self.settings()["move_in"]) + timedelta(days=14)
        return {"number": r["room"], "roommates": [n for k, n in enumerate(page["names"]) if k != me],
                "shared": [] if st["sealed"] else page["shared"], "rules": page["rules"], "promises": [] if st["sealed"] else page["promises"][me], "talk": page["talk"],
                "first_night": list(pages.FIRST_NIGHT), "version": r["version"], "agreed": ag.get(st["id"]) == r["version"],
                "all_agreed": all(ag.get(m) == r["version"] for m in members),
                "checkin": {"done": bool(done), "open": date.today() >= opens, "opens": opens.isoformat(),
                            "topics": [] if done else self._checkin_topics(page), "asks": [] if done else pages.asks(len(members))}}

    @staticmethod
    def _checkin_topics(page: dict) -> list[dict]:
        keys = [x["topic"] for x in page["talk"]] + ["late_activity", "clutter", "guests", "in_room_audio"]
        keys = [k for k in dict.fromkeys(keys) if INTENSITY[TOPIC_INDEX[k]]][:4]
        return [{"topic": k, "label": TOPICS[TOPIC_INDEX[k]].label, "options": list(CONTENT[k].ruler)} for k in keys]

    def agree(self, token: str) -> dict:
        with self.s.tx():
            st = self._by_token(token)
            r = self._published(st)
            if r is None:
                raise ApiError(409, "Your room isn't published yet")
            self.s.run("INSERT INTO agreed VALUES (?,?,?) ON CONFLICT(student_id) DO UPDATE SET version = excluded.version, "
                       "at = excluded.at", st["id"], r["version"], now())
        return self.student_state(token)

    def checkin(self, token: str, body: dict) -> dict:
        with self.s.tx():
            st = self._by_token(token)
            room = self._room_of(st)
            if not room:
                raise ApiError(409, "Your room isn't published yet")
            if not room["checkin"]["open"]:
                raise ApiError(409, "The check-in opens two weeks after move-in")
            if room["checkin"]["done"]:
                raise ApiError(409, "You've already checked in")
            seen, asks = body.get("seen", {}), body.get("asks", {})
            can = {x["key"]: len(x["options"]) for x in pages.ASKS}
            allowed = {x["topic"]: len(x["options"]) for x in room["checkin"]["topics"]}
            if body.get("feeling") not in FEELING or body.get("want") not in WANTS or not isinstance(seen, dict) or any(
                    k not in allowed or not (v is None or (type(v) is int and 0 <= v < allowed[k])) for k, v in seen.items()) or not isinstance(asks, dict) or any(
                    k not in can or type(v) is not int or not 0 <= v < can[k] for k, v in asks.items()):
                raise ApiError(400, "Please answer how it's going and what you'd like next")
            self.s.run("INSERT INTO checkins VALUES (?,?,?)", st["id"], json.dumps(
                {"feeling": body["feeling"], "want": body["want"], "seen": seen, "asks": asks}), now())
        return self.student_state(token)

    def ask_help(self, token: str, text, urgent) -> dict:
        st = self._by_token(token)
        with self.s.tx():
            if self.s.one("SELECT COUNT(*) n FROM help WHERE student_id = ? AND done_at IS NULL", st["id"])["n"] >= 5:
                raise ApiError(409, "Your earlier messages are with the hostel office. Please call them if it can't wait.")
            self.s.run("INSERT INTO help (student_id, text, urgent, at) VALUES (?,?,?,?)", st["id"],
                       _text(text, "Your message", 800), int(bool(urgent)), now())
        return {"sent": True}

    # ------------------------------------------------------------ after move-in: the office

    def _corrected(self, hid: int) -> tuple[Hostel, dict, Scorer, dict[int, dict]]:
        """The cohort with habits replaced by what the roommate reported (two-person rooms only:
        in a triple a report can't be pinned on one person)."""
        eng, by_id, _ = self._engine(hid)
        checks = {r["student_id"]: json.loads(r["data"]) for r in self.s.all(
            "SELECT c.* FROM checkins c JOIN students s ON s.id = c.student_id WHERE s.hostel_id = ?", hid)}
        c = eng.cohort.subset(np.arange(eng.cohort.n))
        for r in self.s.all("SELECT members FROM published WHERE hostel_id = ?", hid):
            m = json.loads(r["members"])
            if len(m) != 2:
                continue
            for who, about in (m, m[::-1]):
                for k, v in checks.get(who, {}).get("seen", {}).items():
                    row, t = eng.row.get(f"#{about}"), TOPIC_INDEX[k]
                    if v is not None and row is not None:
                        c.behaviour[row, t] = v
                        # A promise that isn't being kept is no longer one the room can lean on.
                        c.flex[row, t] = v if c.flex[row, t] == UNKNOWN or c.flex[row, t] < v else min(c.flex[row, t], v)
        return eng, by_id, Scorer(c), checks

    def after(self, hid: int) -> dict:
        h = self._hostel(hid)
        helps = [dict(r) for r in self.s.all(
            "SELECT h.id, h.text, h.urgent, h.at, s.name, s.roll FROM help h JOIN students s ON s.id = h.student_id "
            "WHERE s.hostel_id = ? AND h.done_at IS NULL ORDER BY h.urgent DESC, h.at", hid)]
        if not h["published_at"]:
            return {"published": False, "help": helps, "rooms": [], "answered": 0, "students": 0, "movers": []}
        eng, by_id, scorer, checks = self._corrected(hid)
        names = {s["id"]: s for s in by_id.values()}
        rooms, total, movers = [], 0, []
        ag = {x["student_id"]: x["version"] for x in self.s.all("SELECT * FROM agreed")}
        for r in self.s.all("SELECT * FROM published WHERE hostel_id = ? ORDER BY room", hid):
            m = json.loads(r["members"])
            total += len(m)
            mine = [checks[x] for x in m if x in checks]
            wants = {c["want"] for c in mine}
            movers += [{"id": x, "name": names[x]["name"], "roll": names[x]["roll"], "room": r["room"]}
                       for x in m if x in checks and checks[x]["want"] == "move"]
            attention = []
            if "bad" in {c["feeling"] for c in mine}:
                attention.append("Someone says it's going badly")
            if "talk" in wants:
                attention.append("Someone asked to talk")
            if "move" in wants:
                attention.append("Someone asked to move")
            attention += [pages.RAISED[a["key"]] for a in pages.ASKS
                          if any(c.get("asks", {}).get(a["key"]) == len(a["options"]) - 1 for c in mine)]
            changed = []
            group = tuple(eng.row[f"#{x}"] for x in m if f"#{x}" in eng.row)
            if mine and len(group) >= 2:
                gs = scorer.score(np.array([group]))
                if not gs.feasible[0]:
                    attention.append("What's happening doesn't fit someone's limit")
                else:
                    old = {x["topic"]: x["text"] for x in pages.for_staff(json.loads(r["page"])["rules"])}
                    new = {x["topic"]: x["text"] for x in pages.for_staff(pages.rules_for(gs.norms[0], scorer.c.behaviour[list(group)]))}
                    changed = [{"label": TOPICS[TOPIC_INDEX[k]].label, "old": old.get(k, "No rule"), "new": new.get(k, "No rule")}
                               for k in dict.fromkeys([*old, *new]) if old.get(k) != new.get(k)]
            if changed and sum(names[x]["answered"] for x in m if x in names) == 1:       # as in ``room``
                changed = [{"label": "House rules", "old": "Shown to the roommates only", "new": "An update is ready"}]
            if changed and ("rules" in wants or any(c["feeling"] in ("bumpy", "bad") for c in mine)):
                attention.append("House rules could be updated")
            rooms.append({"room": r["room"], "members": [names[x]["name"] for x in m if x in names],
                          "answered": len(mine), "size": len(m), "agreed": sum(ag.get(x) == r["version"] for x in m),
                          "attention": attention, "changes": changed})
        return {"published": True, "help": helps, "rooms": rooms, "answered": len(checks), "students": total, "movers": movers}

    def help_done(self, actor: str, help_id: int) -> dict:
        with self.s.tx():
            if not self.s.run("UPDATE help SET done_at = ? WHERE id = ? AND done_at IS NULL", now(), help_id).rowcount:
                raise ApiError(404, "That message is already closed")
            self.s.event(actor, "help_done", {"id": help_id})
        return {"ok": True}

    def new_rules(self, actor: str, hid: int, key: str) -> dict:
        """Re-draft one room's house rules from what roommates reported; both agree again."""
        with self.s.tx():
            r = self.s.one("SELECT * FROM published WHERE hostel_id = ? AND room = ?", hid, key)
            if not r:
                raise ApiError(404, "No such room")
            eng, by_id, scorer, _ = self._corrected(hid)
            group = tuple(sorted(eng.row[f"#{x}"] for x in json.loads(r["members"])))
            try:
                self._write_room(hid, scorer, key, group, by_id, eng, r["version"] + 1)
            except ValueError:
                raise ApiError(409, "No set of house rules fits this room now. Talk to them, or look for a swap.") from None
            self.s.event(actor, "new_rules", {"room": key}, hid)
        return self.after(hid)

    def _swaps(self, hid: int):
        eng, by_id, scorer, checks = self._corrected(hid)
        rows = self.s.all("SELECT * FROM published WHERE hostel_id = ? ORDER BY room", hid)
        groups = [tuple(sorted(eng.row[f"#{x}"] for x in json.loads(r["members"]))) for r in rows]
        req = [eng.row[f"#{x}"] for x, c in checks.items() if c["want"] == "move" and f"#{x}" in eng.row]
        # Requests alone rarely line up, so rooms where someone is unhappy with the rules may help too.
        vol = [eng.row[f"#{x}"] for x, c in checks.items() if c["want"] in ("rules", "talk") and f"#{x}" in eng.row]
        return eng, by_id, scorer, rows, groups, swap_exchange(scorer, groups, req[:40], vol[:40]) if req else []

    def swaps(self, hid: int) -> dict:
        eng, by_id, _, rows, _, found = self._swaps(hid)
        return {"swaps": [{"moves": [{"name": by_id[eng._sid(s)]["name"], "roll": by_id[eng._sid(s)]["roll"],
                                      "from": rows[ex.rooms[k]]["room"], "to": rows[ex.rooms[(k + 1) % len(ex.movers)]]["room"]}
                                     for k, s in enumerate(ex.movers)]} for ex in found]}

    def apply_swap(self, actor: str, hid: int, moves) -> dict:
        with self.s.tx():
            eng, by_id, scorer, rows, _, found = self._swaps(hid)
            want = {(str(m.get("roll")), str(m.get("to"))) for m in moves if isinstance(m, dict)} if isinstance(moves, list) else set()
            for ex in found:
                L = len(ex.movers)
                mine = {(by_id[eng._sid(s)]["roll"], rows[ex.rooms[(k + 1) % L]]["room"]) for k, s in enumerate(ex.movers)}
                if mine == want:
                    for room, g in zip(ex.rooms, ex.new_rooms):
                        key = rows[room]["room"]
                        self._write_room(hid, scorer, key, g, by_id, eng, rows[room]["version"] + 1)
                        eng.entries[key].group = tuple(g)
                        for s in g:         # a new room starts with a clean check-in
                            self.s.run("DELETE FROM checkins WHERE student_id = ?", by_id[eng._sid(s)]["id"])
                    self._keep(hid, eng)
                    self.s.event(actor, "swap", {"moves": sorted(map(list, mine))}, hid)
                    return self.after(hid)
        raise ApiError(409, "That swap isn't available any more. Look again.")

    # ------------------------------------------------------------ records

    def events(self, limit: int = 100) -> dict:
        return {"events": [dict(r) | {"detail": json.loads(r["detail"])} for r in self.s.all(
            "SELECT e.*, h.name hostel FROM events e LEFT JOIN hostels h ON h.id = e.hostel_id ORDER BY e.id DESC LIMIT ?",
            min(int(limit), 500))]}

    def erase_answers(self, actor: str, confirm: str) -> dict:
        """End of the retention period: every answer, report and check-in goes; the room list stays."""
        if confirm != "ERASE":
            raise ApiError(400, "Type ERASE to confirm")
        with self.s.tx():
            n = self.s.run("UPDATE students SET record = NULL, progress = NULL, stage = CASE stage WHEN 'submitted' "
                           "THEN 'opted_out' ELSE stage END WHERE record IS NOT NULL OR progress IS NOT NULL").rowcount
            self.s.run("DELETE FROM checkins")
            self.s.run("DELETE FROM help")
            for h in self.s.all("SELECT id, draft FROM hostels WHERE draft IS NOT NULL"):
                self.s.run("UPDATE hostels SET draft = ? WHERE id = ?",
                           json.dumps(json.loads(h["draft"]) | {"baseline": {}, "reasons": {}}), h["id"])
            for r in self.s.all("SELECT hostel_id, room, page FROM published"):
                page = json.loads(r["page"])
                page |= {"promises": [[] for _ in page["promises"]], "shared": []}
                self.s.run("UPDATE published SET page = ? WHERE hostel_id = ? AND room = ?", json.dumps(page),
                           r["hostel_id"], r["room"])
            self.s.event(actor, "erase_answers", {"students": n})
            self._erasures += 1                     # a match still running must not bring anything back
            self._hostels.clear()
        self.s.run("PRAGMA wal_checkpoint(TRUNCATE)")
        return {"erased": n}
