"""Deck answers -> trait scores, interest types and answer quality. Pure and deterministic.

Card answers are 0..3, left to right: 0 "totally left", 1 "a bit left", 2 "a bit right",
3 "totally right". ``None`` = not answered.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ..model import N_LEVELS, TOPIC_INDEX, UNKNOWN
from .content import CARDS, FOOTPRINT, MATCH_TRAITS, QUEST_PICKS, QUESTS, TRAIT_KEYS, TYPES

CARD_THIRDS = (-3, -1, 1, 3)         # thirds, so sums stay whole numbers here and in the browser
FAST_MS = 900               # a median below this per card can't include reading both sides
SAME_SPOT_SHARE = 0.85      # share of cards answered with the same spot
VOICE_CUT = 0.33            # voice beyond this either way reads as a clear conflict style
LOW_QUALITY = 0.25          # how much a careless-looking deck counts in matching (never shown)


@dataclass(frozen=True)
class DeckResult:
    traits: dict[str, float]        # -1..1 per trait
    types: dict[str, int]           # picks per interest type
    confidence: float               # 0..1: how much the matcher should lean on the traits
    answered: int

    def match_row(self) -> np.ndarray:
        """The relational traits as the engine reads them: shrunk towards 0 (no effect) when
        the deck looks careless or incomplete."""
        return np.array([self.traits[k] * self.confidence for k in MATCH_TRAITS], np.float32)

    # Two engine columns the survey no longer asks for (instrument 2.0). They read the deck through
    # the same confidence, so a careless or missing deck lands in the neutral middle.
    def sociability(self) -> int:
        """0 (own company) .. 4 (always with a group), from the energy cards. Used only for the
        odd-one-out risk in rooms for three."""
        return int(2 * self.traits["energy"] * self.confidence + 2.5)

    def conflict_style(self) -> int:
        """0 raises it directly, 1 hints, 2 lets it go, from the voice cards. Used only to word
        room agreements. The cut-offs are judgement."""
        v = self.traits["voice"] * self.confidence
        return 0 if v > VOICE_CUT else 2 if v < -VOICE_CUT else 1


def validate_deck(cards: dict, quests: list) -> None:
    known = {c.id for c in CARDS}
    if not isinstance(cards, dict) or not set(cards) <= known:
        raise ValueError("unknown card in the deck answers")
    for v in cards.values():
        if v is not None and not (isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= 3):
            raise ValueError("a card answer is 0, 1, 2 or 3")
    if not isinstance(quests, list) or len(quests) > len(QUESTS):
        raise ValueError("too many Saturday picks")
    for q in quests:
        if not (isinstance(q, list) and len(q) <= QUEST_PICKS and len(set(map(str, q))) == len(q)
                and all(x in TYPES for x in q)):
            raise ValueError(f"pick up to {QUEST_PICKS} different activities per Saturday")


def score_deck(cards: dict, quests: list, ms: list | None = None) -> DeckResult:
    """``cards`` {card id: 0..3 | None}; ``quests`` a list of picked type letters per screen;
    ``ms`` optional milliseconds spent per answered card (used only for the quality check)."""
    validate_deck(cards, quests)
    sums = {k: 0 for k in TRAIT_KEYS}
    n = {k: 0 for k in TRAIT_KEYS}
    values = []
    for c in CARDS:
        v = cards.get(c.id)
        if v is None:
            continue
        s = CARD_THIRDS[v] * (1 if c.plus_side == "right" else -1)
        sums[c.trait] += s
        n[c.trait] += 1
        values.append(v)
    traits = {k: round(sums[k] / (3 * n[k]), 4) if sums[k] else 0.0 for k in TRAIT_KEYS}
    types = {t: sum(t in q for q in quests) for t in TYPES}
    conf = len(values) / len(CARDS)
    if values and max(values.count(v) for v in range(4)) >= SAME_SPOT_SHARE * len(CARDS):
        conf *= LOW_QUALITY
    times = [m for m in (ms or []) if isinstance(m, (int, float)) and not isinstance(m, bool) and m >= 0]
    if len(times) >= len(CARDS) // 2 and float(np.median(times)) < FAST_MS:
        conf *= LOW_QUALITY
    return DeckResult(traits, types, round(conf, 4), len(values))


def footprint(behaviour) -> list[dict]:
    """What a roommate would notice, per area, on a 0..4 scale (engine behaviour row in).
    ``None`` = the student wasn't sure."""
    out = []
    for key, label, topics in FOOTPRINT:
        lv = [round(4 * int(behaviour[TOPIC_INDEX[k]]) / int(N_LEVELS[TOPIC_INDEX[k]] - 1), 4)
              for k in topics if int(behaviour[TOPIC_INDEX[k]]) != UNKNOWN]
        out.append({"key": key, "label": label, "level": int(max(lv) + 0.5) if lv else None})
    return out
