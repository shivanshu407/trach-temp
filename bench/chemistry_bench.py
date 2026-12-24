"""What does "who lives well together" cost in everyday friction? (docs §12.14, §19.4)

    python -m bench.chemistry_bench

1,000 fictional students, two per room, three seeds. Students are placed on *reported* answers
(the misreporting world of trach/sim) and rooms are judged on friction, on the four chemistry
parts, and on disruption in the simulated world. That world knows nothing about chemistry, so
its disruption column can only show harm, never benefit.
"""
from __future__ import annotations

import json
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from trach.pipeline import run_job
from trach.scoring import Scorer, ScoringConfig
from trach.sim.world import World, expected_outcomes, report
from trach.synth import make_cohort, make_rooms

OUT = Path(__file__).with_name("chemistry_results.json")
W = World(alpha=-3.1)
N, SEEDS = 1000, (1, 2, 3)
ARMS = [("random pairs", None, 0), ("house rules only", 0.0, 8), ("+ chemistry x1", 1.0, 8),
        ("+ chemistry x3 (product setting)", 3.0, 8), ("+ chemistry x6", 6.0, 8)]


def one(args):
    (label, weight, robust), seed = args
    truth = make_cohort(N, seed=seed, unknown_rate=0.0)
    rep = report(truth, W, seed)
    t0 = time.perf_counter()
    if weight is None:
        groups = [tuple(sorted(g)) for g in np.random.default_rng(seed).permutation(N).reshape(-1, 2).tolist()]
    else:
        cfg = ScoringConfig(robust_samples=robust, chemistry=weight)
        groups = run_job(rep, make_rooms(N, triple_share=0.0), cfg, time_limit=60, workers=1).solve.groups
    secs = time.perf_counter() - t0
    sc = Scorer(rep)
    idx = np.array(groups)
    gs, ch = sc.score(idx), sc.chemistry(idx)
    ok = gs.feasible
    out = expected_outcomes(truth, sc, [g for g, f in zip(groups, ok) if f], W, seed=seed)
    s = rep.traits[idx]
    return label, {
        "placed": 2 * len(groups), "seconds": secs,
        "rooms_past_reported_firm_limit": float((~ok).mean()),
        "mean_burden": float(gs.burden[ok].mean()), "p90_burden": float(np.quantile(gs.burden[ok], .9)),
        "chemistry_units": float(ch.units().mean()),
        "both_strong_leaders": float(((s[:, 0, 0] > .5) & (s[:, 1, 0] > .5)).mean()),
        "opposite_closeness": float((np.abs(s[:, 0, 1] - s[:, 1, 1]) > 1).mean()),
        "share_an_interest": float(((rep.interests[idx[:, 0]] & rep.interests[idx[:, 1]]) > 0).mean()),
        "disruption_in_feasible_rooms": float(out["student_disruption"])}


def main():
    jobs = [(a, s) for a in ARMS for s in SEEDS]
    acc: dict[str, list] = {a[0]: [] for a in ARMS}
    with ProcessPoolExecutor(4) as ex:
        for label, r in ex.map(one, jobs):
            acc[label].append(r)
    res = {"n": N, "seeds": list(SEEDS),
           "arms": [{"arm": k, **{f: float(np.mean([r[f] for r in v])) for f in v[0]}} for k, v in acc.items()]}
    OUT.write_text(json.dumps(res, indent=2))
    for a in res["arms"]:
        print({k: round(v, 3) if isinstance(v, float) else v for k, v in a.items()})


if __name__ == "__main__":
    main()
