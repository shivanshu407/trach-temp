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

DECK_VERSION = "1.1.0"     # 1.1: wording review (§19.2): easier English, evener sides, no exam, curfew or mood cards


@dataclass(frozen=True)
class Trait:
    key: str
    label: str
    minus: str              # name of the "-" end
    plus: str               # name of the "+" end
    matching: bool          # may the matcher read it? (the rest is for the report only)


TRAITS: tuple[Trait, ...] = (
    Trait("steer", "Making plans", "Goes with the flow", "Takes the lead", True),
    Trait("close", "Sharing a room", "Own space", "Open door", True),
    Trait("voice", "When something annoys you", "Lets it settle", "Says it early", True),
    Trait("energy", "Recharging", "In the quiet", "Around people", False),
    Trait("order", "Getting things done", "As it comes", "By plan", False),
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
       "I suggest something and we go", "They pick, and I'm in", "left"),
    _c("energy1", "energy", "Long day of classes. Your battery fills back up...",
       "by yourself", "around people", "right"),
    _c("close1", "close", "One month in, you'd like your roommate to be...",
       "someone I tell about my day", "someone friendly with their own plans", "left"),
    _c("order1", "order", "You're making a stall for the fest. It's in ten days.",
       "It all comes together in the last two days", "A little every day suits me", "right"),
    _c("voice1", "voice", "Something small in the room has annoyed you twice now.",
       "I say it the same day, and it's done", "I give it a week, and it usually passes", "left"),
    _c("curio1", "curio", "You can add one extra subject, any subject.",
       "More of the thing I already love", "Something I've never tried", "right"),
    _c("steer2", "steer", "First week. Beds, desks and one good plug point to sort out.",
       "My roommate picks a layout, and I'm fine with it", "I suggest a layout, and we try it", "right"),
    _c("energy2", "energy", "Fourteen people are in the common room. \"Come down!\"",
       "On my way", "Have fun, I'm happy up here", "left"),
    _c("close2", "close", "You walk in. Your roommate is on their bed, scrolling.",
       "A smile, then my own thing", "I sit down and we talk", "right"),
    _c("order2", "order", "Packing for the hostel.",
       "A list, ticked off over the week", "One bag, one evening, done", "left"),
    _c("voice2", "voice", "Your roommate borrowed your charger and didn't put it back.",
       "I pick it up and let it go", "I pick it up and mention it", "right"),
    _c("curio2", "curio", "Your playlists are mostly...",
       "new stuff every week", "the same favourites, hundreds of plays", "left"),
    _c("steer3", "steer", "Group assignment. Five people, and nobody has spoken yet.",
       "I suggest who does which part", "Tell me my part, and it's done", "left"),
    _c("close3", "close", "It's Sunday and there's nothing on.",
       "We each enjoy our own Sunday", "We go for breakfast together", "right"),
    _c("energy3", "energy", "At home, people usually find you...",
       "in a quiet corner, busy with something", "wherever everyone else is", "right"),
    _c("order3", "order", "It's Monday morning. The week ahead is...",
       "open, I'll decide each day", "mostly set in my head", "right"),
    _c("voice3", "voice", "A friend does something that annoys you. When do they hear about it?",
       "Right then", "Only if it keeps happening", "left"),
    _c("curio3", "curio", "The juice shop has a flavour you've never heard of.",
       "I'm trying it", "My usual, please", "left"),
    _c("steer4", "steer", "Picking a film for movie night.",
       "Someone else picks, and I enjoy it", "I've already got one in mind", "right"),
    _c("close4", "close", "Your roommate is off to buy soap and biscuits.",
       "I go along for the company", "I enjoy the room to myself", "left"),
    _c("energy4", "energy", "Fest evening. The last show just ended.",
       "Good show. Where's everyone going next?", "Good show. Now a quiet walk back", "left"),
    _c("order4", "order", "The best trips are the ones...",
       "where the bookings are done", "with no fixed plan", "left"),
    _c("voice4", "voice", "Right after a disagreement, you...",
       "want some quiet first, and then you're fine", "want to talk right away, and then you're fine", "right"),
    _c("curio4", "curio", "You'd rather be known for...",
       "knowing one thing really well", "knowing a bit about everything", "right"),
    _c("steer5", "steer", "On a trip, a friend would say you...",
       "know where we're going next", "are up for any route", "left"),
    _c("close5", "close", "End of the year. You'd be happiest if you could say...",
       "we each had our own life, and it just worked", "we did nearly everything together", "right"),
)
CARD_IDS = tuple(c.id for c in CARDS)

# ---------------------------------------------------------------- Saturday picks (interests -> directions)

TYPES = ("R", "I", "A", "S", "E", "C")        # Holland's six interest types
QUEST_PICKS = 2
QUEST_PROMPT = "It's a free Saturday. Pick the two you'd enjoy most."
QUESTS: tuple[tuple[str, ...], ...] = (       # one activity per type, in the order of TYPES
    ("Get a dead cooler running again", "Work out why an experiment failed", "Design the poster for a fest",
     "Teach a junior something tricky", "Run a stall and sell out by noon", "Turn a messy list into one that works"),
    ("Build something with your hands", "Spend hours reading about black holes", "Shoot and edit a short film",
     "Help a friend practise for a big day", "Pitch an idea to a full room", "Plan a trip down to the last hour"),
    ("Take a cycle apart and put it back", "Crack a really hard puzzle", "Write or mix a song",
     "Run games for a noisy bunch of kids", "Set up a tiny business with a friend", "Sort ten years of photos into albums"),
    ("Plant and fix things outdoors all day", "Read the research behind a news story", "Change how a whole room looks",
     "Coach a team that's lost three in a row", "Bargain a good group price at a shop", "Keep the accounts for a fest"),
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

# Wording: say what the answers lean towards ("you like", "you tend to"), never a talent, a fact
# about other people, or a prediction. No line may put down the opposite type.

PERSONAS: dict[str, dict] = {
    "+++": dict(id="fairylights", name="The Fairy Lights", line="You like to start things, and you like company.",
                blurb="You lean towards suggesting the plan, sharing the room as friends, and being where people are. "
                      "A good evening for you probably has a few people in it, and an idea that was yours."),
    "++-": dict(id="kettle", name="The Kettle", line="You bring people in, a couple at a time.",
                blurb="You like to get things going and you like a close roommate, but crowds aren't how you recharge. "
                      "Two people and a long talk suit you better than a full common room."),
    "+-+": dict(id="powerstrip", name="The Power Strip", line="Plugged into a lot, with a corner of your own.",
                blurb="You like making plans and being around people, and you like the room to be your own space "
                      "afterwards. Most of your social life may happen outside its door."),
    "+--": dict(id="desklamp", name="The Desk Lamp", line="You know where you want to point your light.",
                blurb="You like to decide, and you like quiet to do it in. You'd rather suggest a plan than wait for "
                      "one, and you like a room where each person has their own space."),
    "-++": dict(id="window", name="The Window", line="Open, easy, and close to what's going on.",
                blurb="You like company, in the room and outside it, and you don't need the plan to be yours. "
                      "Someone else can pick the place; you're there for the people."),
    "-+-": dict(id="blanket", name="The Blanket", line="Close company, low volume.",
                blurb="You like a roommate who's a friend, and you like it quiet: one good talk, a shared dinner, a "
                      "film you've both seen. You're happy to let someone else choose the film."),
    "--+": dict(id="bicycle", name="The Bicycle", line="Up for a ride, on any route.",
                blurb="You like being where people are, and you don't mind who picks the plan. The room is your own "
                      "space to come back to, so you may keep things there simple and separate."),
    "---": dict(id="bookshelf", name="The Bookshelf", line="Quiet, steady, with plenty inside.",
                blurb="You recharge in the quiet, you like a room where each person has their own space, and you "
                      "don't need to be the one deciding. A calm room suits you well."),
}

# For each end of each trait: what it gives you, its flip side, one thing to try, what's easy
# about living with you, and what helps you.
POLES: dict[str, dict[str, dict[str, str]]] = {
    "steer": {
        "+": dict(strength="You like to get things moving. When a group is stuck, you'd rather suggest something than wait.",
                  watch="You can settle things before others have said what they'd like, and not everyone will tell you.",
                  tip="Next group plan, ask one person \"what would you do?\" before you share your idea.",
                  easy="Small decisions don't hang around for weeks.",
                  need="Someone who's relaxed about the small stuff, and who tells you when it isn't small."),
        "-": dict(strength="You make plans easy for other people. You don't need the small decisions to go your way.",
                  watch="\"I don't mind\" can hide the times you do mind, and then nobody knows.",
                  tip="Once a week, be the one who picks: the film, the food or the route.",
                  easy="You're easy about how the room is arranged.",
                  need="Someone who's happy to start things and asks what you think before settling them."),
        "0": "You sometimes take the lead and sometimes follow. Neither one is your fixed habit.",
    },
    "close": {
        "+": dict(strength="You're open to a real friendship in the room, and you put time into it.",
                  watch="When a roommate wants time alone, it can feel like it's about you. Often it isn't.",
                  tip="Find two people outside your room to have dinner with each week, so one person isn't everything.",
                  easy="Your roommate will have company when they want it.",
                  need="Someone who likes company in the room and says so."),
        "-": dict(strength="You respect space, yours and other people's.",
                  watch="Someone new can read your quiet as not being interested in them.",
                  tip="In week one, say it out loud: \"I'm quiet when I get back, it's not about you.\"",
                  easy="You don't expect your roommate to keep you company.",
                  need="A roommate with their own plans, who's fine with a smile and headphones."),
        "0": "You like company in the room some days and your own space on others.",
    },
    "voice": {
        "+": dict(strength="You say things early, so people don't have to guess what you think.",
                  watch="Fast and direct can sound harder than you meant, especially late at night.",
                  tip="Start with what you'd like instead of what went wrong: \"could we...\" instead of \"you always...\".",
                  easy="If something isn't working, your roommate will hear it from you first.",
                  need="Someone who takes a plain sentence as a plain sentence."),
        "-": dict(strength="You give small things time to pass before you make them a topic.",
                  watch="Things you let go can pile up, and the other person may not know there's a pile.",
                  tip="Try a two-times rule: if it annoys you twice, mention it, even in a text.",
                  easy="Small slips don't turn into a discussion every time.",
                  need="A roommate who checks in now and then, so you don't always have to start the conversation."),
        "0": "Some things you say right away, and some you let pass.",
    },
    "energy": {
        "+": dict(strength="Being around people gives you energy, so you're often up for joining in.",
                  watch="Saying yes to everything can leave less time for the things you care about most.",
                  tip="Keep one evening a week with nothing in it, and guard it.",
                  easy="You're likely to say \"come along\" when you're going somewhere.",
                  need="Room to have people around sometimes, agreed in advance."),
        "-": dict(strength="You're good company for yourself. A quiet hour gives you energy.",
                  watch="It's easy to skip something you'd have enjoyed once you were there.",
                  tip="Say yes to one plan a week, with permission to leave after an hour.",
                  easy="You're happy with a quiet evening in.",
                  need="A few quiet hours in the room that you can count on."),
        "0": "You enjoy a crowd and you enjoy leaving it.",
    },
    "order": {
        "+": dict(strength="You like to know what's coming, and you start early.",
                  watch="When a plan changes late, it can bother you more than it bothers others.",
                  tip="Leave one gap in every plan on purpose, for whatever turns up.",
                  easy="You're likely to remember whose turn it is.",
                  need="A heads-up when something in the room is going to change."),
        "-": dict(strength="You're comfortable deciding as you go, so a change of plan doesn't bother you much.",
                  watch="Leaving things open can mean a rush at the end, sometimes for the people around you too.",
                  tip="Set your own deadline two days early and tell one friend about it.",
                  easy="You're relaxed about how and when things get done.",
                  need="Shared jobs agreed simply: who does what, on which day."),
        "0": "You plan some things and leave others open.",
    },
    "curio": {
        "+": dict(strength="You like new things, and you're willing to be a beginner.",
                  watch="Starting is the fun part. Finishing can get crowded out by the next new thing.",
                  tip="Pick one thing this semester to take all the way to finished.",
                  easy="You're up for trying a new way of doing things in the room.",
                  need="Someone who doesn't mind a new idea now and then."),
        "-": dict(strength="You stay with what you like and get to know it well.",
                  watch="You might pass by something you'd have loved because it wasn't your thing yet.",
                  tip="Once a month, go to one event you'd normally scroll past.",
                  easy="You know what you like, so it's easy to plan around you.",
                  need="Your routines left mostly alone."),
        "0": "You try new things, and you keep your old favourites.",
    },
}

# For a student whose picks lean no particular way.
BALANCED = dict(strength="You picked both sides about equally. What you do depends on the day and the people.",
                watch="Others may not know what you'd like unless you say it.",
                tip="This week, say one thing you'd like before someone asks.",
                easy="You're used to going either way on most room decisions.",
                need="A roommate who asks what you'd like, and waits for the answer.")

TYPE_INFO: dict[str, dict] = {
    "R": dict(name="Maker", line="You like things you can touch, fix and test.",
              paths=("Mechanical or civil engineering", "Robotics and hardware", "Architecture and construction",
                     "Aviation or merchant navy", "Agri-tech", "Sports science"),
              try_="join a build team: robotics, a vehicle club, or a stage crew"),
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
REPORT_NOTE = ("This describes how you answered today. It isn't a medical or psychological "
               "test, and it can change as you do.")
CAREER_NOTE = "Directions to be curious about, based on what you'd enjoy. They're not a verdict on what you can do."
