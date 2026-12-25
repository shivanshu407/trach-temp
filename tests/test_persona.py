"""The deck and the report: balanced, robust to careless answers, complete, and never unkind."""
import re
from itertools import product

import numpy as np
import pytest

from trach.model import N_LEVELS, T, UNKNOWN
from trach.persona import build_report, content, score_deck
from trach.persona.content import CARDS, PERSONAS, QUESTS, TRAIT_KEYS, TYPES

QUESTS_ANY = [["R", "I"]] * len(QUESTS)


def deck(signs, strength=3):
    """Card answers of someone who always picks their end: signs maps trait -> +1, 0 or -1."""
    out = {}
    for k, c in enumerate(CARDS):
        s = signs.get(c.trait, 0) or (0.01 if sum(x.trait == c.trait for x in CARDS[:k]) % 2 else -0.01)
        right = (s > 0) == (c.plus_side == "right")
        far = strength if abs(s) == 1 else 2
        out[c.id] = far if right else 3 - far
    return out


def every_sign():
    for combo in product((1, 0, -1), repeat=len(TRAIT_KEYS)):
        yield dict(zip(TRAIT_KEYS, combo))


def strings(x):
    if isinstance(x, str):
        yield x
    elif isinstance(x, dict):
        for v in x.values():
            yield from strings(v)
    elif isinstance(x, (list, tuple)):
        for v in x:
            yield from strings(v)


def test_the_deck_is_balanced():
    content.check_deck()


@pytest.mark.parametrize("spot", range(4))
def test_always_tapping_one_side_scores_near_zero_and_hardly_counts(spot):
    d = score_deck({c.id: spot for c in CARDS}, QUESTS_ANY)
    assert max(abs(v) for v in d.traits.values()) <= 0.2 + 1e-9
    assert d.confidence <= 0.25 and np.abs(d.match_row()).max() <= 0.05 + 1e-6


def test_picking_an_end_scores_that_end():
    for signs in ({k: 1 for k in TRAIT_KEYS}, {k: -1 for k in TRAIT_KEYS}):
        assert score_deck(deck(signs), QUESTS_ANY).traits == {k: float(v) for k, v in signs.items()}
    mild = score_deck(deck({k: 1 for k in TRAIT_KEYS}, 2), QUESTS_ANY).traits
    assert all(0 < v < 0.5 for v in mild.values())


def test_cards_fill_in_free_time_and_conflict_style_and_a_careless_deck_stays_neutral():
    loud, quiet = (score_deck(deck({"energy": s, "voice": s}), []) for s in (1, -1))
    assert (loud.sociability(), loud.conflict_style()) == (4, 0)
    assert (quiet.sociability(), quiet.conflict_style()) == (0, 2)
    for d in (score_deck({}, []), score_deck(deck({}), []), *(score_deck({c.id: v for c in CARDS}, []) for v in range(4))):
        assert (d.sociability(), d.conflict_style()) == (2, 1)


def test_saying_it_or_showing_it_is_for_the_report_only():
    assert "mend" in TRAIT_KEYS and "mend" not in content.MATCH_TRAITS
    a, b = (score_deck(deck({"mend": s}), []).match_row() for s in (1, -1))
    assert (a == b).all()


def test_a_rushed_deck_counts_less_but_a_quick_reader_is_not_punished_for_one_card():
    cards = deck({k: 1 for k in TRAIT_KEYS})
    calm = score_deck(cards, QUESTS_ANY, [3000] * len(CARDS))
    rushed = score_deck(cards, QUESTS_ANY, [300] * len(CARDS))
    assert calm.confidence == 1 and rushed.confidence == 0.25 and rushed.traits == calm.traits
    assert score_deck(cards, QUESTS_ANY, [300] + [3000] * (len(CARDS) - 1)).confidence == 1


def test_a_half_finished_deck_counts_by_how_much_was_answered():
    cards = deck({k: 1 for k in TRAIT_KEYS})
    half = {c.id: cards[c.id] for c in CARDS[: len(CARDS) // 2]}
    assert score_deck(half, []).confidence == 0.5
    empty = score_deck({}, [])
    assert empty.confidence == 0 and not empty.match_row().any()


def test_invalid_deck_answers_are_refused():
    for cards, quests in (({"x": 1}, []), ({"steer1": 4}, []), ({"steer1": True}, []), ({"steer1": 1.0}, []), ([], []),
                          ({}, [["R", "R"]]), ({}, [["R", "I", "A"]]), ({}, [["Z"]]), ({}, [[]] * 99), ({}, "R")):
        with pytest.raises(ValueError):
            score_deck(cards, quests)


def assert_complete(r):
    assert all(r["persona"][k].strip() for k in ("id", "name", "line", "blurb"))
    assert len(r["traits"]) == len(TRAIT_KEYS) and len({t["key"] for t in r["traits"]}) == len(TRAIT_KEYS)
    for k, n in (("strengths", 3), ("watch", 3), ("tips", 3), ("easy", 2), ("need", 2)):
        assert 1 <= len(r[k]) == len(set(r[k])) <= n, k
    assert len(r["strengths"]) == len(r["watch"]) == len(r["tips"])
    assert r["footprint_note"] and r["note"] and r["careers"]["note"]
    assert all(s.strip() for s in strings({k: r[k] for k in ("traits", "strengths", "watch", "tips", "easy", "need", "footprint")}))


def test_a_balanced_student_is_not_given_leanings_they_never_showed():
    r = build_report(score_deck({}, []))
    leaning = {end[part] for ends in content.POLES.values() for side, end in ends.items() if side != "0" for part in content.BALANCED}
    for k in ("strengths", "watch", "tips", "easy", "need"):
        assert len(r[k]) == 1 and not set(r[k]) & leaning, k


def test_the_report_is_complete_for_every_combination_of_traits():
    seen, behaviour = set(), [1] * 7 + [2]
    for signs in every_sign():
        r = build_report(score_deck(deck(signs), QUESTS_ANY), behaviour)
        assert_complete(r)
        seen.add(r["persona"]["id"])
    assert seen == {p["id"] for p in PERSONAS.values()} and len(seen) == 8


def test_the_report_is_complete_for_every_pair_of_interests_and_when_unsure():
    for a, b in product(TYPES, TYPES):
        picks = [[a, b] if a != b else [a]] * len(QUESTS)
        r = build_report(score_deck(deck({}), picks), [UNKNOWN] * T)
        assert_complete(r)
        c = r["careers"]
        assert {t["code"] for t in c["types"]} == {a, b} and len(c["paths"]) >= 3 and c["tries"]
    assert_complete(build_report(score_deck({}, [])))
    for beh in ([0] * T, (N_LEVELS - 1).tolist()):
        assert all(f["word"] for f in build_report(score_deck(deck({}), QUESTS_ANY), beh)["footprint"])


UNKIND = re.compile(r"\b(bad|worse|worst|weak(ness\w*)?|lazy|selfish|rude|dirty|flaw\w*|fault|fail\w*|problem\w*|negative|poor(ly)?|"
                    r"toxic|difficult|annoying|immature|careless|boring|antisocial|loner|bossy|needy|clingy|shy|aloof|cold|"
                    r"abnormal|disorder|anxi\w+|depress\w+|introvert\w*|extrovert\w*|should have|must)\b"
                    r"|\byou('re| are| can be| seem)( \w+){0,2} (messy|wrong)\b", re.I)


def test_no_report_text_calls_anyone_bad():
    texts = set()
    for signs in every_sign():
        r = build_report(score_deck(deck(signs), QUESTS_ANY), [4, 4, 4, 4, 4, 3, 3, 4])
        texts |= set(strings(r))
    for a, b in product(TYPES, TYPES):
        texts |= set(strings(build_report(score_deck({}, [[a, b] if a != b else [a]]))))
    texts |= set(strings([content.FOOTPRINT_WORDS, content.BALANCED, content.POLES, content.PERSONAS]))
    hits = {t: m.group(0) for t in texts if (m := UNKIND.search(t))}
    assert not hits, hits


def test_no_card_or_report_asks_or_says_anything_about_identity_or_health():
    text = " ".join([c.stem + " " + c.left + " " + c.right for c in CARDS] + list(strings([content.POLES, content.PERSONAS]))).lower()
    assert not re.search(r"\b(caste|religio\w+|temple|church|mosque|pray\w*|mother tongue|income|salary|disab\w+|therap\w+|medic\w+|gay|gender)\b", text)
