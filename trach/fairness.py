"""Segregation / proxy-discrimination audit (docs §13.3).

Lifestyle matching can rebuild identity-based enclaves without ever seeing identity: if
schedules, calls home or guest habits correlate with religion, caste, region or language, then
"compatible" rooms can also be homogeneous rooms. Matching never uses identity. The audit
does, on separately stored, opt-in, access-restricted data, to measure and attribute that
effect:

  * exposure        - average share of a student's roommates who share their group
  * isolation index - exposure rescaled so random placement = 0 and full separation = 1
  * attribution     - which answer carries it. Before real data exists we don't know which habit
                      goes with which group on a campus, so the benchmark tries every one: a
                      fictional group that differs on that answer alone (``synthetic_groups``)

The policy response to a high index is to change the *proxy* (drop the topic, keep only its firm
limits, or keep it out of the importance ranking, as food is), never to add identity to
matching.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .model import INTENSITY, N_LEVELS, TOPIC_INDEX, TOPICS, Cohort
from .persona.content import MATCH_TRAITS


def carriers(c: Cohort) -> dict[str, np.ndarray]:
    """Every answer matching reads that a group could differ on, as one number per student."""
    # A shared setting's own row is the setting; for the rest, what the student prefers of others.
    out = {t.key: (c.pref if INTENSITY[k] else c.behaviour)[:, k].astype(float) for k, t in enumerate(TOPICS)}
    if c.traits is not None:
        out |= {f"cards: {k}": c.traits[:, i].astype(float) for i, k in enumerate(MATCH_TRAITS)}
    return out | {"one interest": -(c.interests.astype(np.int64) & 1).astype(float)}


def synthetic_groups(c: Cohort, seed: int = 0, carrier: str = "early_alarm", strength: float = 0.7,
                     share: float = 0.35) -> np.ndarray:
    """A fictional binary group label that goes with one answer (a stand-in for any identity
    attribute that answer can proxy). The ``share`` of students lowest on ``carrier`` (ties
    drawn at random) belong to group 1 with probability ``strength``; everyone else just often
    enough to keep the overall share at ``share``."""
    rng = np.random.default_rng(seed + 70_000)
    order = np.lexsort((rng.random(c.n), carriers(c)[carrier]))
    lean = np.zeros(c.n, bool)
    lean[order[:round(share * c.n)]] = True
    p_other = share * (1 - strength) / (1 - share)
    return (rng.random(c.n) < np.where(lean, strength, p_other)).astype(np.int8)


@dataclass
class Segregation:
    exposure: float          # mean share of same-group roommates
    random_exposure: float   # expected under random placement of the same students
    isolation_index: float   # (exposure - random) / (1 - random)
    homogeneous_rooms: float  # share of rooms whose members all share one group

    def as_dict(self):
        return {k: round(float(v), 4) for k, v in self.__dict__.items()}


def segregation(groups, labels: np.ndarray) -> Segregation:
    placed = np.array(sorted(s for g in groups for s in g))
    lab = labels[placed]
    n = len(placed)
    counts = np.bincount(lab, minlength=int(labels.max()) + 1)
    # Random placement: a roommate is a draw without replacement from the other n-1 students.
    rand = float(sum(k * (k - 1) for k in counts) / (n * (n - 1)))
    exp, homo = [], 0
    for g in groups:
        gl = labels[list(g)]
        for i in range(len(g)):
            others = np.delete(gl, i)
            exp.append(float((others == gl[i]).mean()))
        homo += int((gl == gl[0]).all())
    e = float(np.mean(exp))
    return Segregation(e, rand, (e - rand) / (1 - rand) if rand < 1 else 0.0, homo / len(groups))


def neutralise(c: Cohort, topic: str) -> Cohort:
    """Switch one topic off for matching: everyone tolerates everything, no importance."""
    t = TOPIC_INDEX[topic]
    d = c.subset(np.arange(c.n))
    d.pref[:, t] = N_LEVELS[t] - 1 if t != TOPIC_INDEX["fan_ac"] else 0
    d.acc[:, t] = N_LEVELS[t] - 1
    d.weight[:, t] = 1
    return d


def limits_only(c: Cohort, topic: str) -> Cohort:
    """Keep the topic's firm limits as hard constraints but drop its *preference* cost:
    the optimiser still never breaks a dealbreaker, but no longer pulls similar students
    together on this topic beyond what dealbreakers require."""
    t = TOPIC_INDEX[topic]
    d = c.subset(np.arange(c.n))
    d.pref[:, t] = d.acc[:, t]
    d.weight[:, t] = 1
    return d


def soften_firm(c: Cohort, topic: str) -> Cohort:
    """Keep the topic as a preference but remove its firm-limit option."""
    t = TOPIC_INDEX[topic]
    d = c.subset(np.arange(c.n))
    d.acc[:, t] = N_LEVELS[t] - 1
    return d
