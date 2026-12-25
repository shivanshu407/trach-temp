"""Segregation audit benchmark (docs §13.3).

    python -m bench.fairness_bench            # ~10 min
    python -m bench.fairness_bench --seeds 1

Which group differs on which habit is unknown before a real campus is measured, so the audit
tries every answer the matcher reads: a fictional group that goes with that answer alone. How
much more same-group rooming does matching produce than random placement, does the "who lives
well together" term (chemistry) add to it, and what do the product responses to the worst
carrier cost in friction?
"""
from __future__ import annotations

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from trach.fairness import carriers, limits_only, neutralise, segregation, soften_firm, synthetic_groups
from trach.model import INTENSITY, TOPICS
from trach.pipeline import run_job
from trach.scoring import Scorer, ScoringConfig
from trach.sim.world import random_groups
from trach.synth import make_cohort, make_rooms

OUT = Path(__file__).with_name("fairness_results.json")
N = 600
WEIGHTS = (0.0, 1.0, 3.0)
LABELS = {t.key: t.label for t in TOPICS} | {
    "cards: steer": "Cards: making plans", "cards: close": "Cards: sharing a room",
    "cards: voice": "Cards: when something annoys you", "one interest": "One interest (say, a sport)"}


def judge(c, groups):
    """Friction and firm-limit crossings judged on the *full* original answers."""
    sc = Scorer(c)
    bad, b = 0, []
    for sz in (2, 3):
        gl = [g for g in groups if len(g) == sz]
        if gl:
            r = sc.score(np.array(gl))
            bad += int((~r.feasible).sum())
            b.append(r.burden[r.feasible].ravel())
    return {"rooms_crossing_firm_limit_pct": round(100 * bad / len(groups), 1),
            "mean_burden": round(float(np.concatenate(b).mean()), 3)}


def one(seed):
    """All placements of one cohort: chemistry at each weight, then each topic's three responses
    (switched off, no firm limit, firm limits only) with chemistry off."""
    c = make_cohort(N, seed=seed)
    rooms = make_rooms(N)
    place = lambda d, w=0.0: run_job(d, rooms, ScoringConfig(chemistry=w), time_limit=60, workers=1).solve.groups  # noqa: E731
    # Random placement varies a lot from one shuffle to the next: average 20 shuffles.
    rand = [random_groups(N, rooms, seed * 1000 + d) for d in range(20)]
    arms = {f"chemistry x{w:g}": place(c, w) for w in WEIGHTS}
    out = {"carriers": {}, "responses": {}, "friction": {k: judge(c, g) for k, g in arms.items()}}
    labels = {k: synthetic_groups(c, seed, k) for k in carriers(c)}
    index = lambda g, k: segregation(g, labels[k]).isolation_index  # noqa: E731
    for k in labels:
        out["carriers"][k] = {"random": float(np.mean([index(g, k) for g in rand]))} | {a: index(g, k) for a, g in arms.items()}
    for t, topic in enumerate(TOPICS):
        k = topic.key
        ways = {"as it is": arms["chemistry x0"], "switched off": place(neutralise(c, k))}
        if INTENSITY[t]:
            ways |= {"preference only, no firm limit": place(soften_firm(c, k)),
                     "firm limits only, no preference pull": place(limits_only(c, k))}
        out["responses"][k] = {a: {"isolation_index": index(g, k), **judge(c, g)} for a, g in ways.items()}
    print("fairness", seed, {k: round(v["chemistry x0"], 3) for k, v in out["carriers"].items()}, flush=True)
    return out


def mean(xs):
    return {k: mean([x[k] for x in xs]) for k in xs[0]} if isinstance(xs[0], dict) else float(np.mean(xs))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", type=int, default=3)
    a = ap.parse_args()
    seeds = list(range(1, a.seeds + 1))
    with ProcessPoolExecutor(3) as ex:
        res = mean(list(ex.map(one, seeds)))
    res = {"n_students": N, "seeds": seeds, "labels": LABELS,
           "group_model": "35% of students in the group; the third lowest on the answer belong to it with probability 0.7",
           **res}
    OUT.write_text(json.dumps(res, indent=2))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
