"""The college's whole journey on small fictional hostels: import, match, publish, check in, swap."""
import json
import threading
import time
from datetime import date, timedelta

import numpy as np
import pytest

from trach.api import ApiError
from trach.persona.content import CARDS
from trach.product import demo
from trach.product.service import Service
from trach.product.store import Store
from trach.synth import make_cohort


def college(n=12, beds=2, rooms=None, answered=None, path=":memory:", seed=3):
    """One hostel of ``n`` fictional students, the first ``answered`` of whom sent the survey."""
    svc = Service(Store(str(path)))
    svc.save_settings("w", {"stage": "open", "move_in": (date.today() - timedelta(days=21)).isoformat()})
    svc.import_students("w", "roll,name\n" + "\n".join(f"R{i:03d},Name{i} Test" for i in range(n)), "Asha")
    if rooms != 0:
        svc.make_rooms("w", 1, "A-", 101, rooms or -(-n // beds), beds)
    fill(svc, 1, n if answered is None else answered, seed)
    return svc


def fill(svc, hid, answered, seed=3):
    rng, rows = np.random.default_rng(seed), svc.s.all("SELECT id FROM students WHERE hostel_id = ? ORDER BY id", hid)
    truth = make_cohort(max(2, len(rows)), seed, unknown_rate=0.0)
    with svc.s.tx():
        for row, st in enumerate(rows[:answered]):
            log, rec = demo.answer_survey(truth, row, 1000 + row, rng)
            svc.s.run("UPDATE students SET seed = ?, stage = 'submitted', consent = '{}', progress = ?, record = ? WHERE id = ?",
                      1000 + row, json.dumps({"answers": log, **rec["deck"], "versions": rec["versions"]}), json.dumps(rec), st["id"])


def record(svc, sid, **responses):
    """Overwrite parts of one student's stored answers."""
    rec = json.loads(svc.s.one("SELECT record FROM students WHERE id = ?", sid)["record"])
    rec["responses"].update(responses)
    svc.s.run("UPDATE students SET record = ? WHERE id = ?", json.dumps(rec), sid)


def easy(svc):
    """Everyone quiet and unbothered: any two can share."""
    for r in svc.s.all("SELECT id FROM students"):
        record(svc, r["id"], behaviour=[0] * 7 + [2, 0], flex=[0] * 7 + [2, 0], pref=[1] * 7 + [0, 1], acc=[4, 4, 4, 4, 4, 4, 3, 4, 3])


def token(svc, sid):
    return svc.s.one("SELECT token FROM students WHERE id = ?", sid)["token"]


def published(n=12, **kw):
    svc = college(n, **kw)
    easy(svc)
    svc.match("w", 1)
    svc.approve("w", 1)
    svc.publish("w", 1)
    return svc


def refused(status, f, *a, **k):
    with pytest.raises(ApiError) as e:
        f(*a, **k)
    assert e.value.status == status, e.value.message
    return e.value.message


def wait(svc, hid=1):
    end = time.time() + 30
    while svc._jobs[hid]["running"] and time.time() < end:
        time.sleep(.01)
    return svc._jobs[hid]


# ---------------------------------------------------------------- the whole journey

def test_from_import_to_swap():
    svc = published(8)
    rooms = svc.draft(1)["rooms"]
    assert len(rooms) == 4 and all(len(r["members"]) == 2 for r in rooms)
    for r in rooms:
        for m in r["members"]:
            assert svc.student_state(token(svc, m["id"]))["room"]["number"] == r["room"]
    a, b = rooms[0]["members"][0]["id"], rooms[1]["members"][0]["id"]
    # a can't sleep with the light on, b can't stand clutter, and each has got the wrong roommate.
    record(svc, a, pref=[0, 4, 4, 4, 4, 4, 3, 0, 3], acc=[1, 4, 4, 4, 4, 4, 3, 4, 3])
    record(svc, b, pref=[4, 4, 4, 4, 0, 4, 3, 0, 3], acc=[4, 4, 4, 4, 1, 4, 3, 4, 3])
    for who, topic in ((a, "late_activity"), (b, "clutter")):
        svc.agree(token(svc, who))
        svc.checkin(token(svc, who), {"feeling": "bad", "want": "move", "seen": {topic: 4}})
    after = svc.after(1)
    assert {m["id"] for m in after["movers"]} == {a, b}
    assert "What's happening doesn't fit someone's limit" in after["rooms"][0]["attention"]
    offers = svc.swaps(1)["swaps"]
    assert len(offers) == 1 and {m["roll"] for m in offers[0]["moves"]} == {f"R{x - 1:03d}" for x in (a, b)}
    refused(409, svc.apply_swap, "w", 1, [{"roll": "R000", "to": "nowhere"}])
    refused(409, svc.apply_swap, "w", 1, ["x", None, 3])
    svc.apply_swap("w", 1, offers[0]["moves"])
    for m in offers[0]["moves"]:
        who = svc.s.one("SELECT id, token FROM students WHERE roll = ?", m["roll"])
        room = svc.student_state(who["token"])["room"]
        assert room["number"] == m["to"] and room["version"] == 2
        assert not room["agreed"], "nobody has agreed to the new room's rules yet"
        assert f"{m['to']},{m['roll']}," in svc.rooms_csv(1)
    svc._hostels.clear()                    # as after a restart
    assert all(f"{m['to']},{m['roll']}," in svc.rooms_csv(1) for m in offers[0]["moves"])


def test_a_mover_has_not_agreed_to_the_new_rooms_rules():
    svc = published(4)
    eng, by_id, _ = svc._engine(1)
    e = next(iter(eng.entries.values()))
    who = svc.draft(1)["rooms"][0]["members"][0]["id"]
    with svc.s.tx():
        svc.s.run("INSERT INTO agreed VALUES (?, 2, 'x')", who)       # version 2 of some other room
        svc._write_room(1, eng.scorer, e.key, e.group, by_id, eng, 2)
    assert not svc.student_state(token(svc, who))["room"]["agreed"]


def test_the_check_in_asks_about_the_room_and_staff_hear_what_not_who():
    svc = published(4)
    asks = svc.student_state(token(svc, 1))["room"]["checkin"]["asks"]
    assert [a["key"] for a in asks] == ["listen", "smells"] and all(len(a["options"]) == 3 for a in asks)
    ok = {"feeling": "fine", "want": "nothing", "seen": {}}
    for bad in ({"smells": 3}, {"smells": -1}, {"smells": True}, {"smells": None}, {"smoking": 1}, [], "x"):
        refused(400, svc.checkin, token(svc, 1), ok | {"asks": bad})
    svc.checkin(token(svc, 1), ok | {"asks": {"smells": 2, "listen": 1}})
    room = next(r for r in svc.after(1)["rooms"] if "Name0 Test" in r["members"])
    assert room["attention"] == ["Smells in the room came up"]
    svc.checkin(token(svc, 2), ok)          # an older page sends no such answers
    assert svc.student_state(token(svc, 1))["room"]["checkin"]["asks"] == []


def test_a_room_of_three_is_not_called_you_two():
    svc = college(3, beds=3, rooms=1)
    easy(svc)
    svc.match("w", 1), svc.approve("w", 1), svc.publish("w", 1)
    assert "you all" in svc.student_state(token(svc, 1))["room"]["checkin"]["asks"][0]["question"]


def test_one_food_rule_for_the_whole_college_reaches_every_student():
    svc = college(2, answered=0)
    assert svc.student_state(token(svc, 1))["food_rule"] == ""
    svc.save_settings("w", {"food_rule": "  No cooked food\nin rooms. "})
    for i in (1, 2):
        state = svc.student_state(token(svc, i))
        assert state["food_rule"] == "No cooked food in rooms." and svc.settings()["contact"] in state["office_note"]
    refused(400, svc.save_settings, "w", {"food_rule": "x" * 201})
    assert svc.save_settings("w", {"food_rule": ""})["food_rule"] == ""


def test_how_sociable_and_how_direct_come_from_the_deck():
    from trach.persona.content import TRAIT_KEYS
    from trach.persona.score import DeckResult
    from trach.product.service import replay, responses_dict
    svc = college(2)
    seed, p = (lambda r: (r["seed"], json.loads(r["progress"])))(svc.s.one("SELECT seed, progress FROM students WHERE id = 1"))
    r = replay(seed, p["answers"]).responses()
    deck = lambda x: DeckResult({k: x for k in TRAIT_KEYS}, {}, 1.0, 26)  # noqa: E731
    got = [(d["sociability"], d["conflict_style"]) for d in (responses_dict(r, deck(x)) for x in (-1, 0, 1))]
    assert got == [(0, 2), (2, 1), (4, 0)]


# ---------------------------------------------------------------- awkward hostels

def test_odd_number_leaves_one_with_a_plain_reason_and_a_three_bed_room_fixes_it():
    svc = college(7, rooms=3)
    easy(svc)
    d = svc.match("w", 1)
    assert len(d["unplaced"]) == 1 and "odd" in d["unplaced"][0]["reason"]
    svc.import_rooms("w", 1, "room,beds\n1,2\n2,2\n3,3")
    assert svc.match("w", 1)["unplaced"] == []


@pytest.mark.parametrize("n,rooms", [(2, 1), (4, 2), (5, 2), (7, 3), (9, 3)])
def test_three_bed_hostels_place_everyone_when_there_are_beds(n, rooms):
    svc = college(n, beds=3, rooms=rooms)
    easy(svc)
    d = svc.match("w", 1)
    assert d["unplaced"] == [] and all(2 <= len(r["members"]) <= 3 for r in d["rooms"])
    assert svc.approve("w", 1)["approved"]
    svc.unapprove("w", 1)
    d = svc.match("w", 1, keep_locked=True)
    assert d["unplaced"] == []


def test_more_students_than_beds_fills_every_bed():
    svc = college(10, rooms=3)
    easy(svc)
    d = svc.match("w", 1)
    assert sum(len(r["members"]) for r in d["rooms"]) == 6 and len(d["unplaced"]) == 4
    assert all("beds" in u["reason"] for u in d["unplaced"])


def test_empty_hostel_single_student_and_no_rooms_are_refused_not_crashed():
    svc = Service(Store())
    svc.import_students("w", "roll,name,hostel\nA1,Solo One,Tiny")
    assert not svc.draft(1)["ready"]
    refused(409, svc.match, "w", 1)
    svc.make_rooms("w", 1, "", 1, 2)
    refused(409, svc.match, "w", 1)
    svc.student_action("w", 1, "remove")
    refused(409, svc.match, "w", 1)
    refused(409, svc.approve, "w", 1)
    refused(404, svc.draft, 99)
    assert svc.overview()["hostels"][0]["students"] == 0


def test_a_hostel_where_nobody_answered_still_gets_rooms():
    svc = college(8, answered=0)
    d = svc.match("w", 1)
    assert not d["unplaced"] and all("Based on few answers" in r["attention"] for r in d["rooms"])
    svc.approve("w", 1)
    svc.publish("w", 1)
    assert svc.student_state(token(svc, 1))["room"]["roommates"]


def test_a_room_where_nobody_answered_gets_no_invented_house_rules():
    svc, hid = college(4, answered=0), 1
    d = svc.match("w", hid)
    assert d["rooms"] and all(svc.room(hid, r["room"])["rules"] == [] for r in d["rooms"])


def test_when_no_two_students_can_share_nobody_is_forced_together():
    svc = college(4)
    for i in range(1, 5):                   # each up late, none can take it from another
        record(svc, i, behaviour=[4] + [0] * 8, flex=[4] + [0] * 8, pref=[0] * 9, acc=[0, 4, 4, 4, 4, 4, 3, 4, 3])
    d = svc.match("w", 1)
    assert d["rooms"] == [] and len(d["unplaced"]) == 4


def test_importing_the_same_list_again_changes_nobodys_link_or_answers():
    svc = college(4)
    before = [tuple(r) for r in svc.s.all("SELECT id, token, stage, record, seed FROM students ORDER BY id")]
    out = svc.import_students("w", "Roll No,Student Name\n" + "\n".join(f"r{i:03d},Name{i} Test" for i in range(4)), "asha")
    assert out == {"added": 0, "updated": 4}
    assert before == [tuple(r) for r in svc.s.all("SELECT id, token, stage, record, seed FROM students ORDER BY id")]


def test_a_bad_row_imports_nothing():
    svc = college(2)
    refused(400, svc.import_students, "w", "roll,name,hostel\nOK1,Fine One,New\n=1+1,Bad,New")
    refused(400, svc.import_students, "w", 'roll,name\nA1,"' + "x" * 200_000 + '"', "New")
    assert svc.overview()["hostels"][0]["students"] == 2 and len(svc.overview()["hostels"]) == 1


# ---------------------------------------------------------------- things change after a draft

def test_a_removed_student_leaves_the_draft_and_their_place_is_not_inherited():
    svc = college(6)
    easy(svc)
    d = svc.match("w", 1)
    room = next(r for r in d["rooms"] if 6 in [m["id"] for m in r["members"]])
    svc.lock("w", 1, room["room"], True)
    svc.student_action("w", 6, "remove")
    d = svc.draft(1)
    assert d["stale"] and 6 not in [m["id"] for r in d["rooms"] for m in r["members"]]
    refused(409, svc.approve, "w", 1)
    svc.import_students("w", "roll,name\nNEW1,New Person", "Asha")
    assert "NEW1" not in [m["roll"] for r in svc.draft(1)["rooms"] for m in r["members"]]
    assert svc.match("w", 1, keep_locked=True)["unplaced"] == []


def test_new_answers_after_approval_block_publication():
    svc = college(6)
    easy(svc)
    svc.match("w", 1)
    svc.approve("w", 1)
    record(svc, 1, weight=[4, 4] + [1] * 7)
    refused(409, svc.publish, "w", 1)


def test_a_match_that_keeps_locked_rooms_copes_with_a_new_room_list():
    svc = college(8)
    easy(svc)
    d = svc.match("w", 1)
    kept = d["rooms"][0]
    for r in d["rooms"][:2]:
        svc.lock("w", 1, r["room"], True)
    svc.import_rooms("w", 1, f"room\n{kept['room']}\nB-1\nB-2\nB-3")
    d = svc.match("w", 1, keep_locked=True)
    assert {r["room"] for r in d["rooms"]} == {kept["room"], "B-1", "B-2", "B-3"}
    same = next(r for r in d["rooms"] if r["room"] == kept["room"])
    assert same["locked"] and same["members"] == kept["members"]
    assert svc.approve("w", 1)["approved"]


def test_publishing_freezes_lists_rooms_answers_and_the_survey():
    svc = published(6, answered=6)
    t = token(svc, 1)
    svc.s.run("UPDATE students SET stage = 'started' WHERE id = 1")
    for f, *a in ((svc.import_students, "w", "roll,name\nZ1,Late One", "Asha"), (svc.make_rooms, "w", 1, "", 1, 3),
                  (svc.student_action, "w", 2, "remove"), (svc.student_action, "w", 2, "reopen"), (svc.match, "w", 1),
                  (svc.start_match, "w", 1), (svc.publish, "w", 1), (svc.unapprove, "w", 1), (svc.lock, "w", 1, "A-101", True),
                  (svc.check_edit, 1, ["swap", 1, 2]), (svc.apply_edit, "w", 1, ["swap", 1, 2], "other"),
                  (svc.save_progress, t, {}), (svc.submit, t, {}), (svc.consent, t, True, True)):
        refused(409, f, *a)
    assert svc.student_state(t)["survey"] == "closed" and svc.student_state(t)["room"]


# ---------------------------------------------------------------- two at once, and restarts

def slow_run(monkeypatch, started, go):
    from trach.api import Hostel
    real = Hostel.run

    def run(self, mode="automatic"):
        started.set()
        assert go.wait(20)
        return real(self, mode)
    monkeypatch.setattr(Hostel, "run", run)


def test_students_save_and_wardens_look_while_a_match_runs(monkeypatch):
    svc = college(8)
    easy(svc)
    old = svc.match("w", 1)
    started, go = threading.Event(), threading.Event()
    slow_run(monkeypatch, started, go)
    svc.start_match("w", 1)
    assert started.wait(10)
    try:
        assert svc.draft(1)["running"]
        refused(409, svc.start_match, "w", 1)
        for f, *a in ((svc.apply_edit, "w", 1, ["swap", 1, 2], "other"), (svc.approve, "w", 1), (svc.publish, "w", 1),
                      (svc.lock, "w", 1, "A-101", True), (svc.rooms_csv, 1)):
            refused(409, f, *a)
        assert svc.room(1, "A-101")["members"] == old["rooms"][0]["members"]
        record(svc, 1, weight=[4, 4] + [1] * 7)               # an answer arrives meanwhile
    finally:
        go.set()
    assert wait(svc) == {"running": False, "error": None}
    assert svc.draft(1)["stale"], "the draft doesn't know the newest answer"
    refused(409, svc.approve, "w", 1)


def test_answers_erased_during_a_match_do_not_come_back(monkeypatch):
    svc = college(6)
    started, go = threading.Event(), threading.Event()
    slow_run(monkeypatch, started, go)
    svc.start_match("w", 1)
    assert started.wait(10)
    svc.erase_answers("w", "ERASE")
    go.set()
    assert "wasn't kept" in wait(svc)["error"]
    assert not svc.draft(1)["ready"]


def test_a_failed_match_keeps_the_last_draft_and_logs_no_details(monkeypatch, capsys):
    from trach.api import Hostel
    svc = college(6)
    easy(svc)
    old = svc.match("w", 1)["rooms"]

    def boom(self, mode="automatic"):
        self.entries.clear()
        raise KeyError("#3 acc=[0, 1]")
    monkeypatch.setattr(Hostel, "run", boom)
    svc.start_match("w", 1)
    assert "unchanged" in wait(svc)["error"]
    assert svc.draft(1)["rooms"] == old and "acc" not in json.dumps(svc.events())
    assert "KeyError" in capsys.readouterr().err


def test_a_slow_reader_never_brings_back_an_older_draft():
    svc = college(8)
    easy(svc)
    svc.match("w", 1)
    d = svc.draft(1)["rooms"]
    a, b = d[0]["members"][0]["id"], d[1]["members"][0]["id"]
    stale = svc._hostels[1]
    text = svc._hostel(1)["draft"]
    svc.apply_edit("w", 1, ["swap", a, b], "other")
    from trach.api import Hostel
    old = Hostel(cohort=stale[2].cohort, rooms=stale[2].rooms, cfg=stale[2].cfg)
    old.restore(json.loads(text))
    svc._hostels[1] = (stale[0], text, old)             # what a reader that started earlier would leave
    assert a in [m["id"] for m in svc.draft(1)["rooms"][1]["members"]]


def test_two_wardens_editing_at_once_lose_nothing():
    svc = college(16)
    easy(svc)
    d = svc.match("w", 1)
    ids = [r["members"][0]["id"] for r in d["rooms"]]
    errors = []

    def go(a, b):
        try:
            svc.apply_edit("w", 1, ["swap", a, b], "other")
        except Exception as e:  # noqa: BLE001
            errors.append(e)
    ts = [threading.Thread(target=go, args=(ids[k], ids[k + 1])) for k in range(0, 8, 2)]
    [t.start() for t in ts]
    [svc.draft(1) for _ in range(5)]
    [t.join() for t in ts]
    svc._hostels.clear()
    now = [{m["id"] for m in r["members"]} for r in svc.draft(1)["rooms"]]
    assert not errors and all(ids[k ^ 1] in now[k] for k in range(8))
    refused(409, svc.apply_edit, "w", 1, ["swap", ids[0], ids[1]], "other", "", d["version"])       # an old screen


def test_a_restart_finds_everything_where_it_was(tmp_path):
    db = tmp_path / "t.db"
    svc = college(8, path=db)
    easy(svc)
    svc.match("w", 1)
    svc.approve("w", 1)
    before = svc.draft(1)
    svc.s.db.execute("BEGIN")
    svc.s.db.execute("DELETE FROM students")            # killed halfway through a write
    svc.s.db.close()
    again = Service(Store(str(db)))
    assert again.draft(1) == before
    assert again.publish("w", 1)["published_at"]
    assert (db.stat().st_mode & 0o077) == 0, "answers are readable by this user only"


def test_a_failed_commit_does_not_jam_the_database():
    s = Store()
    with pytest.raises(ZeroDivisionError):
        with s.tx():
            s.put("a", 1)
            1 / 0
    with s.tx():
        s.put("b", 2)
    assert s.get("a") is None and s.get("b") == 2


def test_changed_questions_never_lock_a_student_out_or_change_their_report():
    svc = college(4)
    svc.match("w", 1); svc.approve("w", 1); svc.publish("w", 1)
    t = token(svc, 1)
    rec = json.loads(svc._student(1)["record"])
    old = rec | {"versions": ["1.2.0", "1.1.0"], "deck": rec["deck"] | {"cards": {"curio1": 2}}}
    given = svc.student_state(t)["report"]
    for kept, expected in ((old | {"report": given}, given), (old, None)):
        svc.s.run("UPDATE students SET record = ? WHERE id = 1", json.dumps(kept))
        state = svc.student_state(t)
        assert state.get("report") == expected and state["room"]


def test_answers_to_older_questions_are_not_carried_on():
    svc = college(2, answered=0)
    t = token(svc, 1)
    svc.consent(t, True, True)
    svc.save_progress(t, {"answers": [], "cards": {CARDS[0].id: 1}})
    p = json.loads(svc._student(1)["progress"])
    assert svc.student_state(t)["progress"]["cards"] == {CARDS[0].id: 1}
    svc.s.run("UPDATE students SET progress = ? WHERE id = 1", json.dumps(p | {"versions": ["1.2.0", "1.1.0"]}))
    assert svc.student_state(t)["progress"] is None


def test_older_databases_gain_the_new_columns(tmp_path):
    svc = college(2, path=tmp_path / "o.db")
    svc.s.db.execute("ALTER TABLE students DROP COLUMN pin_fails")
    svc.s.db.execute("ALTER TABLE students DROP COLUMN pin_wait")
    svc.s.db.close()
    assert Store(str(tmp_path / "o.db")).one("SELECT pin_fails + pin_wait n FROM students")["n"] == 0


# ---------------------------------------------------------------- check-in and help

def test_a_check_in_is_once_and_only_from_two_weeks_in():
    svc = published(4)
    t = token(svc, 1)
    ok = {"feeling": "fine", "want": "nothing", "seen": {}}
    svc.save_settings("w", {"move_in": date.today().isoformat()})
    refused(409, svc.checkin, t, ok)
    svc.save_settings("w", {"move_in": (date.today() - timedelta(days=14)).isoformat()})
    for bad in ({}, ok | {"seen": {"fan_ac": 1}}, ok | {"seen": {"guests": 9}}, ok | {"seen": []}, ok | {"feeling": ["fine"]}):
        refused(400, svc.checkin, t, bad)
    svc.checkin(t, ok)
    refused(409, svc.checkin, t, ok)


def test_an_updated_house_rule_needs_both_to_agree_again():
    svc = published(4)
    m = [x["id"] for x in svc.draft(1)["rooms"][0]["members"]]
    [svc.agree(token(svc, i)) for i in m]
    assert svc.student_state(token(svc, m[0]))["room"]["all_agreed"]
    svc.new_rules("w", 1, "A-101")
    r = svc.student_state(token(svc, m[0]))["room"]
    assert r["version"] == 2 and not r["agreed"]


def test_help_messages_reach_the_office_and_cannot_pile_up():
    svc = college(2)
    t = token(svc, 1)
    for k in range(5):
        svc.ask_help(t, f"message {k}", k == 3)
    refused(409, svc.ask_help, t, "one more", False)
    helps = svc.after(1)["help"]
    assert helps[0]["urgent"] and len(helps) == 5
    svc.help_done("w", helps[0]["id"])
    refused(404, svc.help_done, "w", helps[0]["id"])
