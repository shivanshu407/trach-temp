"""Regenerate web/roomverse/js/data.js from this repo's trach modules.

    python web/roomverse/tools/gen_data.py           # rewrite js/data.js
    python web/roomverse/tools/gen_data.py --check   # exit 1 if js/data.js is out of date

``SV.DATA.TRACH`` is a JSON dump of trach/model.py, trach/instrument/{items,adaptive,bws}.py,
trach/scoring.py and trach/explain.py, so every string the student reads is the reference text
byte for byte. The Room-Verse extras (personas, progress-only badges, scene glue) live in
``data_tail.js`` next to this file and are appended unchanged. Instrument text changes bump
``INSTRUMENT_VERSION``; rerun this script afterwards (tests/test_roomverse_parity.py checks it).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOMVERSE = HERE.parent
REPO = ROOMVERSE.parent.parent
DATA_JS = ROOMVERSE / "js" / "data.js"
TAIL_JS = HERE / "data_tail.js"

if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))


def trach_data() -> dict:
    import numpy as np

    from trach import explain, model, scoring
    from trach.instrument import adaptive, bws, items

    items.check_content()
    cfg = scoring.ScoringConfig()
    topics = [dict(key=t.key, label=t.label, kind=t.kind, channel=t.channel, levels=list(t.levels),
                   aggregate=t.aggregate, per_month=list(t.per_month)) for t in model.TOPICS]
    content = {k: dict(key=c.key, scene=c.scene, behaviour_q=c.behaviour_q, behaviour_opts=list(c.behaviour_opts),
                       tolerance_q=c.tolerance_q, ruler=list(c.ruler), flex_q=c.flex_q, flex_opts=list(c.flex_opts),
                       norm_phrase=list(c.norm_phrase), self_phrase=list(c.self_phrase),
                       shared_tol_opts=list(c.shared_tol_opts)) for k, c in items.CONTENT.items()}
    return dict(
        source="trach-temp trach/ (instrument " + items.INSTRUMENT_VERSION + ")",
        INSTRUMENT_VERSION=items.INSTRUMENT_VERSION,
        UNKNOWN=model.UNKNOWN, TOPICS=topics, CHANNELS=list(model.CHANNELS),
        NOT_SURE_LABEL=items.NOT_SURE_LABEL, INTRO=items.INTRO, SECONDS=items.SECONDS,
        INTRO_SECONDS=items.INTRO_SECONDS, REVIEW_SECONDS=items.REVIEW_SECONDS, FIXED_SECONDS=items.FIXED_SECONDS,
        STORY=[[c, list(ks)] for c, ks in items.STORY], STORY_ORDER=list(items.STORY_ORDER),
        CHAPTERS=list(items.CHAPTERS),
        CONTENT=content, BWS_PROMPT=items.BWS_PROMPT, BWS_TIEBREAK_PROMPT=items.BWS_TIEBREAK_PROMPT,
        BWS_LABELS=items.BWS_LABELS, SOCIABILITY_Q=items.SOCIABILITY_Q, SOCIABILITY_OPTS=list(items.SOCIABILITY_OPTS),
        CONFLICT_Q=items.CONFLICT_Q, CONFLICT_OPTS=list(items.CONFLICT_OPTS), INTERESTS_Q=items.INTERESTS_Q,
        INTERESTS=list(items.INTERESTS),
        FIRM_BUDGET=adaptive.FIRM_BUDGET, TAU_QUANTILE=adaptive.TAU_QUANTILE, SLEEP_MIN_HOURS=adaptive.SLEEP_MIN_HOURS,
        MAX_PROMPTS_PER_CHECK=adaptive.MAX_PROMPTS_PER_CHECK, LIGHTS_OFF_HOUR=list(adaptive.LIGHTS_OFF_HOUR),
        ALARM_HOUR=list(adaptive.ALARM_HOUR), EDITABLE=list(adaptive.EDITABLE),
        EXPECTED_FLEX_RATE=adaptive.EXPECTED_FLEX_RATE, EXPECTED_TIEBREAK=adaptive.EXPECTED_TIEBREAK,
        DEFAULT_PRIORS=dict(tau=adaptive.DEFAULT_PRIORS.tau.tolist(),
                            pref_typical=adaptive.DEFAULT_PRIORS.pref_typical.tolist(),
                            n=adaptive.DEFAULT_PRIORS.n, source=adaptive.DEFAULT_PRIORS.source),
        N_ITEMS=bws.N_ITEMS, BLOCK_SIZE=bws.BLOCK_SIZE, N_SCREENS=bws.N_SCREENS, TIER_QUOTA=list(bws.TIER_QUOTA),
        MAX_TIEBREAK=bws.MAX_TIEBREAK, DEFAULT_DESIGN=[list(b) for b in bws.DEFAULT_DESIGN],
        INF_COST=int(np.iinfo(np.int32).max),
        PHI_SCALE=scoring.PHI_SCALE, REVIEW_PENALTY=scoring.REVIEW_PENALTY, RISK_PER_UNKNOWN=scoring.RISK_PER_UNKNOWN,
        ISOLATION_PENALTY=scoring.ISOLATION_PENALTY,
        SCORING=dict(gamma=cfg.gamma, channel_rest_factor=cfg.channel_rest_factor, isolation=cfg.isolation,
                     change_weight=cfg.change_weight, isolation_weight=cfg.isolation_weight, version=cfg.version,
                     robust_samples=0),
        STYLE={str(k): v for k, v in explain.STYLE.items()},
    )


def build() -> str:
    """The full text of js/data.js for the current repo."""
    data = trach_data()
    head = ("/* SV.DATA v3 — survey + matching content for Into the Room-Verse.\n"
            "   SV.DATA.TRACH is GENERATED from " + data["source"] + " (trach/model.py, trach/instrument/items.py,\n"
            "   adaptive.py, bws.py, scoring.py, explain.py) by a JSON dump: every string is the reference text,\n"
            "   byte for byte. Do not hand-edit it; regenerate with `python web/roomverse/tools/gen_data.py`\n"
            "   (instrument text changes bump INSTRUMENT_VERSION). Below it: Room-Verse extras from\n"
            "   tools/data_tail.js (personas, progress-only badges/ranks, scene glue). Classic script. */\n"
            "(function () {\n  'use strict';\n  var SV = (window.SV = window.SV || {});\n  var TRACH = ")
    body = json.dumps(data, ensure_ascii=False, indent=1).replace("\n", "\n  ")
    return head + body + ";\n" + TAIL_JS.read_text(encoding="utf-8")


def main(argv: list[str]) -> int:
    text = build()
    if "--check" in argv:
        current = DATA_JS.read_text(encoding="utf-8") if DATA_JS.exists() else ""
        if current != text:
            print(f"{DATA_JS} is out of date; run python {Path(__file__).relative_to(REPO)}")
            return 1
        print(f"{DATA_JS.relative_to(REPO)} is up to date")
        return 0
    DATA_JS.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {DATA_JS.relative_to(REPO)} ({len(text.encode('utf-8'))} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
