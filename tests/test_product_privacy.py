"""Nobody at the college reads a student's answers, and nobody but the student opens their report."""
import json
import re

import numpy as np
import pytest

from trach.api import ApiError
from trach.model import TOPICS
from trach.product import pages
from trach.product.service import NO_ANSWERS, Service, csv_text, replay
from trach.product.store import Store

from .test_product_flow import college, easy, published, record, refused, token

PRIVATE_KEYS = {"behaviour", "flex", "pref", "acc", "weight", "traits", "burden", "max_burden", "burden_delta", "score", "scores",
                "record", "responses", "progress", "answers", "report", "persona", "promises", "conflict_style", "sociability",
                "interests", "shared", "cards", "quests", "deck", "ms", "pin", "pin_salt", "pin_fails", "seed", "consent", "baseline",
                "draft", "seen", "feeling", "want", "asks", "fragility", "unknowns", "raises_issues", "sealed"}
LEVELS = {lv for t in TOPICS for lv in t.levels if len(lv) > 6} | {t.label for t in TOPICS}


def keys(x):
    if isinstance(x, dict):
        return set(x) | {k for v in x.values() for k in keys(v)}
    return {k for v in x for k in keys(v)} if isinstance(x, list) else set()


def staff_reads(svc):
    """Everything a member of staff can fetch, as {name: JSON-able}."""
    out = {"overview": svc.overview(), "events": svc.events(500), "students": svc.students(limit=500),
           "rooms": svc.room_list(1), "after": svc.after(1), "draft": svc.draft(1), "links": svc.links_csv("http://x")}
    if out["draft"]["ready"]:
        out["rooms.csv"] = svc.rooms_csv(1)
        out |= {f"room {r['room']}": svc.room(1, r["room"]) for r in out["draft"]["rooms"]}
    if out["after"]["published"]:
        out["swaps"] = svc.swaps(1)
    return out


def assert_nothing_private(reads):
    for name, x in reads.items():
        assert not keys(x) & PRIVATE_KEYS, (name, keys(x) & PRIVATE_KEYS)
        text = json.dumps(x)
        assert not re.search(r"#\d", text), f"{name} shows an engine id"
        assert "firm limit" not in text.lower() and "committed" not in text, name
        if name != "after":             # house-rule changes there name the rule, never a person
            assert not [lv for lv in LEVELS if f'"{lv}' in text or f"'{lv}" in text], name


def test_no_staff_screen_shows_an_answer_at_any_stage():
    svc = college(10, answered=9)
    assert_nothing_private(staff_reads(svc))
    svc.match("w", 1)
    assert_nothing_private(staff_reads(svc))
    rooms = svc.draft(1)["rooms"]
    if len(rooms) > 1:
        a, b = rooms[0]["members"][0]["id"], rooms[1]["members"][0]["id"]
        check = svc.check_edit(1, ["swap", a, b])
        assert_nothing_private({"check": check})
        if check["allowed"]:
            svc.apply_edit("w", 1, ["swap", a, b], "other", "they know each other")
    svc.approve("w", 1)
    svc.publish("w", 1)
    for r in svc.draft(1)["rooms"]:
        for m in r["members"]:
            svc.checkin(token(svc, m["id"]), {"feeling": "bumpy", "want": "rules", "seen": {}})
    assert_nothing_private(staff_reads(svc))


def test_a_blocked_move_reads_the_same_whatever_the_limit_and_whoevers_it_is():
    seen = set()
    for topic in (0, 2, 4, 6):
        for holder in (0, 1):
            svc = college(4)
            easy(svc)
            d = svc.match("w", 1)["rooms"]
            a, b, c = d[0]["members"][0]["id"], d[1]["members"][0]["id"], d[1]["members"][1]["id"]
            strict, loud = [(a, c), (c, a)][holder]
            top = 3 if topic == 6 else 4
            acc, pref, beh = [4, 4, 4, 4, 4, 4, 3, 4, 3], [1] * 7 + [0, 1], [0] * 7 + [2, 0]
            acc[topic] = pref[topic] = 0
            beh[topic] = top
            record(svc, strict, acc=acc, pref=pref)
            record(svc, loud, behaviour=beh, flex=beh)
            out = svc.check_edit(1, ["swap", a, b])
            assert not out["allowed"]
            seen.add(json.dumps(out))
            assert refused(409, svc.apply_edit, "w", 1, ["swap", a, b], "other") == "That move isn't possible"
    assert len(seen) == 1


def test_no_line_staff_read_depends_on_personality():
    """In a room of two named people, "you're alike" or "small issues may go unsaid" describes both."""
    for beds, n in ((2, 6), (3, 6)):
        svc = college(n, beds=beds)
        easy(svc)
        svc.match("w", 1)
        rooms = [r["room"] for r in svc.draft(1)["rooms"]]
        said = set()
        for traits, sociable, voice in (([.9, .9, .9], (4, 4, 4), 0), ([-.9, -.9, -.9], (0, 0, 0), 2), ([.9, -.9, -.9], (4, 0, 4), 1),
                                        ([.0, .0, .0], (0, 4, 4), 1)):
            for i in range(1, n + 1):
                row = svc.s.one("SELECT record FROM students WHERE id = ?", i)
                svc.s.run("UPDATE students SET record = ? WHERE id = ?", json.dumps(json.loads(row["record"]) | {"traits": traits}), i)
                record(svc, i, sociability=sociable[i % 3], conflict_style=voice)
            d = svc.draft(1)
            said.add(json.dumps([[svc.room(1, k) for k in rooms], [[r["comfort"], r["attention"], r["review"]] for r in d["rooms"]]]))
        assert len(said) == 1, f"{beds} beds: staff could read personality off a room"


def test_the_stored_draft_holds_no_per_student_burden():
    svc = college(6)
    svc.match("w", 1)
    assert json.loads(svc._hostel(1)["draft"])["baseline"] == {}


def test_answers_waiting_for_a_guardian_are_never_used():
    svc = college(6)
    easy(svc)
    svc.s.run("UPDATE students SET guardian = 'pending' WHERE id = 2")
    _, rows, _ = svc._inputs(1)
    assert rows[1][1] == NO_ANSWERS and rows[0][1] != NO_ANSWERS
    d = svc.match("w", 1)
    record(svc, 2, pref=[0] * 9, acc=[0] * 9)
    assert not svc.draft(1)["stale"], "their answers make no difference"
    assert [m["answered"] for r in d["rooms"] for m in r["members"] if m["id"] == 2] == [False]
    svc.student_action("w", 2, "guardian_ok")
    assert svc.draft(1)["stale"]


def test_roommates_see_first_names_shared_interests_and_rules_only():
    svc = published(4)
    m = svc.draft(1)["rooms"][0]["members"]
    room = svc.student_state(token(svc, m[0]["id"]))["room"]
    assert set(room) == {"number", "roommates", "shared", "rules", "promises", "talk", "first_night", "version", "agreed",
                         "all_agreed", "checkin"}
    assert room["roommates"] == [m[1]["name"].split()[0]] and m[1]["roll"] not in json.dumps(room)


def test_a_food_rule_is_for_the_roommates_not_the_office():
    svc = college(2)
    easy(svc)
    record(svc, 1, behaviour=[0] * 7 + [2, 3], flex=[0] * 7 + [2, 2])           # eats non-veg, can keep it out of the room
    record(svc, 2, acc=[4, 4, 4, 4, 4, 4, 3, 4, 2])                             # wants no non-veg in the room
    svc.match("w", 1), svc.approve("w", 1), svc.publish("w", 1)
    for i in (1, 2):
        rules = svc.student_state(token(svc, i))["room"]["rules"]
        assert [r["text"] for r in rules if r["topic"] == "food"] == ["Veg food only in the room"]
    room = svc.room(1, svc.draft(1)["rooms"][0]["room"])
    assert room["rules"] is not None and not re.search(r"\bveg|food", json.dumps([room, svc.draft(1)]), re.I)


def test_every_room_gets_the_same_first_night_list():
    svc = published(6)
    lists = {json.dumps(svc.student_state(token(svc, i))["room"]["first_night"]) for i in range(1, 7)}
    assert len(lists) == 1 and len(json.loads(lists.pop())) == 8


def test_a_promise_is_shown_only_to_the_one_who_made_it():
    svc = college(2)
    easy(svc)
    record(svc, 1, behaviour=[3] + [0] * 6 + [2, 0], flex=[1] + [0] * 6 + [2, 0])
    record(svc, 2, acc=[1, 4, 4, 4, 4, 4, 3, 4, 3])
    svc.match("w", 1), svc.approve("w", 1), svc.publish("w", 1)
    mine, theirs = (svc.student_state(token(svc, i))["room"] for i in (1, 2))
    assert mine["promises"] and not theirs["promises"] and mine["rules"] == theirs["rules"]
    svc.student_action("w", 1, "new_link")          # now whoever got the new link could be anyone
    assert svc.student_state(token(svc, 1))["room"]["promises"] == []


# ---------------------------------------------------------------- links, PINs and the office

def start(svc, sid, pin="4821"):
    return svc.begin(token(svc, sid), True, pin)[1]


def test_a_link_alone_does_not_open_answers():
    svc = college(2, answered=0)
    t = token(svc, 1)
    svc.guard(t, "")
    key = start(svc, 1)
    refused(401, svc.guard, t, "")
    refused(401, svc.guard, t, "guess")
    svc.guard(t, key)
    assert svc.unlock(t, "0000") is None
    svc.guard(t, svc.unlock(t, "4821"))


def test_a_new_link_never_opens_the_old_answers():
    svc = college(3, answered=2)
    for sid in (1, 2):
        svc.set_pin(token(svc, sid), "4821")
    old = token(svc, 1)
    svc.student_action("w", 1, "new_link")
    refused(404, svc.student_state, old)
    state = svc.student_state(token(svc, 1))
    assert state["sealed"] and "report" not in state and "progress" not in state
    # Reopening after that must start from nothing, with a new PIN.
    svc.student_action("w", 1, "reopen")
    state = svc.student_state(token(svc, 1))
    assert state["stage"] == "invited" and not state["consent"] and not state.get("progress")
    refused(409, svc.submit, token(svc, 1), {})
    # With the student's own PIN still on it, reopening keeps their answers for them to edit.
    svc.student_action("w", 2, "reopen")
    assert svc.student_state(token(svc, 2))["progress"]["answers"]


def test_a_half_done_survey_starts_over_with_a_new_link():
    svc = college(2, answered=0)
    start(svc, 1)
    svc.save_progress(token(svc, 1), {"answers": []})
    svc.student_action("w", 1, "new_link")
    row = svc._student(1)
    assert row["stage"] == "invited" and row["progress"] is None and row["pin"] is None
    assert start(svc, 1, "9999")


def test_an_opted_out_student_who_is_reopened_agrees_again():
    svc = college(2, answered=0)
    start(svc, 1)
    svc.consent(token(svc, 1), False, None)
    svc.student_action("w", 1, "reopen")
    refused(409, svc.save_progress, token(svc, 1), {"answers": []})
    assert svc.student_state(token(svc, 1))["stage"] == "invited"


def test_guessing_a_pin_soon_costs_a_day_a_try_and_survives_a_restart(monkeypatch):
    import trach.product.service as mod
    clock = [1e9]
    monkeypatch.setattr(mod.time, "time", lambda: clock[0])
    svc = college(2, answered=0)
    key = start(svc, 1)
    t, tries = token(svc, 1), 0
    for _ in range(14 * 24):                # two weeks, trying every hour
        try:
            assert svc.unlock(t, "0000") is None
            tries += 1
        except ApiError as e:
            assert e.status == 429
        svc = Service(svc.s)
        clock[0] += 3600
    assert tries < 30
    svc.guard(t, key)                       # the student's own phone was never locked out
    clock[0] += 86400
    assert svc.unlock(t, "4821") and svc.unlock(t, "4821")


def test_a_pin_is_four_digits():
    svc = college(2, answered=0)
    for bad in (None, "", "12", "12345", "abcd", "１２３４", ["1234"], True):
        refused(400, svc.begin, token(svc, 1), True, bad)
    assert svc._student(1)["stage"] == "invited"
    assert svc.begin(token(svc, 1), True, 1234)[1]


# ---------------------------------------------------------------- tampering

def log(svc, sid=1):
    r = svc.s.one("SELECT seed, progress FROM students WHERE id = ?", sid)
    return r["seed"], json.loads(r["progress"])["answers"]


def test_submitted_answers_are_replayed_and_give_the_same_record():
    svc = college(2)
    seed, answers = log(svc)
    before = json.loads(svc._student(1)["record"])
    svc.set_pin(token(svc, 1), "4821")
    svc.student_action("w", 1, "reopen")
    p = json.loads(svc._student(1)["progress"])
    out = svc.submit(token(svc, 1), p | {"record": {"traits": [9, 9, 9]}, "stage": "x"})
    after = json.loads(svc._student(1)["record"])
    assert out["report"] == after.pop("report") and after == before


def test_tampered_logs_are_refused():
    svc = college(2)
    seed, good = log(svc)
    replay(seed, good)
    rng = np.random.default_rng(0)
    junk = [None, True, -1, 99, 1e400, float("nan"), "x", [], {}, [[]], [1, 2, 3], ["a", "a"], 10**30, {"a": 1}]
    for bad in ("x", None, {}, 5, [1], [[1]], [["beh:guests"]], good[1:], good * 9, [[["x"], 1]], good[:3] + good[:3][::-1] * 80):
        with pytest.raises(ApiError):
            replay(seed, bad)
    for _ in range(300):                    # one answer replaced: refused, or as valid as any other
        bad = [list(x) for x in good]
        bad[rng.integers(len(bad))][1] = junk[rng.integers(len(junk))]
        try:
            s = replay(seed, bad)
            if s.complete:
                s.responses()
        except ApiError as e:
            assert e.status == 400
    with pytest.raises(ApiError):
        replay(seed + 1, good)              # someone else's answers


def test_impossible_picks_are_refused():
    svc = college(2, answered=0)
    start(svc, 1)
    for bad in ({"cards": {"nope": 1}}, {"cards": {"steer1": 4}}, {"cards": {"steer1": True}}, {"cards": []}, {"quests": [["R", "R"]]},
                {"quests": [[["R"]]]}, {"ms": [float("nan")]}, {"ms": ["1"]}, {"ms": [True]}, {"ms": [1] * 99}, {"answers": None}):
        refused(400, svc.save_progress, token(svc, 1), {"answers": []} | bad)


# ---------------------------------------------------------------- erasing

def test_erasing_leaves_no_trace_on_disk(tmp_path):
    db = tmp_path / "e.db"
    svc = college(6, path=db)
    easy(svc)
    for i in range(1, 7):
        record(svc, i, flags=["CANARYFLAG"], behaviour=[3] + [0] * 6 + [2, 0], flex=[1] + [0] * 6 + [2, 0], acc=[1, 4, 4, 4, 4, 4, 3, 4, 3])
    svc.match("w", 1), svc.approve("w", 1), svc.publish("w", 1)
    svc.checkin(token(svc, 1), {"feeling": "bad", "want": "move", "seen": {}})
    svc.ask_help(token(svc, 1), "CANARYHELP", False)
    disk = lambda: b"".join(f.read_bytes() for f in tmp_path.iterdir())  # noqa: E731
    assert b"CANARYFLAG" in disk() and b"You said you could" in disk()
    refused(400, svc.erase_answers, "w", "erase")
    svc.erase_answers("w", "ERASE")
    left = disk()
    for x in (b"CANARYFLAG", b"CANARYHELP", b"You said you could", b'"feeling"', b'"behaviour"', b'"cards"'):
        assert x not in left, x
    assert len(svc.rooms_csv(1).splitlines()) == 7, "the room list stays"
    state = svc.student_state(token(svc, 1))
    assert state["room"]["number"] and "report" not in state


def test_erasing_one_student_takes_their_promises_and_interests_too(tmp_path):
    svc = college(2, path=tmp_path / "o.db")
    easy(svc)
    record(svc, 1, behaviour=[3] + [0] * 6 + [2, 0], flex=[1] + [0] * 6 + [2, 0], flags=["CANARYONE"], interests=3)
    record(svc, 2, acc=[1, 4, 4, 4, 4, 4, 3, 4, 3], interests=3)
    svc.match("w", 1), svc.approve("w", 1), svc.publish("w", 1)
    assert svc.student_state(token(svc, 1))["room"]["promises"] and svc.student_state(token(svc, 1))["room"]["shared"]
    svc.student_action("w", 1, "erase")
    for i in (1, 2):
        room = svc.student_state(token(svc, i))["room"]
        assert room["shared"] == [] and room["number"]
    assert svc.student_state(token(svc, 1))["room"]["promises"] == []
    assert b"CANARYONE" not in b"".join(f.read_bytes() for f in tmp_path.iterdir())
    svc.after(1), svc.swaps(1), svc.room(1, "A-101")


def test_spreadsheets_get_no_formulas():
    out = csv_text([("=1+1", "+x", "-x", "@x", "\tx", "ok")])
    assert out.strip() == "'=1+1,'+x,'-x,'@x,'\tx,ok"
    svc = college(2, answered=0)
    svc.import_students("w", "roll,name\nR000,=HYPERLINK(1)", "Asha")
    assert ",'=HYPERLINK(1)," in svc.links_csv("http://x")


def test_first_names_skip_initials():
    assert [pages.first_name(n) for n in ("S. Karthik", "K Meera Rao", "Asha Rao", "S.", "")] == ["Karthik", "Meera", "Asha", "S.", ""]


def test_rules_that_can_only_be_one_students_limits_are_not_shown_to_staff():
    svc = college(2, answered=1)
    record(svc, 1, behaviour=[0] * 7 + [2, 0], flex=[0] * 7 + [2, 0], pref=[0] * 9, acc=[0, 4, 4, 4, 4, 4, 3, 4, 3])
    svc.match("w", 1)
    assert not {"rules", "talk", "why"} & set(svc.room(1, "A-101"))
    svc.approve("w", 1), svc.publish("w", 1)
    assert svc.student_state(token(svc, 2))["room"]["rules"]
    svc.checkin(token(svc, 2), {"feeling": "bumpy", "want": "rules", "seen": {}})
    for c in svc.after(1)["rooms"][0]["changes"]:
        assert c == {"label": "House rules", "old": "Shown to the roommates only", "new": "An update is ready"}


def test_swapping_two_roommates_says_nothing_about_whether_they_fit():
    """They have no new room, so a warden learns only that they already share one."""
    clash = f"A-101: {TOPICS[0].label} goes past a limit"
    same = pages.neutral_reasons(["both students are already in the same room", clash], {})
    assert same == ["Both students are already in the same room"]
    assert pages.neutral_reasons([clash], {}) == ["No set of house rules would work for everyone in the new room"]
