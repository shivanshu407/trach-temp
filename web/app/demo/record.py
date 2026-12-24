"""Record the fictional college for the browser-only demo.

    python web/app/demo/record.py

Fills the product exactly like ``python -m trach.product --demo``, runs the real matching for the
hostel that is still waiting for it, and writes two files next to this one:

``college.json``  the warden console: students, rooms, the drafts the real solver made, check-ins.
                  It holds the fictional students' answers, because the demo page has no server and
                  works out swaps, comfort and house rules itself (demo/persona.js). The console
                  still shows staff only what the product shows them.
``friends.json``  the student side: 200 finished students to be matched with, and one finished room.

Everyone in these files is made up. Re-run after changing the engine, the survey or the demo college.
"""
from __future__ import annotations

import json
import random
import sys
from datetime import date
from pathlib import Path
from unittest.mock import patch

import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from trach.api import NOISE_SAMPLES, REASON_CODES  # noqa: E402
from trach.model import INTENSITY, N_LEVELS, T, UNKNOWN  # noqa: E402
from trach.product.demo import HOSTELS, fill  # noqa: E402
from trach.product.pages import first_name  # noqa: E402
from trach.product.service import NO_ANSWERS, Service  # noqa: E402
from trach.product.store import Store  # noqa: E402
from trach.scoring import Scorer, ScoringConfig  # noqa: E402

FRIENDS, SEED = 200, 1
NOISE_CHARS = "".join(chr(c) for c in range(48, 48 + 48))       # 4 x 3 x 2 x 2 combinations, one character each


def pack(responses: dict, traits) -> list:
    """One student's engine row: 42 digits, the interest mask, three traits x 10,000."""
    r = responses
    digits = "".join(str(int(x) + (1 if k in ("behaviour", "flex") else 0))
                     for k in ("behaviour", "flex", "pref", "acc", "weight") for x in r[k])
    return [f"{digits}{r['sociability']}{r['conflict_style']}", int(r["interests"]), *(round(1e4 * float(x)) for x in traits)]


def noise(n: int) -> list[str]:
    """The engine's draws for "what they may really have meant" (``Scorer._draw_samples``), one string
    per student row. They depend only on the seed and the number of students, never on answers."""
    cfg = ScoringConfig(robust_samples=NOISE_SAMPLES)
    rng, shape = np.random.default_rng(cfg.robust_seed), (n, T)
    sign = np.array([-1, 1], np.int16)
    out = []
    for _ in range(cfg.robust_samples):
        up = (rng.random(shape) < cfg.prior_idealise) & INTENSITY[None, :]
        err = (rng.random(shape) < cfg.prior_noise) * rng.choice(sign, shape)
        perr = ((rng.random(shape) < cfg.prior_noise) & INTENSITY[None, :]) * rng.choice(sign, shape)
        over = (rng.random(shape) < cfg.prior_overclaim) & INTENSITY[None, :]
        broken = rng.random(shape) >= cfg.prior_keep
        out.append((up + err + 1) * 12 + (perr + 1) * 4 + over * 2 + broken)
    codes = np.stack(out, 1).reshape(n, -1).astype(int)
    return ["".join(NOISE_CHARS[c] for c in row) for row in codes]


def check_noise(scorer: Scorer) -> None:
    """The unpacking rule in demo/staff-api.js, applied here: it must give the engine's own samples."""
    codes = np.array([[NOISE_CHARS.index(ch) for ch in s] for s in noise(scorer.c.n)]).reshape(scorer.c.n, -1, T)
    top = (N_LEVELS - 1)[None, :]
    for k, (beh, flex, pref) in enumerate(scorer.samples):
        v = codes[:, k]
        b = np.clip(scorer.beh_cons + v // 12 - 1, 0, top)
        f = np.where(v % 2, b, np.minimum(scorer.flex_cons + v // 2 % 2, b))
        p = np.clip(scorer.c.pref + v // 4 % 3 - 1, 0, scorer.c.acc)
        if not ((b == beh).all() and (f == flex).all() and (p == pref).all()):
            raise SystemExit("The engine draws its samples differently now: update noise() here and in staff-api.js")


def college(svc: Service) -> dict:
    """Everything the console mock needs, straight from the service's own tables."""
    s = svc.s
    hostels = []
    for h in s.all("SELECT * FROM hostels ORDER BY id"):
        hid = h["id"]
        eng, by_id, current = svc._engine(hid)
        if not current:
            raise SystemExit(f"{h['name']}: the draft is out of date")
        check_noise(eng._noise)
        students = []
        for r in s.all("SELECT * FROM students WHERE hostel_id = ? ORDER BY id", hid):
            rec = json.loads(r["record"]) if r["record"] else None
            students.append([r["id"], r["roll"], r["name"], r["stage"], r["guardian"],
                             pack(rec["responses"], rec["traits"]) if rec else None])
        snap = eng.snapshot()
        hostels.append({
            "id": hid, "name": h["name"], "published_at": h["published_at"], "students": students,
            "noise": noise(len(students)),
            "rooms": [[r["number"], r["capacity"]] for r in s.all("SELECT * FROM rooms WHERE hostel_id = ? ORDER BY number", hid)],
            "draft": {"entries": [[e["key"], e["capacity"], [int(x[1:]) for x in e["members"]]] for e in snap["entries"]],
                      "reasons": {k[1:]: v.split()[0] for k, v in snap["reasons"].items()},
                      "seconds": (snap["last_job"] or {}).get("seconds"), "version": snap["version"],
                      "approved": bool(snap["approval"])},
            "published": [[r["room"], r["version"], json.loads(r["members"])]
                          for r in s.all("SELECT * FROM published WHERE hostel_id = ? ORDER BY room", hid)]})
    checks = {}             # in the order the service reads them: its swap search looks at the first 40 askers
    for h in hostels:
        if h["published_at"]:
            checks |= svc._corrected(h["id"])[3]
    return {"recorded": date.today().isoformat(), "settings": svc.settings(), "reasons": REASON_CODES,
            "none": pack(NO_ANSWERS, NO_ANSWERS["traits"]), "hostels": hostels,
            "checkins": [[i, c] for i, c in checks.items()],
            "agreed": [[r["student_id"], r["version"]] for r in s.all("SELECT * FROM agreed ORDER BY student_id")],
            "help": [dict(r) for r in s.all("SELECT * FROM help ORDER BY id")],
            "events": [dict(r) | {"detail": json.loads(r["detail"])} for r in s.all("SELECT * FROM events ORDER BY id")]}


def friends(svc: Service, links: dict) -> dict:
    """Finished students of the first hostel, plus one published room as its student sees it."""
    s = svc.s
    rows = s.all("SELECT name, record FROM students WHERE hostel_id = ? AND stage = 'submitted' AND guardian != 'pending' "
                 "ORDER BY id LIMIT ?", links[HOSTELS[0][0]], FRIENDS)
    pool = []
    for r in rows:
        rec = json.loads(r["record"])
        pool.append([first_name(r["name"]), pack(rec["responses"], rec["traits"])])
    me = svc._by_token(links["room"])
    rec = json.loads(me["record"])
    state = svc.student_state(links["room"])
    settings = svc.settings()
    return {"recorded": date.today().isoformat(), "college": settings["college"], "contact": settings["contact"],
            "food_rule": settings["food_rule"], "pool": pool,
            "finished": {"name": state["name"], "deck": rec["deck"], "behaviour": rec["responses"]["behaviour"], "room": state["room"]}}


def record(scale: float = 1.0) -> tuple[Service, dict, dict]:
    svc, rng = Service(Store()), random.Random(SEED)
    with patch("trach.product.service.secrets.randbelow", rng.randrange):       # the same college every time
        links = fill(svc, scale)
    before = svc.s.one("SELECT MAX(id) n FROM events")["n"]
    svc.match("demo", links[HOSTELS[0][0]])
    svc.s.run("DELETE FROM events WHERE id > ?", before)        # the visitor presses that button themselves
    return svc, college(svc), friends(svc, links)


def main() -> int:
    assert UNKNOWN == -1 and int(N_LEVELS.max()) < 9
    _, a, b = record()
    for name, data in (("college.json", a), ("friends.json", b)):
        text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        (HERE / name).write_text(text + "\n", encoding="utf-8", newline="\n")
        print(f"wrote web/app/demo/{name} ({len(text.encode()) // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
