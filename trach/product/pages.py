"""What each audience is allowed to read. All privacy rules of the product live here (§19.5).

  * A student sees their own answers and report.
  * A roommate sees first names, the interests both picked, and the house rules. Never answers,
    traits, or whose habit led to a rule.
  * Staff see rooms, house rules, topics to talk about and a room-level comfort word. Never a
    student's answers, burden, traits, report, or whose limit blocks a move. No line staff read
    may depend on personality at all: in a room of two, "you're alike" describes both.
    What a room agreed about food stays with the room: "veg food only" can point to a religion or caste.
"""
from __future__ import annotations

import re

import numpy as np

from ..chemistry import shared_interests
from ..instrument.items import CONTENT
from ..model import INTENSITY, N_LEVELS, T, TOPICS, UNKNOWN
from ..scoring import Scorer

EASY, SOME = 2.5, 6.0       # largest single burden in the room, compromise units
FAN_WORDS = ("off", "on low", "on medium", "on high", "on max")
STARTERS = {
    "late_activity": "What time do you usually want it dark, and what about exam week?",
    "early_alarm": "How many alarms, and whose phone wakes the room?",
    "in_room_audio": "When are speakers okay, and when is it earphones?",
    "guests": "How do we give each other a heads-up before friends come over?",
    "clutter": "Which surfaces are shared, and when do we clear them?",
    "late_talk": "When a call comes late, where do you take it?",
    "borrowing": "What can we use without asking?",
    "fan_ac": "What setting do we start the night on?",
    "food": "What food is okay in the room, and where does it go?",
}

ROOMMATES_ONLY = ("food",)


def for_staff(rows: list[dict]) -> list[dict]:
    """House rules or topics to talk about, without the ones only the roommates may read."""
    return [r for r in rows if r["topic"] not in ROOMMATES_ONLY]


# The same list for every room, so it says nothing about who is in it.
FIRST_NIGHT = (
    "Whose bed is okay to sit on?",
    "One alarm or a few snoozes?",
    "When someone calls home, does the other step out, or is earphones enough?",
    "Who sweeps, and on which day?",
    "Who has the key when one of you is out?",
    "Shared things like soap or a kettle, if allowed: split the cost or keep separate?",
    "What changes in exam week?",
    "If something bothers one of us, how do we say it?",
)
# Asked of the room at the check-in, never of a person in it.
ASKS = (
    {"key": "listen", "question": "Do you two listen to each other?", "options": ["Mostly", "Sometimes", "Not much"]},
    {"key": "smells", "question": "Smells in the room", "options": ["No problem", "Now and then", "Often"]},
)
RAISED = {"listen": "Talking things over isn't working yet", "smells": "Smells in the room came up"}    # for a last option


def asks(beds: int) -> list[dict]:
    return [a | {"question": a["question"].replace("you two", "you all" if beds > 2 else "you two")} for a in ASKS]


def office_note(contact: str) -> str:
    return (f"Need something a survey can't sort out, like a stricter food rule or a room without smoke? Tell {contact}. "
            "You don't have to say why. They'll know you asked, but not what you answered here.")


def first_name(name: str) -> str:
    """The first word that isn't just an initial ("S. Karthik" -> "Karthik")."""
    words = name.split()
    return next((w for w in words if len(w) > 1 and not w.endswith(".")), words[0] if words else name)


def rules_for(norms, habits) -> list[dict]:
    """House rules in plain words. Left out: topics where the room needs no rule, and topics where
    nobody told us their habit (``habits``: members x topics), since that rule would be a guess."""
    out = []
    for t, topic in enumerate(TOPICS):
        n = int(norms[t])
        if n < 0 or (np.asarray(habits)[:, t] == UNKNOWN).all():
            continue
        if not INTENSITY[t]:
            text = f"Fan or AC {FAN_WORDS[n]} at night, unless you both agree to change it"
        elif n >= N_LEVELS[t] - 1:
            continue
        else:
            phrase = CONTENT[topic.key].norm_phrase[n]
            text = phrase[0].upper() + phrase[1:]
        out.append({"topic": topic.key, "text": text})
    return out


def room_page(scorer: Scorer, group: tuple[int, ...], names: list[str]) -> dict:
    """Everything a published room needs, frozen at publication. ``members`` is keyed by row
    order; per-student promises are only ever sent to the student who made them."""
    gs = scorer.score(np.array([group]))
    if not gs.feasible[0]:
        raise ValueError("a room that crosses a firm limit can't be published")
    c = scorer.c
    touched = [t for t in range(T) if (gs.change[0, :, t] > 0).any() or (gs.tol[0, :, t] > 0).any()]
    promises = []
    for k in range(len(group)):
        mine = []
        for t in range(T):
            if gs.change[0, k, t] > 0:
                mine.append(f"You said you could {CONTENT[TOPICS[t].key].flex_opts[int(gs.norms[0, t])]}")
        promises.append(mine)
    talk = [TOPICS[t].key for t in sorted(touched, key=lambda t: -float(gs.tol[0, :, t].max() + gs.change[0, :, t].max()))]
    return {"names": [first_name(n) for n in names], "rules": rules_for(gs.norms[0], c.behaviour[list(group)]), "promises": promises,
            "shared": shared_interests(c.interests, group, scorer._bits) if scorer._bits is not None else [],
            "talk": [{"topic": k, "question": STARTERS[k]} for k in (talk or ["guests", "late_activity"])[:3]]}


def comfort(max_burden: float | None) -> dict:
    if max_burden is None:
        return {"key": "blocked", "label": "Doesn't work"}
    if max_burden <= EASY:
        return {"key": "easy", "label": "Easy fit"}
    if max_burden <= SOME:
        return {"key": "some", "label": "Some give and take"}
    return {"key": "care", "label": "Needs a conversation"}


def why_lines(scorer: Scorer, group: tuple[int, ...]) -> list[dict]:
    """Why staff can expect the room to work, in words. Daily habits only, as one count. A line on
    closeness, planning or speaking up would say something about both people named beside it."""
    gs = scorer.score(np.array([group]))
    calm = int(sum(not (gs.change[0, :, t].any() or gs.tol[0, :, t].any()) for t in range(T)))
    return [{"label": "Daily habits", "text": f"{calm} of {T} topics need no compromise"}]


_TOPIC = re.compile("|".join(re.escape(t.label) for t in TOPICS))


def neutral_reasons(reasons: list[str], safe: dict[str, str]) -> list[str]:
    """Why an edit is blocked, for staff. Never names a topic: trying one student against a few
    rooms and reading which topic keeps coming back would spell out that student's limits.
    ``safe`` maps engine ids to roll numbers for the messages that aren't about answers."""
    clash, out = False, []
    for r in reasons:
        if _TOPIC.search(r):
            clash = True
        elif r.startswith("OK"):
            continue
        elif "unknown answers" in r:
            out.append("Only works if unanswered questions turn out fine")
        elif m := re.fullmatch(r"(.+) would have 1 students; .*", r):
            out.append(f"{m[1]} would be left with one student. Swap two students instead")
        else:
            for a, b in safe.items():
                r = r.replace(a, b)
            out.append(r[0].upper() + r[1:])
    # Two people already together have no new room, so nothing is said about whether they could share one.
    if clash and not any("already in the same room" in r for r in reasons):
        out.insert(0, "No set of house rules would work for everyone in the new room")
    return out
