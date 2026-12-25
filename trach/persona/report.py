"""The student's own report (design §19.3). The browser builds the same object from the same
data (web/app/shared/persona.js); tests compare the two."""
from __future__ import annotations

from .content import (BALANCED, CAREER_NOTE, FOOTPRINT_NOTE, FOOTPRINT_WORDS, PERSONAS, POLES, REPORT_NOTE, TRAITS,
                      TYPE_INFO, TYPES)
from .score import DeckResult, footprint

CLEAR = 0.25        # below this a trait reads as "a bit of both"
N_POINTS = 3


def persona_key(traits: dict[str, float]) -> str:
    return "".join("+" if traits[k] > 0 else "-" for k in ("steer", "close", "energy"))


def build_report(deck: DeckResult, behaviour=None) -> dict:
    tr = deck.traits
    # Strongest traits first; ties keep the order of TRAITS. A trait without a clear lean isn't
    # written up as one, and someone without any clear lean gets the lines for that.
    order = sorted(range(len(TRAITS)), key=lambda i: (-abs(tr[TRAITS[i].key]), i))
    top = [TRAITS[i].key for i in order if abs(tr[TRAITS[i].key]) >= CLEAR][:N_POINTS]
    lines = lambda part, keys: [pole(k)[part] for k in keys] or [BALANCED[part]]  # noqa: E731
    pole = lambda k: POLES[k]["+" if tr[k] > 0 else "-"]  # noqa: E731
    rows = []
    for t in TRAITS:
        s = tr[t.key]
        clear = abs(s) >= CLEAR
        rows.append({"key": t.key, "label": t.label, "minus": t.minus, "plus": t.plus, "score": s,
                     "side": (t.plus if s > 0 else t.minus) if clear else "A bit of both",
                     "text": pole(t.key)["strength"] if clear else POLES[t.key]["0"]})
    types = sorted(range(len(TYPES)), key=lambda i: (-deck.types[TYPES[i]], i))
    picked = [TYPES[i] for i in types if deck.types[TYPES[i]] > 0][:3]
    paths: list[str] = []
    for code, take in zip(picked, (3, 2, 1)):
        paths += [p for p in TYPE_INFO[code]["paths"] if p not in paths][:take]
    feet = []
    if behaviour is not None:
        feet = [dict(f, word="not sure" if f["level"] is None else FOOTPRINT_WORDS[f["level"]])
                for f in footprint(behaviour)]
    return {
        "persona": PERSONAS[persona_key(tr)],
        "traits": rows,
        "strengths": lines("strength", top),
        "watch": lines("watch", top),
        "tips": lines("tip", top),
        "easy": lines("easy", top[:2]),
        "need": lines("need", [k for k in ("close", "voice") if abs(tr[k]) >= CLEAR]),
        "footprint": feet, "footprint_note": FOOTPRINT_NOTE,
        "careers": {"types": [{"code": c, "name": TYPE_INFO[c]["name"], "line": TYPE_INFO[c]["line"]} for c in picked],
                    "paths": paths, "tries": [TYPE_INFO[c]["try_"] for c in picked[:2]], "note": CAREER_NOTE},
        "note": REPORT_NOTE,
    }
