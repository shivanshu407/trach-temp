"""The browser-only demo (web/app/demo) says what the product says.

The demo page has no server: demo/persona.js ports the deck scoring, the report, the chemistry term
and the room page, and demo/staff-api.js answers the warden console from a recorded college. These
tests run that code under node (skipped when node is not installed) and compare it with Python.
"""
from __future__ import annotations

import importlib.util
import json
import re
import shutil
import subprocess
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

import numpy as np
import pytest

from trach.api import ApiError
from trach.chemistry import PRODUCT_WEIGHT
from trach.instrument.adaptive import Session
from trach.model import N_LEVELS, T
from trach.persona import build_report, score_deck
from trach.persona.content import CARDS, MATCH_TRAITS, QUESTS, TYPES
from trach.product import pages
from trach.product.service import cohort_of
from trach.scoring import Scorer, ScoringConfig

DEMO = Path(__file__).resolve().parents[1] / "web" / "app" / "demo"
NODE = shutil.which("node")
needs_node = pytest.mark.skipif(NODE is None, reason="node is not installed")


def _load(name: str):
    spec = importlib.util.spec_from_file_location(f"demo_{name}", DEMO / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _node(job: dict):
    out = subprocess.run([NODE, str(DEMO / "parity_driver.js")], input=json.dumps(job), capture_output=True, text=True,
                         encoding="utf-8", timeout=120)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


def _plain(x):
    return json.loads(json.dumps(x))


def _random_deck(rng) -> dict:
    """All the shapes a deck can take: complete, partly skipped, one-spot, in a hurry."""
    kind = rng.integers(5)
    spot = int(rng.integers(4))
    cards = {}
    for c in CARDS:
        if kind == 1 and rng.random() < rng.choice([.2, .5, .9]):
            if rng.random() < .5:
                cards[c.id] = None
            continue
        cards[c.id] = spot if kind == 2 and rng.random() < .9 else int(rng.integers(4))
    quests = [[str(x) for x in rng.choice(TYPES, int(rng.integers(0, 3)) if kind == 1 else 2, replace=False)]
              for _ in range(int(rng.integers(0, len(QUESTS) + 1)) if kind == 1 else len(QUESTS))]
    low = 200 if kind == 3 else 1500
    ms = [int(x) for x in rng.integers(low, low + 1400, int(rng.integers(0, len(CARDS) + 1)) if kind == 4 else len(CARDS))]
    return {"cards": cards, "quests": quests, "ms": ms, "behaviour": [int(rng.integers(-1, n)) for n in N_LEVELS]}


@needs_node
def test_demo_score_and_report_match_python_on_random_decks():
    rng = np.random.default_rng(5)
    decks = [_random_deck(rng) for _ in range(600)]
    decks.append({"cards": {}, "quests": [], "ms": [], "behaviour": [-1] * T})
    seen = set()
    for d, js in zip(decks, _node({"decks": decks}), strict=True):
        py = score_deck(d["cards"], d["quests"], d["ms"])
        s = js["score"]
        assert (s["traits"], s["types"], s["confidence"], s["answered"]) == (py.traits, py.types, py.confidence, py.answered)
        assert np.array_equal(np.array(s["row"], np.float32), py.match_row())
        assert js["report"] == _plain(build_report(py, d["behaviour"]))
        seen.add(js["report"]["persona"]["id"])
    assert len(seen) == 8


@lru_cache(None)
def _recorded():
    """A small fictional college, recorded the way record.py records the full one."""
    return _load("record").record(0.12)


def _same_rooms(js: dict, py: dict) -> None:
    """Two drafts of one hostel say the same (the version counter is the engine's own business)."""
    drop = ("version", "seconds")
    assert {k: v for k, v in js.items() if k not in drop} == {k: v for k, v in _plain(py).items() if k not in drop}


@needs_node
def test_demo_console_answers_like_the_service():
    """Every room, a few hundred attempted swaps, the check-ins, the lists: same words as the server."""
    svc, college, _ = _recorded()
    one, two = (h["id"] for h in college["hostels"])
    rng = np.random.default_rng(1)
    ids = [s[0] for s in college["hostels"][0]["students"]]
    keys = [e[0] for e in college["hostels"][0]["draft"]["entries"]]
    edits = [["swap", *(int(x) for x in rng.choice(ids, 2, replace=False))] for _ in range(250)]
    edits += [["move", int(rng.choice(ids)), str(rng.choice(keys))] for _ in range(10)]
    calls = [["post", "match", {"hostel": one}], ["get", "draft", {"hostel": one}], ["get", "draft", {"hostel": two}],
             ["get", "after", {"hostel": two}], ["get", "after", {"hostel": one}], ["get", "overview", {}],
             ["get", "students", {"hostel": one, "limit": 500}], ["get", "students", {"q": "a", "stage": "submitted", "limit": 7, "offset": 3}],
             ["get", "students", {"stage": "guardian"}]]
    fixed = len(calls)
    calls += [["get", "room", {"hostel": h, "room": k}] for h, ks in ((one, keys), (two, [p[0] for p in college["hostels"][1]["published"]])) for k in ks]
    checks = len(calls)
    calls += [["post", "edit/check", {"hostel": one, "edit": e}] for e in edits]
    js = _node({"college": college, "calls": calls})
    _same_rooms(js[1], svc.draft(one))
    _same_rooms(js[2], svc.draft(two))
    assert js[3] == _plain(svc.after(two))
    assert js[4] == _plain(svc.after(one))
    assert js[5] == _plain(svc.overview())
    for got, want in ((js[6], svc.students(one, limit=500)), (js[7], svc.students(None, "submitted", "a", 7, 3)), (js[8], svc.students(None, "guardian"))):
        for r in (*got["students"], *(want := _plain(want))["students"]):
            r.pop("token")
        assert got == want
    for c, got in zip(calls[fixed:checks], js[fixed:checks], strict=True):
        assert got == _plain(svc.room(c[2]["hostel"], c[2]["room"])), c
    allowed = 0
    for e, got in zip(edits, js[checks:], strict=True):
        assert got == _plain(svc.check_edit(one, e)), e
        allowed += got["allowed"]
    assert 0 < allowed < len(edits)


@needs_node
def test_demo_says_the_same_fixed_texts_as_the_service():
    js = subprocess.run([NODE, "-e", "global.window=global;const p=require('path'),fs=require('fs'),vm=require('vm');"
                         "for(const f of process.argv.slice(1))vm.runInThisContext(fs.readFileSync(f,'utf8'));"
                         "const R=TR.rooms;console.log(JSON.stringify([R.FIRST_NIGHT,R.ASKS,R.RAISED,R.officeNote('Block A')]))",
                         *(str(DEMO.parents[1] / f) for f in ("app/shared/survey-data.js", "roomverse/js/game.js", "app/demo/persona-data.js",
                                                              "app/demo/persona.js"))], capture_output=True, text=True, encoding="utf-8")
    assert js.returncode == 0, js.stderr
    assert json.loads(js.stdout) == _plain([pages.FIRST_NIGHT, pages.ASKS, pages.RAISED, pages.office_note("Block A")])


@needs_node
def test_demo_swaps_are_as_good_as_the_solvers_and_apply_the_same():
    record = _load("record")
    svc, _, _ = record.record(0.4)
    hid = svc.s.one("SELECT MAX(id) n FROM hostels")["n"]
    for k, r in enumerate(svc.s.all("SELECT * FROM checkins ORDER BY student_id LIMIT 60")):      # far more askers than usual
        svc.s.run("UPDATE checkins SET data = ? WHERE student_id = ?",
                  json.dumps(json.loads(r["data"]) | {"want": "move" if k % 2 else "talk"}), r["student_id"])
    college = record.college(svc)
    eng, by_id, _, _, _, found = svc._swaps(hid)
    ids = {s["roll"]: i for i, s in by_id.items()}
    js = _node({"college": college, "calls": [["get", "swaps", {"hostel": hid}]]})[0]["swaps"]
    asks = {f"#{c[0]}" for c in college["checkins"] if c[1]["want"] == "move"}
    asked = lambda movers: sum(i in asks for i in movers)  # noqa: E731
    assert len(found) > 1
    assert sum(asked(ids[m["roll"]] for m in s["moves"]) for s in js) == sum(asked(eng._sid(s) for s in ex.movers) for ex in found)
    # One that both sides offer, carried out on both sides, leaves the same hostel behind.
    mine = next(s["moves"] for s in js if s in _plain(svc.swaps(hid)["swaps"]))
    got = _node({"college": college, "calls": [["post", "swaps/apply", {"hostel": hid, "moves": mine}], ["get", "draft", {"hostel": hid}],
                                               ["post", "swaps/apply", {"hostel": hid, "moves": mine}]]})
    assert got[0] == _plain(svc.apply_swap("demo", hid, mine))
    _same_rooms(got[1], svc.draft(hid))
    assert got[2]["!"] == 409


@needs_node
def test_demo_matching_after_a_change_keeps_limits_and_locks():
    """The in-browser re-fit is not the solver, but its drafts obey the same rules."""
    svc, college, _ = _recorded()
    one, two = (h["id"] for h in college["hostels"])
    name = college["hostels"][0]["name"]
    rooms, n = college["hostels"][0]["rooms"], len(college["hostels"][0]["students"])
    swap = next(e for e in ([["swap", 2, b] for b in range(3, 40)]) if svc.check_edit(one, e)["allowed"])
    js = _node({"college": college, "calls": [
        ["post", "match", {"hostel": one}], ["get", "draft", {"hostel": one}],
        ["post", "edit/apply", {"hostel": one, "edit": swap, "reason": "student_request"}],
        ["post", "lock", {"hostel": one, "room": {"$": [1, "rooms", 5, "room"]}, "locked": True}],
        ["post", "students/import", {"text": f"Roll no;Student name;Block\nX1;New One;{name}\nX2;New Two;{name}\nX3;New Three;{name}\n"}],
        ["get", "draft", {"hostel": one}], ["post", "approve", {"hostel": one}],
        ["post", "rooms/make", {"hostel": one, "prefix": "G-", "first": 101, "count": len(rooms) + 1, "beds": 2}],
        ["post", "match", {"hostel": one, "keep": True}], ["get", "draft", {"hostel": one}],
        ["post", "approve", {"hostel": one}], ["post", "publish", {"hostel": one}], ["get", "after", {"hostel": one}],
        ["post", "students/import", {"text": f"roll,name,hostel\nY1,Late,{name}"}],
        ["post", "students/import", {"text": "roll,name\nY1,Late\nY1,Late"}]]})
    assert js[5]["stale"] and js[6]["!"] == 409
    before, d = js[2], js[9]
    assert d["ready"] and not d["stale"] and d["error"] is None
    placed = [m["id"] for r in d["rooms"] for m in r["members"]]
    assert len(placed) == len(set(placed)) and len(placed) + len(d["unplaced"]) == n + 3 and len(d["unplaced"]) == 1
    assert len({r["room"] for r in d["rooms"]}) == len(d["rooms"]) <= len(rooms) + 1
    assert all(r["comfort"]["key"] != "blocked" and len(r["members"]) == 2 for r in d["rooms"])
    kept = next(r for r in d["rooms"] if r["room"] == before["rooms"][5]["room"])
    assert kept["locked"] and {m["id"] for m in kept["members"]} == {m["id"] for m in before["rooms"][5]["members"]}
    assert js[10]["approved"] and js[11]["published_at"] and js[12]["published"]
    assert js[13]["!"] == 409 and js[14]["!"] == 400 and js[14]["data"]["problems"]


def _survey(rng, seed: int) -> dict:
    from trach.instrument.respondent import REALISTIC, SimulatedRespondent
    from trach.synth import make_cohort
    resp, s = SimulatedRespondent(make_cohort(4, seed, unknown_rate=0.0), 1, REALISTIC, seed), Session(seed=20270715)
    while (item := s.next_item()) is not None:
        s.answer(item.id, resp.respond(item))
    d = {}
    while len(d.get("cards", {})) < len(CARDS) or len(d["quests"]) < len(QUESTS) or None in d["cards"].values():
        d = _random_deck(rng)
    return {"answers": [[i, list(v) if isinstance(v, tuple) else v] for i, v in s.log], "cards": d["cards"], "quests": d["quests"], "ms": d["ms"]}


@needs_node
def test_demo_visitor_gets_the_best_fictional_roommate_the_engine_finds():
    """After the survey: the same report as the server, and the cheapest feasible roommate in the pool
    under the product's own scoring. Never one past a firm limit."""
    from trach.product.service import replay, responses_dict
    _, _, friends = _recorded()
    rng = np.random.default_rng(9)
    surveys = [_survey(rng, k) for k in range(12)]
    unpack = lambda p: dict(behaviour=[int(c) - 1 for c in p[0][:T]], flex=[int(c) - 1 for c in p[0][T:2 * T]],  # noqa: E731
                            pref=[int(c) for c in p[0][2 * T:3 * T]], acc=[int(c) for c in p[0][3 * T:4 * T]], weight=[int(c) for c in p[0][4 * T:5 * T]],
                            sociability=int(p[0][5 * T]), conflict_style=int(p[0][5 * T + 1]), interests=p[1], traits=[x / 1e4 for x in p[2:]])
    pool = [(f"#{i}", unpack(p[1])) for i, p in enumerate(friends["pool"])]
    placed = 0
    for sv, js in zip(surveys, _node({"friends": friends, "surveys": surveys}), strict=True):
        r = responses_dict(replay(20270715, sv["answers"]).responses(), score_deck(sv["cards"], sv["quests"], sv["ms"]))
        deck = score_deck(sv["cards"], sv["quests"], sv["ms"])
        assert js["report"] == _plain(build_report(deck, r["behaviour"]))
        me = len(pool)
        sc = Scorer(cohort_of([*pool, ("me", {**r, "traits": deck.match_row().tolist()})]), ScoringConfig(chemistry=PRODUCT_WEIGHT))
        gs = sc.score(np.array([[i, me] for i in range(me)]))
        if not gs.feasible.any():
            assert "room" not in js
            continue
        placed += 1
        names = js["room"]["roommates"]
        got = [pages.room_page(sc, (i, me), [friends["pool"][i][0], "Asha"]) for i in np.flatnonzero(gs.cost <= gs.cost.min() + 1)
               if gs.feasible[i] and friends["pool"][i][0] == names[0]]
        assert any(js["room"][k] == _plain(p[k]) for p in got for k in ["rules"])
        assert any(all(js["room"][k] == _plain(p[k]) for k in ("rules", "shared", "talk")) and js["room"]["promises"] == p["promises"][1] for p in got)
    assert placed >= 8 and len(MATCH_TRAITS) == 3


@needs_node
def test_a_visitor_with_answers_to_older_questions_starts_again_instead_of_getting_stuck():
    from trach.product.service import replay, responses_dict
    friends = json.loads((DEMO / "friends.json").read_text(encoding="utf-8"))
    sv = _survey(np.random.default_rng(5), 1)
    now = responses_dict(replay(20270715, sv["answers"]).responses(), score_deck(sv["cards"], sv["quests"], sv["ms"]))
    deck = {k: sv[k] for k in ("cards", "quests", "ms")}
    begun = {"consent": True, "guardian": "not_needed"}
    sent = lambda deck, r=now, **k: {**begun, "stage": "submitted", "record": {"responses": r, "deck": deck}, **k}  # noqa: E731
    older = [sent({**deck, "cards": {"curio1": 2}}), sent(deck, {**now, "behaviour": now["behaviour"][:-1]}), sent(deck, v="1.2.0/1.1.0"),
             {**begun, "stage": "started", "progress": {"answers": [], **deck, "cards": {"curio1": 2}}},
             {**begun, "stage": "started", "progress": {"answers": [["no_such_question", 1]], **deck}}, {"stage": "submitted"}]
    for saved in older:
        first, after = _node({"friends": friends, "saved": saved, "surveys": [sv]})
        assert first["stage"] == "invited" and "report" not in first and not first["consent"], saved
        assert after["stage"] == "submitted" and after["report"]
    for saved in (sent(deck), {**begun, "stage": "started", "progress": {"answers": sv["answers"], **deck}}):
        assert _node({"friends": friends, "saved": saved, "surveys": []})[0]["stage"] == saved["stage"]


def test_recorded_demo_files_fit_the_current_survey_and_engine():
    """Stale recordings would show old rooms: re-run web/app/demo/record.py."""
    college = json.loads((DEMO / "college.json").read_text(encoding="utf-8"))
    assert sum(len(h["students"]) for h in college["hostels"]) == 1000
    pack = lambda s: s[5] or college["none"]  # noqa: E731
    for h in college["hostels"]:
        rows = [(f"#{s[0]}", pack(s) if s[4] != "pending" else college["none"]) for s in h["students"]]
        digit = lambda p, a: [int(c) for c in p[0][a:a + T]]  # noqa: E731
        c = cohort_of([(i, dict(behaviour=[x - 1 for x in digit(p, 0)], flex=[x - 1 for x in digit(p, T)], pref=digit(p, 2 * T), acc=digit(p, 3 * T),
                                weight=digit(p, 4 * T), sociability=int(p[0][5 * T]), conflict_style=int(p[0][5 * T + 1]), interests=p[1],
                                traits=[x / 1e4 for x in p[2:]])) for i, p in rows])
        row = {s[0]: k for k, s in enumerate(h["students"])}
        assert Scorer(c).score(np.array([[row[i] for i in e[2]] for e in h["draft"]["entries"]])).feasible.all()


def test_demo_build_is_self_contained(tmp_path):
    """Relative paths only, the product's own files unchanged, and the server scripts left out."""
    sizes = _load("build").build(tmp_path)
    app = DEMO.parent
    for name in sizes:
        if name.startswith(("shared/", "student/", "staff/")):
            assert (tmp_path / name).read_bytes() == (app / name).read_bytes(), name
    assert "student/api.js" not in sizes and "staff/api.js" not in sizes
    for name in ("index.html", "student.html", "staff.html"):
        html = (tmp_path / name).read_text(encoding="utf-8")
        for ref in re.findall(r'(?:src|href)="([^"]+)"', html):
            assert not ref.startswith(("/", "http", "data:")), ref
            assert ref.startswith("#") or (tmp_path / ref.split("#")[0]).is_file(), ref
    assert date.fromisoformat(json.loads((tmp_path / "college.json").read_text(encoding="utf-8"))["recorded"]) <= date.today() + timedelta(days=1)
