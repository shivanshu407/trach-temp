"""Segregation audit: the index means what the docs say it means."""
from __future__ import annotations

import numpy as np

from trach.fairness import carriers, neutralise, segregation, soften_firm, synthetic_groups
from trach.model import N_LEVELS, TOPIC_INDEX as TI
from trach.synth import make_cohort


def test_full_separation_scores_one_and_random_scores_about_zero():
    labels = np.array([0] * 300 + [1] * 300)
    separated = [(i, i + 1) for i in range(0, 600, 2)]
    assert segregation(separated, labels).isolation_index == 1.0
    rng = np.random.default_rng(0)
    vals = []
    for _ in range(50):
        p = rng.permutation(600)
        vals.append(segregation([(p[i], p[i + 1]) for i in range(0, 600, 2)], labels).isolation_index)
    assert abs(np.mean(vals)) < 0.02


def test_synthetic_groups_follow_the_answer_they_are_tied_to_and_keep_their_size():
    c = make_cohort(2000, seed=3)
    for k, v in carriers(c).items():
        lab = synthetic_groups(c, 3, k)
        low = v < np.median(v) if (v < np.median(v)).any() else v == v.min()
        assert lab[low].mean() > lab[~low].mean() + 0.2, k
        assert abs(lab.mean() - .35) < .04, k


def test_neutralise_and_soften_only_touch_their_topic():
    c = make_cohort(50, seed=4)
    t = TI["late_talk"]
    n = neutralise(c, "late_talk")
    s = soften_firm(c, "late_talk")
    assert (n.acc[:, t] == N_LEVELS[t] - 1).all() and (s.acc[:, t] == N_LEVELS[t] - 1).all()
    other = [k for k in range(c.acc.shape[1]) if k != t]
    assert (n.acc[:, other] == c.acc[:, other]).all() and (s.pref == c.pref).all()
