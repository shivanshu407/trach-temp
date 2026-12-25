"""A fictional college: 1,000 first-years in two hostels, answered by simulated students.

Every student goes through the real survey session and the real deck, with the noise model of
``instrument.respondent``. Nothing here is a real person or evidence about real students.
"""
from __future__ import annotations

import json
from datetime import date, timedelta

import numpy as np

from ..instrument.adaptive import Session
from ..instrument.respondent import REALISTIC, SimulatedRespondent
from ..persona import score_deck
from ..persona.content import CARDS, DECK_VERSION, QUEST_PICKS, QUESTS, TRAIT_KEYS, TYPES
from ..synth import make_cohort
from ..instrument.items import INSTRUMENT_VERSION
from .service import Service, responses_dict
from .store import now

HER = ("Aadhya Ananya Diya Ishita Kavya Meera Nandini Pooja Riya Sneha Tanvi Zoya Aisha Bhavna Charu Divya Fatima Gauri "
       "Harini Jaspreet Keerthi Lakshmi Mahima Navya Pallavi Rashi Sakshi Trisha Vaishnavi Yamini Anjali Swara").split()
HIM = ("Aarav Aditya Arjun Dev Farhan Gautam Harsh Ishaan Karan Kabir Manav Nikhil Omkar Pranav Rahul Rohan Sahil Tushar "
       "Varun Yash Aman Bharat Chirag Dhruv Imran Joseph Kunal Lokesh Mohit Naveen Siddharth Vikram").split()
LAST = ("Sharma Verma Iyer Nair Reddy Rao Patel Shah Singh Kaur Khan Das Ghosh Bose Joshi Kulkarni Menon Pillai Gupta "
        "Mehta Naidu Chauhan Yadav Mishra Thomas Fernandes Ansari Banerjee Saxena Desai Hegde Bhat").split()
HOSTELS = (("Godavari Hostel", HER, 480, "G-"), ("Narmada Hostel", HIM, 520, "N-"))


def _deck(rng, traits: dict[str, float]) -> dict:
    cards = {}
    for c in CARDS:
        x = traits[c.trait] * (1 if c.plus_side == "right" else -1) + rng.normal(0, .35)
        cards[c.id] = int(np.digitize(x, (-.45, 0, .45)))
    liking = rng.normal(0, 1, len(TYPES))
    quests = [[TYPES[i] for i in np.argsort(-(liking + rng.gumbel(0, .5, len(TYPES))))[:QUEST_PICKS]] for _ in QUESTS]
    return {"cards": cards, "quests": quests, "ms": [int(x) for x in rng.integers(1800, 7000, len(CARDS))]}


def answer_survey(truth, row: int, seed: int, rng) -> tuple[list, dict]:
    """(answer log, record) of one simulated student."""
    resp = SimulatedRespondent(truth, row, REALISTIC, seed)
    s = Session(seed=seed)
    while (item := s.next_item()) is not None:
        s.answer(item.id, resp.respond(item))
    tr = dict(zip(TRAIT_KEYS, (*truth.traits[row].astype(float), float(truth.sociability[row]) / 2 - 1, *rng.uniform(-1, 1, 2))))
    deck = _deck(rng, tr)
    scored = score_deck(**deck)
    return [[i, list(v) if isinstance(v, tuple) else v] for i, v in s.log], {
        "responses": responses_dict(s.responses(), scored), "deck": deck,
        "traits": scored.match_row().round(4).tolist(), "versions": [INSTRUMENT_VERSION, DECK_VERSION]}


def fill(svc: Service, scale: float = 1.0, seed: int = 11, after: bool = True) -> dict:
    """Load the fictional college. With ``after``, the second hostel is matched, published and
    three weeks into the semester; the first is waiting for its first match."""
    rng = np.random.default_rng(seed)
    st = svc.s
    links = {}
    today = date.today()
    svc.save_settings("demo", {"college": "Sahyadri Institute (fictional)", "contact": "the warden's office, Block A",
                               "food_rule": "Dry snacks are fine in rooms. Cooked food stays in the mess.",
                               "stage": "open", "closes": (today + timedelta(days=5)).isoformat(),
                               "rooms_out": today.isoformat(), "move_in": (today - timedelta(days=21)).isoformat()})
    for h, (hostel, names, n, prefix) in enumerate(HOSTELS):
        n = max(8, int(n * scale) // 2 * 2)
        rows = [f"27{'GN'[h]}{i + 1:04d},{names[rng.integers(len(names))]} {LAST[rng.integers(len(LAST))]},{hostel}" for i in range(n)]
        svc.import_students("demo", "roll,name,hostel\n" + "\n".join(rows))
        hid = st.one("SELECT id FROM hostels WHERE name = ?", hostel)["id"]
        svc.make_rooms("demo", hid, prefix, 101, n // 2, 2)
        truth = make_cohort(n, seed + h, unknown_rate=0.0)
        truth.interests = (truth.interests | (rng.integers(0, 64, n).astype(np.uint16)
                                              & rng.integers(0, 64, n).astype(np.uint16)) << 10).astype(np.uint16)
        with st.tx():
            for row, s in enumerate(st.all("SELECT id, seed, token FROM students WHERE hostel_id = ? ORDER BY id", hid)):
                u = rng.random()
                if row and u > .97:                     # hasn't opened the link, or said no thanks
                    if u > .985:
                        st.run("UPDATE students SET stage = 'opted_out' WHERE id = ?", s["id"])
                    continue
                log, rec = answer_survey(truth, row, s["seed"], rng)
                minor = row and rng.random() < .15
                st.run("UPDATE students SET stage = 'submitted', guardian = ?, consent = ?, progress = ?, record = ?, "
                       "submitted_at = ? WHERE id = ?", ("pending" if rng.random() < .1 else "confirmed") if minor else "not_needed",
                       json.dumps({"at": now(), "version": "1", "adult": not minor}),
                       json.dumps({"answers": log, **rec["deck"], "versions": rec["versions"]}), json.dumps(rec), now(), s["id"])
        links[hostel] = hid
        if h == 1 and after:
            svc.match("demo", hid)
            svc.approve("demo", hid)
            svc.publish("demo", hid)
            _three_weeks_later(svc, hid, truth, rng)
    with st.tx():                                       # one untouched student to try the survey as
        st.run("UPDATE students SET stage='invited', record=NULL, progress=NULL, consent=NULL, guardian='not_needed' "
               "WHERE id = (SELECT MIN(id) FROM students)")
    links["survey"] = st.one("SELECT token FROM students WHERE id = (SELECT MIN(id) FROM students)")["token"]
    svc.try_link = links["survey"]
    pub = st.one("SELECT token FROM students WHERE stage = 'submitted' AND id NOT IN (SELECT student_id FROM checkins) "
                 "AND hostel_id = ? ORDER BY id LIMIT 1", links[HOSTELS[1][0]])
    links["room"] = pub["token"] if pub else None
    return links


def _three_weeks_later(svc: Service, hid: int, truth, rng) -> None:
    """Check-ins from most students: they report the roommate's true habits, not the stated ones."""
    from ..model import N_LEVELS, TOPIC_INDEX
    ids = [r["id"] for r in svc.s.all("SELECT id FROM students WHERE hostel_id = ? ORDER BY id", hid)]
    row = {i: k for k, i in enumerate(ids)}
    for r in svc.s.all("SELECT members FROM published WHERE hostel_id = ?", hid):
        m = json.loads(r["members"])
        for who, about in (m, m[::-1]):
            st = svc.s.one("SELECT * FROM students WHERE id = ?", who)
            if rng.random() < .9:
                svc.agree(st["token"])
            if rng.random() > .78:
                continue
            topics = [x["topic"] for x in svc.student_state(st["token"])["room"]["checkin"]["topics"]]
            seen, over = {}, 0
            for k in topics:
                t = TOPIC_INDEX[k]
                seen[k] = int(min(truth.behaviour[row[about], t], N_LEVELS[t] - 1))
                over += max(0, seen[k] - int(truth.pref[row[who], t])) + 2 * (seen[k] > truth.acc[row[who], t])
            mood = over + rng.normal(0, .8)
            feeling = "great" if mood < .6 else "fine" if mood < 2.2 else "bumpy" if mood < 4 else "bad"
            want = "nothing" if feeling in ("great", "fine") else ("rules" if feeling == "bumpy" else rng.choice(["move", "talk"]))
            svc.checkin(st["token"], {"feeling": feeling, "want": str(want), "seen": seen,
                                      "asks": {"listen": {"great": 0, "fine": 0, "bumpy": 1, "bad": 2}[feeling],
                                               "smells": int(rng.choice(3, p=(.7, .25, .05)))}})
    some = svc.s.all("SELECT token FROM students WHERE hostel_id = ? AND stage = 'submitted' ORDER BY id LIMIT 40", hid)
    svc.ask_help(some[17]["token"], "The fan in our room has stopped working and it's hard to sleep.", False)
