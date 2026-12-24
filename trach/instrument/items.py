"""Instrument content as data (design §4.1, §4.5): what the student actually reads.

One story scene per room topic, each ending in three anchored items:

  * behaviour   - "what do you usually do", options anchored to clock times or
                  frequencies, plus "Not sure" (stored as UNKNOWN).
  * tolerance   - "if a roommate did ___, that's fine / I'd rather not but OK /
                  not OK for me".
  * flexibility - "if your room agreed on X, could you reliably do that?",
                  asked only when it matters (see ``adaptive``).

Tolerance item format: a two-handle "traffic-light ruler"
    The levels of the topic are shown once, left (least disruptive) to right.
    The student drags/taps two handles: "fine up to here" (green) and "OK up to
    here" (amber); everything right of the second handle turns red ("not OK for
    me"). The second handle starts at the far right ("nothing is not OK"), so a
    student with no firm limit answers with one tap plus Next.
    Why not a 3-way choice per level (the literal wording of §4.1)?
      - 4-5 rows x 3 options is 4-5 taps per topic (~40 taps for the block)
        against 2-3 here; the ~35-tap budget of §4.5 cannot absorb it.
      - The answers the engine needs are monotone thresholds (pref, acc). A
        per-level grid allows non-monotone answers ("fine at 01:30, not OK at
        00:30") that would have to be silently repaired; the ruler makes them
        impossible to enter and the student sees exactly what will be stored.
      - The coloured ruler still *shows* the three categories for every level,
        so the meaning of §4.1 is preserved (and is what cognitive interviews
        should test, §4.6).
    The value is ``(fine_up_to, ok_up_to)``; ``ok_up_to == n_levels - 1`` means
    no firm limit. Firm limits are capped at three (``adaptive.FIRM_BUDGET``).

Fan / AC is a shared setting, so its tolerance item is a single choice: how far
from your own ideal setting you'd still sleep fine (1, 2, any).

No item uses anchoring vignettes (§4.5): every behaviour option is anchored to
a time or a frequency, so there is no subjective scale left to calibrate. If a
"how tidy are you" style item is ever added, it needs vignettes.

Option wording is plain and non-judgemental, and the options of an item are of
equal visual weight; "Not sure" is always the last option and never a default.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from ..model import TOPICS, TOPIC_INDEX

# 1.1: story order; 1.2: six more interests; 2.0: every topic reworded, food replaced by night-time
# talking, and the two closing questions the deck already answers dropped (design §4.5); 2.1: food is
# back as a ninth topic, asked in full but left out of the best-worst screens.
INSTRUMENT_VERSION = "2.1.0"
NOT_SURE = None                     # answer value for "Not sure" / "No preference"
NOT_SURE_LABEL = "Not sure"

INTRO = ("There are no right answers here. Think of a normal week with classes, not the holidays. Never "
         "lived in a hostel? Your best guess is fine. We use your answers to find a roommate who's okay with "
         "how you really live, so describe your real week.")

# Estimated seconds per screen (reading + answering on a low-end phone). Tuned to be
# conservative; replace with measured medians after the first cognitive interviews.
SECONDS = {
    "behaviour": 10.0, "tolerance": 11.0, "tolerance_shared": 7.0, "firm_resolve": 15.0,
    "bws": 12.0, "flex": 9.0, "confirm": 8.0,
    "interests": 10.0,
}
INTRO_SECONDS, REVIEW_SECONDS = 20.0, 30.0
FIXED_SECONDS = INTRO_SECONDS + REVIEW_SECONDS      # intro screen + completion summary review

# The survey walks through one day, topic by topic (behaviour -> tolerance -> promise per
# topic); each scene line belongs to that time of day. A final "bedtime" chapter holds the
# best-worst screens and the interests. Chapters mark progress only.
STORY: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("morning", ("early_alarm",)),
    ("afternoon", ("clutter", "borrowing")),
    ("evening", ("guests", "in_room_audio", "food")),
    ("night", ("late_activity", "late_talk", "fan_ac")),
)
STORY_ORDER = tuple(k for _, ks in STORY for k in ks)
CHAPTERS = tuple(c for c, _ in STORY) + ("bedtime",)


@dataclass(frozen=True)
class Option:
    value: object
    label: str


@dataclass(frozen=True)
class Item:
    """One screen. ``meta`` carries what a renderer (or a simulated respondent) needs."""

    id: str
    kind: str
    prompt: str
    options: tuple[Option, ...] = ()
    topic: str | None = None
    scene: str = ""
    seconds: float = 0.0
    meta: dict = field(default_factory=dict, compare=False, hash=False)


@dataclass(frozen=True)
class TopicContent:
    key: str
    scene: str                          # story framing line
    behaviour_q: str
    behaviour_opts: tuple[str, ...]     # one per level
    tolerance_q: str
    ruler: tuple[str, ...]              # short per-level labels for the tolerance ruler
    flex_q: str = ""                    # "{norm}" -> norm_phrase of the proposed norm
    flex_opts: tuple[str, ...] = ()     # per level: what they could hold to
    norm_phrase: tuple[str, ...] = ()   # per level: the room rule, as a phrase
    self_phrase: tuple[str, ...] = ()   # per level: summary of own behaviour
    shared_tol_opts: tuple[str, ...] = ()  # shared topics: distance 1, 2, 3+


CONTENT: dict[str, TopicContent] = {c.key: c for c in (
    TopicContent(
        "early_alarm",
        "It's a Wednesday morning in the middle of term. An alarm goes off in the room.",
        "On a day with classes, your first alarm usually rings...",
        ("After 8 am", "Between 7 and 8 am", "Between 6 and 7 am", "Between 5 and 6 am", "Before 5 am"),
        "Your roommate's alarm rings and they start getting ready from...",
        ("8 am or later", "7 am", "6 am", "5 am", "before 5 am"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("keep my first alarm after 8 am", "keep my first alarm at 7 am or later",
         "keep my first alarm at 6 am or later", "keep my first alarm at 5 am or later",
         "set my alarm before 5 am"),
        ("no alarms before 8 am", "no alarms before 7 am", "no alarms before 6 am", "no alarms before 5 am",
         "no alarm rule"),
        ("first alarm after 8 am", "first alarm between 7 and 8 am", "first alarm between 6 and 7 am",
         "first alarm between 5 and 6 am", "first alarm before 5 am"),
    ),
    TopicContent(
        "clutter",
        "It's Friday evening. There's a shirt on the chair, a bag on the floor and a cup on the table.",
        "When your things land on the shared chair, floor or table, you usually put them back...",
        ("The same day", "The next day", "Within a week", "Within two weeks", "When the space is needed"),
        "Your roommate's things stay on the shared chair, floor or table...",
        ("till that night", "till the next day", "up to a week", "up to two weeks", "till the space is needed"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("clear my things the same day", "clear my things by the next day", "clear my things once a week",
         "clear my things every two weeks", "clear my things when the space is needed"),
        ("shared space cleared the same day", "shared space cleared by the next day",
         "shared space cleared once a week", "shared space cleared every two weeks", "no rule about things lying around"),
        ("clear things the same day", "clear things by the next day", "clear things within a week",
         "clear things within two weeks", "clear things when the space is needed"),
    ),
    TopicContent(
        "borrowing",
        "It's 4 in the afternoon. Your phone is at 3% and there's a charger on your roommate's desk.",
        "When you need something small, like a charger, a bucket or a pen, you usually...",
        ("Manage with my own", "Ask every time", "Use small things, ask for bigger ones",
         "Use it, we share everything"),
        "When your roommate needs something of yours, they...",
        ("leave it alone", "ask every time", "ask only for bigger things", "just use it"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("manage with my own things", "ask every time", "ask before using bigger things", "share everything"),
        ("each person uses their own things", "ask every time", "ask for bigger things, small ones are fine",
         "no rule about sharing things"),
        ("manage with your own things", "ask every time", "use small things, ask for bigger ones",
         "share everything"),
    ),
    TopicContent(
        "guests",
        "It's 5 on a Thursday evening. A friend from the next block messages: \"Coming to your room!\"",
        "In a normal week in the hostel, how often would friends come and sit in your room?",
        ("Never, I'd meet them somewhere else", "About once a month", "About once a week", "A few times a week",
         "Most days"),
        "Your roommate's friends come and sit in the room...",
        ("never", "once a month", "once a week", "a few times a week", "most days"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("meet friends somewhere else", "have friends over about once a month", "have friends over about once a week",
         "have friends over a few times a week", "have friends over most days"),
        ("friends meet somewhere else", "friends over about once a month", "friends over about once a week",
         "friends over a few times a week", "no rule about friends coming over"),
        ("meet friends somewhere else", "friends over about once a month", "friends over about once a week",
         "friends over a few times a week", "friends over most days"),
    ),
    TopicContent(
        "in_room_audio",
        "It's 7 in the evening. There's a match on one phone and a song on another.",
        "Before bedtime, how often is your music, video, game or call out loud in the room, without earphones?",
        ("Never, I use earphones", "Once or twice a month", "One or two evenings a week", "Most evenings",
         "Most of the day, on and off"),
        "Your roommate has music, videos, games or calls out loud...",
        ("never", "once or twice a month", "one or two evenings a week", "most evenings", "most of the day"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("use earphones in the room", "go out loud only once or twice a month",
         "go out loud only one or two evenings a week", "go out loud only in the evenings",
         "go out loud most of the day"),
        ("earphones in the room", "sound out loud once or twice a month", "sound out loud one or two evenings a week",
         "sound out loud only in the evenings", "no rule about sound before bedtime"),
        ("use earphones in the room", "out loud once or twice a month", "out loud one or two evenings a week",
         "out loud most evenings", "out loud most of the day"),
    ),
    TopicContent(
        "late_activity",
        "It's a Tuesday night in the middle of term. The corridor is slowly going quiet.",
        "On a night before classes, your room light and laptop are usually off by... (A dim phone in bed doesn't count.)",
        ("10:30 pm or earlier", "11:30 pm", "12:30 am", "1:30 am", "Later than 1:30 am"),
        "You're in bed. Your roommate's light or laptop stays on until...",
        ("10:30 pm", "11:30 pm", "12:30 am", "1:30 am", "later than 1:30 am"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("switch off by 10:30 pm", "switch off by 11:30 pm", "switch off by 12:30 am", "switch off by 1:30 am",
         "keep a light on past 1:30 am"),
        ("light and laptop off by 10:30 pm", "light and laptop off by 11:30 pm", "light and laptop off by 12:30 am",
         "light and laptop off by 1:30 am", "no lights-off time"),
        ("light off by 10:30 pm", "light off by 11:30 pm", "light off by 12:30 am", "light off by 1:30 am",
         "light on past 1:30 am"),
    ),
    TopicContent(
        "late_talk",
        "The light is off. A phone buzzes: someone from home, or a friend with a long story.",
        "Once your roommate is asleep, how often would you talk inside the room, on a call or with a friend?",
        ("Never, I'd step out or text", "Once or twice a month", "About one night a week", "A few nights a week",
         "Most nights"),
        "You're asleep. Your roommate talks in the room, softly...",
        ("never", "once or twice a month", "one night a week", "a few nights a week", "most nights"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("step out or text once my roommate's asleep", "talk in the room at night only once or twice a month",
         "talk in the room at night only one night a week", "talk in the room at night only a few nights a week",
         "talk in the room most nights"),
        ("no talking in the room once someone's asleep", "night-time talking once or twice a month",
         "night-time talking one night a week", "night-time talking a few nights a week",
         "no rule about talking at night"),
        ("step out or text once your roommate's asleep", "talk in the room at night once or twice a month",
         "talk in the room at night about once a week", "talk in the room at night a few times a week",
         "talk in the room most nights"),
    ),
    TopicContent(
        "fan_ac",
        "It's a hot night in May. There's one fan, or one AC, for the whole room.",
        "If it were only up to you, the setting at night would be...",
        ("Off", "Low", "Medium", "High", "Full"),
        "The room settles on a different setting. You'd still sleep fine...",
        ("off", "low", "medium", "high", "full"),
        self_phrase=("fan or AC off", "fan or AC on low", "fan or AC on medium", "fan or AC on high",
                     "fan or AC on full"),
        shared_tol_opts=("One step up or down from mine", "Up to two steps up or down", "On any setting"),
    ),
    TopicContent(
        "food",
        "It's 8 in the evening. A parcel from home has come, and someone's ordering dinner.",
        "If your hostel allows it, what food would you keep or eat in the room?",
        ("None, I'd eat outside the room", "Packed snacks only", "Veg food too", "Non-veg or eggs too"),
        "In the room, your roommate keeps or eats...",
        ("no food", "packed snacks", "veg food", "non-veg or eggs"),
        "If your room agreed on {norm}, could you reliably do that?",
        ("eat outside the room", "keep to packed snacks in the room", "keep to veg food in the room",
         "have non-veg or eggs in the room"),
        ("no food in the room", "packed snacks only in the room", "veg food only in the room", "no rule about food"),
        ("eat outside the room", "packed snacks in the room", "veg food in the room", "non-veg or eggs in the room"),
    ),
)}

BWS_PROMPT = "Four things that can happen in a shared room. Which would bother you most? And which least?"
BWS_TIEBREAK_PROMPT = "One more. Which of these would bother you most? And which least?"
BWS_LABELS = {
    "late_activity": "Light or laptop on late at night",
    "early_alarm": "An early alarm",
    "in_room_audio": "Music, videos or calls out loud",
    "guests": "Friends coming over a lot",
    "clutter": "Things lying around",
    "late_talk": "Talking in the room while you sleep",
    "borrowing": "Your things being used",
    "fan_ac": "A fan or AC setting that isn't yours",
}

INTERESTS_Q = "Anything you'd enjoy talking about with a roommate? (pick any, or skip)"
INTERESTS = ("anime", "cricket", "football", "gaming", "books", "music", "movies & series",
             "fitness", "art & design", "coding & tech", "travel & treks", "food & cooking", "dance",
             "startups", "photography", "comedy & memes")       # append only: positions are stored as bits


def check_content() -> None:
    """Every option list matches its topic's levels (run in the tests)."""
    assert set(CONTENT) == {t.key for t in TOPICS}
    assert list(BWS_LABELS) and set(BWS_LABELS) == {t.key for t in TOPICS[:len(BWS_LABELS)]}, "ranked topics come first"
    assert sorted(STORY_ORDER) == sorted(CONTENT), "every topic appears once in the story"
    for t in TOPICS:
        c = CONTENT[t.key]
        L = t.n_levels
        assert len(c.behaviour_opts) == L and len(c.ruler) == L and len(c.self_phrase) == L, t.key
        if t.kind == "intensity":
            assert len(c.flex_opts) == L and len(c.norm_phrase) == L, t.key
        else:
            assert len(c.shared_tol_opts) == 3, t.key
    assert len(INTERESTS) <= 16


# ---------------------------------------------------------------- item builders

def behaviour_item(key: str) -> Item:
    c = CONTENT[key]
    opts = tuple(Option(i, s) for i, s in enumerate(c.behaviour_opts))
    if TOPICS[TOPIC_INDEX[key]].kind == "shared":
        opts += (Option(NOT_SURE, "No preference / not sure"),)
    else:
        opts += (Option(NOT_SURE, NOT_SURE_LABEL),)
    return Item(f"beh:{key}", "behaviour", c.behaviour_q, opts, key, c.scene, SECONDS["behaviour"])


def tolerance_item(key: str) -> Item:
    c = CONTENT[key]
    t = TOPICS[TOPIC_INDEX[key]]
    if t.kind == "shared":
        opts = tuple(Option(d + 1, s) for d, s in enumerate(c.shared_tol_opts))
        return Item(f"tol:{key}", "tolerance", c.tolerance_q, opts + (Option(NOT_SURE, NOT_SURE_LABEL),),
                    key, "", SECONDS["tolerance_shared"], {"input": "single"})
    return Item(f"tol:{key}", "tolerance", c.tolerance_q,
                tuple(Option(i, s) for i, s in enumerate(c.ruler)) + (Option(NOT_SURE, NOT_SURE_LABEL),),
                key, "", SECONDS["tolerance"],
                {"input": "two_handle_ruler", "handles": ("Fine up to", "OK up to"),
                 "bands": ("fine", "I'd rather not, but OK", "not OK for me"),
                 "value": "(fine_up_to, ok_up_to); ok_up_to = last level means no firm limit"})


def flex_item(key: str, behaviour: int, norm: int) -> Item:
    """Options: every level from the student's own down to 0; the own level reads
    'not reliably', so 'I can't change this' is one equal-weight option among others."""
    c = CONTENT[key]
    opts = tuple(Option(lv, f"Yes – I could reliably {c.flex_opts[lv]}") for lv in range(behaviour - 1, -1, -1))
    opts = (Option(behaviour, f"Not reliably – I'd stay at '{c.behaviour_opts[behaviour]}'"),) + opts
    return Item(f"flex:{key}", "flex", c.flex_q.format(norm=c.norm_phrase[norm]),
                opts + (Option(NOT_SURE, NOT_SURE_LABEL),), key, "", SECONDS["flex"],
                {"behaviour": behaviour, "norm": norm})


def bws_item(item_id: str, block: tuple[str, ...], tiebreak: bool = False) -> Item:
    return Item(item_id, "bws", BWS_TIEBREAK_PROMPT if tiebreak else BWS_PROMPT,
                tuple(Option(k, BWS_LABELS[k]) for k in block), None, "", SECONDS["bws"],
                {"block": block, "value": "(most_key, least_key)"})


def firm_resolve_item(firm: tuple[str, ...], budget: int) -> Item:
    prompt = (f"You've marked something as 'not OK for me' in {len(firm)} topics. To keep good matches "
              f"possible, pick the {budget} that matter most. For the others we'll record "
              "'I'd rather not, but OK' – they still count, just not as a hard limit.")
    return Item("firm_resolve", "firm_resolve", prompt,
                tuple(Option(k, TOPICS[TOPIC_INDEX[k]].label) for k in firm), None, "",
                SECONDS["firm_resolve"], {"firm": firm, "budget": budget})


def confirm_item(check: str, text: str, edits: tuple[tuple[str, str], ...]) -> Item:
    """Gentle confirm screen: 'that's right' or go back and change one of the answers."""
    opts = (Option("keep", "Yes, that's right"),) + tuple(Option(f"edit:{iid}", lab) for iid, lab in edits)
    return Item(f"confirm:{check}", "confirm", text, opts, None, "", SECONDS["confirm"],
                {"check": check, "edits": tuple(iid for iid, _ in edits)})


def interests_item() -> Item:
    return Item("interests", "interests", INTERESTS_Q, tuple(Option(k, k) for k in INTERESTS),
                seconds=SECONDS["interests"], meta={"input": "multi", "value": "iterable of keys"})
