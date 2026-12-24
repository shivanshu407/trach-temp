"""Deck content as data (design §19.2): what the student reads, and how each answer is keyed.

Why this-or-that cards
    People answer the way they think a judge would like. A card therefore never offers a
    "good" and a "bad" answer: both sides describe someone you'd be glad to know, and they are
    the two ends of *one* trait. Two ends of one trait (rather than two different traits) keeps
    scores comparable between students, which matching needs. Some cards ask what a friend or
    family member would say, which is easier to answer candidly than "I am...".
    Equal appeal is a design intent, not yet a measured fact: §19.6 lists the pre-test.

Every trait has as many cards with its "+" end on the left as on the right (within one), so
always tapping the same side scores close to zero instead of producing a fake personality.

Never add: health, mood or anxiety items, religion, caste, region, language, family income.
Text or keying changes bump ``DECK_VERSION``.
"""
from __future__ import annotations

from dataclasses import dataclass

DECK_VERSION = "1.0.0"


@dataclass(frozen=True)
class Trait:
    key: str
    label: str
    minus: str              # name of the "-" end
    plus: str               # name of the "+" end
    matching: bool          # may the matcher read it? (the rest is for the report only)


TRAITS: tuple[Trait, ...] = (
    Trait("steer", "Making plans", "Goes with the flow", "Takes the wheel", True),
    Trait("close", "Sharing a room", "Own space", "Open door", True),
    Trait("voice", "When something bugs you", "Lets it settle", "Says it early", True),
    Trait("energy", "Recharging", "In the quiet", "Around people", False),
    Trait("order", "Getting things done", "By ear", "By plan", False),
    Trait("curio", "Finding things out", "Goes deep", "Goes wide", False),
)
TRAIT_KEYS = tuple(t.key for t in TRAITS)
MATCH_TRAITS = tuple(t.key for t in TRAITS if t.matching)


@dataclass(frozen=True)
class Card:
    id: str
    trait: str
    stem: str
    left: str
    right: str
    plus_side: str          # "left" | "right": which side is the trait's "+" end


def _c(i, trait, stem, left, right, plus):
    return Card(i, trait, stem, left, right, plus)


# In the order they are shown: neighbouring cards never measure the same trait.
CARDS: tuple[Card, ...] = (
    _c("steer1", "steer", "Your group has a free evening and no plan.",
       "I throw out an idea and we're off", "I'm happy with whatever they pick", "left"),
    _c("energy1", "energy", "Long day of classes. Your battery fills back up...",
       "by yourself", "around people", "right"),
    _c("close1", "close", "One month in, the ideal roommate is...",
       "someone I'd tell about my day", "easy to live with, and we each have our own circle", "left"),
    _c("order1", "order", "There's an exam in ten days.",
       "I do my best work when it gets close", "I've got a day-by-day plan", "right"),
    _c("voice1", "voice", "Something small in the room has bugged you twice now.",
       "I mention it the same day", "I give it a week, most things sort themselves out", "left"),
    _c("curio1", "curio", "You get one free elective.",
       "More of the thing I already love", "Something I've never tried", "right"),
    _c("steer2", "steer", "First week. The room needs a layout: beds, desks, the one good socket.",
       "I see how my roommate wants it and fit around that", "I sketch something and propose it", "right"),
    _c("energy2", "energy", "Fourteen people are in the common room. \"Come down!\"",
       "On my way", "Next time, send photos", "left"),
    _c("close2", "close", "You walk in. Your roommate is on their bed, scrolling.",
       "A nod, headphones, my own thing", "I flop down and catch up", "right"),
    _c("order2", "order", "Packing for the hostel.",
       "A list, ticked off over the week", "Bag open the night before, it always works out", "left"),
    _c("voice2", "voice", "Your charger isn't where you left it.",
       "I look around, and bring it up if it keeps happening", "I ask my roommate straight away", "right"),
    _c("curio2", "curio", "Your playlists are mostly...",
       "new stuff every week", "the same favourites, hundreds of plays", "left"),
    _c("steer3", "steer", "Group assignment. Five people, and nobody has spoken yet.",
       "I start splitting up the work", "I take the piece that's left and do it well", "left"),
    _c("close3", "close", "It's Sunday and there's nothing on.",
       "We each have our own Sunday", "Breakfast together sounds good", "right"),
    _c("energy3", "energy", "At home, your family would say you're usually...",
       "in your room, happily busy", "wherever everyone else is", "right"),
    _c("order3", "order", "Your desk on an ordinary Wednesday.",
       "I know where everything is, nobody else does", "Everything has its place", "right"),
    _c("voice3", "voice", "If a roommate is annoyed with you, you'd rather they...",
       "tell you plainly, right then", "wait and pick a good moment", "left"),
    _c("curio3", "curio", "There's a dish you've never seen at the mess counter.",
       "I'm trying it", "My usual, please", "left"),
    _c("steer4", "steer", "Ordering food together, 11 pm.",
       "Someone else picks, I eat happily", "I've already got the app open", "right"),
    _c("close4", "close", "Your roommate is quieter than usual tonight.",
       "I ask what's up, the way I'd want to be asked", "I give them room, the way I'd want it", "left"),
    _c("energy4", "energy", "Fest night, 1 am.",
       "Still out, finding the next thing", "Back in the room, replaying the best bits", "left"),
    _c("order4", "order", "The best trips are the ones...",
       "where the bookings are done", "with no fixed plan", "left"),
    _c("voice4", "voice", "Right after a disagreement, you...",
       "want some quiet first, then it's over", "want to talk it through", "right"),
    _c("curio4", "curio", "You'd rather be known for...",
       "knowing one thing really well", "knowing a bit about everything", "right"),
    _c("steer5", "steer", "On a trip, a friend would say you...",
       "always know where we're going next", "are easy to travel with, up for anything", "left"),
    _c("close5", "close", "End of the year. The best thing you could say about your room is...",
       "it was the calmest place on campus", "we became close friends", "right"),
)
CARD_IDS = tuple(c.id for c in CARDS)

# ---------------------------------------------------------------- Saturday picks (interests -> directions)

TYPES = ("R", "I", "A", "S", "E", "C")        # Holland's six interest types
QUEST_PICKS = 2
QUEST_PROMPT = "It's a free Saturday. Pick the two you'd enjoy most."
QUESTS: tuple[tuple[str, ...], ...] = (       # one activity per type, in the order of TYPES
    ("Get a dead cooler running again", "Work out why an experiment failed", "Design the poster for a fest",
     "Teach a junior something tricky", "Run a stall and sell out by noon", "Make a messy spreadsheet finally add up"),
    ("Build something with your hands", "Go down a rabbit hole about black holes", "Shoot and edit a short film",
     "Be the friend people call when they're stuck", "Pitch an idea to a full room", "Plan a trip budget to the last rupee"),
    ("Take a bike apart and put it back", "Crack a puzzle nobody else could", "Write or mix a song",
     "Spend the day volunteering with kids", "Start a tiny business with a friend", "Sort ten years of family photos"),
    ("Spend the day working outdoors", "Read the research behind a news story", "Redo how a room looks",
     "Coach a team that's lost three in a row", "Bargain a group discount out of a shop", "Keep the accounts for a fest"),
)
# How the six cards of each Saturday are laid out, so no type always sits first.
QUEST_ORDER: tuple[tuple[int, ...], ...] = ((0, 1, 2, 3, 4, 5), (3, 5, 1, 4, 0, 2), (4, 2, 5, 0, 1, 3), (1, 4, 3, 2, 5, 0))

SECONDS_PER_CARD, SECONDS_PER_QUEST = 5.0, 14.0
DECK_SECONDS = len(CARDS) * SECONDS_PER_CARD + len(QUESTS) * SECONDS_PER_QUEST


def check_deck() -> None:
    """Structural rules of the deck (run in the tests)."""
    assert len(set(CARD_IDS)) == len(CARDS)
    for a, b in zip(CARDS, CARDS[1:]):
        assert a.trait != b.trait, (a.id, b.id)
    for t in TRAIT_KEYS:
        mine = [c for c in CARDS if c.trait == t]
        left = sum(c.plus_side == "left" for c in mine)
        assert len(mine) >= 4 and abs(2 * left - len(mine)) <= 1, t
    assert all(len(q) == len(TYPES) for q in QUESTS) and len(QUEST_ORDER) == len(QUESTS)
    assert all(sorted(o) == list(range(len(TYPES))) for o in QUEST_ORDER)


# ---------------------------------------------------------------- the report: eight things in a room
# Keyed by (steer, close, energy) signs. Eight objects that make a room a room; none is better.

PERSONAS: dict[str, dict] = {
    "+++": dict(id="fairylights", name="The Fairy Lights", line="You turn a room into a place people want to be.",
                blurb="You start things, and people come along because it's more fun when you're there. Plans form "
                      "around you, usually out loud and usually with snacks."),
    "++-": dict(id="kettle", name="The Kettle", line="You bring people in, a couple at a time.",
                blurb="You'd rather have two people over than twenty, and you're usually the one who said "
                      "\"come sit\". You get things going without needing a crowd to do it."),
    "+-+": dict(id="powerstrip", name="The Power Strip", line="Everyone ends up plugged into what you're running.",
                blurb="You're out in the world making things happen, and you like your own corner when you get back. "
                      "People rely on you for direction; your room is where you switch off."),
    "+--": dict(id="desklamp", name="The Desk Lamp", line="Clear beam, pointed where it matters.",
                blurb="You know what you're doing and you don't need an audience for it. You decide, you focus, and "
                      "you give other people the same room you like to have yourself."),
    "-++": dict(id="window", name="The Window", line="Open, easy, and connected to everything outside.",
                blurb="You're good company and you don't need to be in charge of it. People drift towards you because "
                      "you make joining in feel simple."),
    "-+-": dict(id="blanket", name="The Blanket", line="The comfortable one. In the best way.",
                blurb="You like closeness without noise: one good conversation, a shared dinner, a film you've both "
                      "seen. You fit around people, and they relax around you."),
    "--+": dict(id="bicycle", name="The Bicycle", line="Always up for a ride, never tied down.",
                blurb="If something's happening you'll go, and you won't argue about the route. You keep home light "
                      "and simple, because most of your day is somewhere else."),
    "---": dict(id="bookshelf", name="The Bookshelf", line="Quiet, steady, more in there than people expect.",
                blurb="You're calm to be around and you don't need much from a room except that it stays peaceful. "
                      "People who take the time get the good stuff."),
}

# For each end of each trait: what it gives you, its flip side, one thing to try, what's easy
# about living with you, and what helps you.
POLES: dict[str, dict[str, dict[str, str]]] = {
    "steer": {
        "+": dict(strength="You get things moving. When a group stalls, you're the one who says \"okay, let's do this\".",
                  watch="You can settle things before others have said what they'd like, and quiet people won't always tell you.",
                  tip="Next group plan, ask one person \"what would you do?\" before you share your idea.",
                  easy="Decisions get made. Nobody lives with a half-arranged room for a month.",
                  need="Someone who's relaxed about the small stuff, and who tells you when it isn't small."),
        "-": dict(strength="You make groups easier. You adapt fast and you don't need to win the small decisions.",
                  watch="\"I don't mind\" can hide the times you do mind, and then the plan isn't yours.",
                  tip="Once a week, be the one who picks: the film, the food or the route.",
                  easy="You don't fight over how the desks are arranged.",
                  need="Someone who's happy to start things and asks what you think before settling them."),
        "0": "You can lead or follow, and you tend to read which one the moment needs.",
    },
    "close": {
        "+": dict(strength="You build closeness quickly. People feel welcome around you early.",
                  watch="When someone goes quiet it can feel like it's about you. Often they just need an hour.",
                  tip="Find two people outside your room to have dinner with each week, so one person isn't everything.",
                  easy="You notice your roommate. Coming back to the room feels like coming home.",
                  need="Someone who likes company in the room and says so."),
        "-": dict(strength="You respect space, yours and other people's. That's rarer than it sounds in a hostel.",
                  watch="New people can read your quiet as not being interested in them.",
                  tip="In week one, say it out loud: \"I'm quiet when I get back, it's not about you.\"",
                  easy="No one has to perform for you. Silence in the room is comfortable.",
                  need="A roommate with their own circle, who's fine with a nod and headphones."),
        "0": "You like company in the room some days and quiet on others.",
    },
    "voice": {
        "+": dict(strength="People know where they stand with you. Small things stay small because you say them.",
                  watch="Fast and direct can land harder than you meant, especially late at night.",
                  tip="Start with what you'd like instead of what went wrong: \"could we...\" beats \"you always...\".",
                  easy="No guessing. If something's off, your roommate will hear it from you.",
                  need="Someone who takes a plain sentence as a plain sentence."),
        "-": dict(strength="You don't make a drama out of small things, and you give people the benefit of the doubt.",
                  watch="Things you let go can pile up until one of them comes out bigger than it was.",
                  tip="Use a two-times rule: if it bugs you twice, mention it, even in a text.",
                  easy="You're calm to share a room with. A bad day doesn't turn into a fight.",
                  need="A roommate who checks in now and then, so you don't have to start the conversation."),
        "0": "You speak up about the big things and let most small ones pass.",
    },
    "energy": {
        "+": dict(strength="You bring energy into a room and you make new places feel familiar fast.",
                  watch="Saying yes to everything can leave the things you care about with the leftovers.",
                  tip="Keep one evening a week with nothing in it, and guard it.",
                  easy="There's usually something going on, and an open invitation to it.",
                  need="Room to have people around sometimes, agreed in advance."),
        "-": dict(strength="You can sit with one thing, or one person, for hours. Your attention is real.",
                  watch="It's easy to skip the thing you'd have enjoyed once you were there.",
                  tip="Say yes to one plan a week, with permission to leave after an hour.",
                  easy="You're not turning the room into a common room.",
                  need="A few predictable quiet hours in the room."),
        "0": "You enjoy a crowd and you enjoy leaving it.",
    },
    "order": {
        "+": dict(strength="You finish what you start, and people can plan around you.",
                  watch="When plans change late it can throw you more than it throws others.",
                  tip="Leave one gap in every plan on purpose. That's where the good surprises go.",
                  easy="Bills, keys and shared jobs don't get forgotten.",
                  need="A heads-up when something in the room is going to change."),
        "-": dict(strength="You're good when things go sideways. You improvise while others are still upset.",
                  watch="Deadlines get close enough to cost you sleep, and sometimes someone else's too.",
                  tip="Set your own deadline two days early and tell one friend about it.",
                  easy="You're relaxed about how things are done.",
                  need="Shared jobs agreed simply: who does what, on which day."),
        "0": "You plan the big things and improvise the rest.",
    },
    "curio": {
        "+": dict(strength="You pick things up fast and connect ideas from different places.",
                  watch="Starting is the fun part. The last twenty percent is where things stall.",
                  tip="Pick one thing this semester to take all the way to finished.",
                  easy="You're up for trying new ways of doing things.",
                  need="Someone who doesn't mind the occasional new idea."),
        "-": dict(strength="You go deep. When you care about something, you get properly good at it.",
                  watch="It's possible to miss a thing you'd have loved because it wasn't your thing yet.",
                  tip="Once a month, go to one event you'd normally scroll past.",
                  easy="You know what you like, so you're easy to plan around.",
                  need="Your routines left mostly alone."),
        "0": "You try new things, and you know when to stick with a good one.",
    },
}

TYPE_INFO: dict[str, dict] = {
    "R": dict(name="Maker", line="You like things you can touch, fix and test.",
              paths=("Mechanical or civil engineering", "Robotics and hardware", "Architecture and construction",
                     "Aviation or merchant navy", "Agri-tech", "Sports science"),
              try_="join a build team: robotics, BAJA, or the hostel repair crew"),
    "I": dict(name="Investigator", line="You want to know why, and \"because\" isn't enough.",
              paths=("Research and higher studies", "Data science and AI", "Medicine and diagnostics",
                     "Economics and policy analysis", "Cybersecurity", "Biotechnology"),
              try_="ask one professor what they're working on and offer to help"),
    "A": dict(name="Creator", line="You see how things could look, sound or read.",
              paths=("Product and UX design", "Film, animation and games", "Writing and journalism",
                     "Architecture and interiors", "Advertising and brand", "Music and sound production"),
              try_="make the poster, the film or the set for this year's fest"),
    "S": dict(name="Guide", line="You're drawn to helping people get unstuck.",
              paths=("Teaching and ed-tech", "Psychology and counselling", "Medicine and public health",
                     "Human resources and people teams", "Law and social policy", "Non-profits and community work"),
              try_="mentor a school student or sign up as a peer guide"),
    "E": dict(name="Mover", line="You like getting people behind an idea.",
              paths=("Starting something of your own", "Product management", "Sales and business development",
                     "Law and advocacy", "Marketing", "Public administration"),
              try_="run one event end to end, sponsors included"),
    "C": dict(name="Organiser", line="You enjoy making messy things work properly.",
              paths=("Finance and chartered accountancy", "Operations and supply chain", "Business analysis",
                     "Software testing and reliability", "Civil services", "Actuarial science"),
              try_="be the treasurer of a club. Every club needs a good one"),
}

FOOTPRINT: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("light", "Light", ("late_activity", "early_alarm")),
    ("sound", "Sound", ("in_room_audio",)),
    ("people", "People", ("guests",)),
    ("stuff", "Stuff around", ("clutter",)),
    ("sharing", "Sharing things", ("borrowing",)),
)
FOOTPRINT_WORDS = ("very light", "light", "medium", "strong", "very strong")
FOOTPRINT_NOTE = ("This is what a roommate would notice, not a grade. A strong footprint next to someone who doesn't "
                  "mind it is an easy room.")
REPORT_NOTE = ("This describes how you answered today. It's a mirror, not a medical or psychological test, and people "
               "change a lot in first year.")
CAREER_NOTE = "Directions to be curious about, based on what you'd enjoy. They're not a verdict on what you can do."
