"""Who lives well together: a preference among rooms that work, never a reason to cross a limit."""
import numpy as np
import pytest

from trach import chemistry
from trach.model import INTENSITY, N_LEVELS, T, UNKNOWN, Cohort, Room
from trach.pipeline import run_job
from trach.scoring import Scorer, ScoringConfig
from trach.synth import make_cohort

ON = ScoringConfig(chemistry=chemistry.PRODUCT_WEIGHT)
PAIR = np.array([[0, 1]])


def cohort(traits, interests=None, **kw):
    """Students with the same easy-going habits, so only chemistry can tell rooms apart."""
    n = len(traits)
    grid = lambda v: np.tile(np.asarray(v, np.int8), (n, 1))  # noqa: E731
    base = dict(behaviour=grid([1] * T), flex=grid([1] * T), pref=grid([2] * 7 + [0]), acc=grid([*(N_LEVELS[:-1] - 1), 4]), weight=grid([1] * T))
    c = Cohort(np.array([f"S{i}" for i in range(n)]), **(base | kw), sociability=np.full(n, 2, np.int8),
               interests=np.array(interests or [0] * n, np.uint16), conflict_style=np.zeros(n, np.int8), traits=np.array(traits, np.float32))
    c.validate()
    return c


def cost(traits, interests=None, cfg=ON):
    return int(Scorer(cohort(traits, interests), cfg).score(PAIR).cost[0])


def test_two_leaders_cost_more_than_a_leader_and_a_follower():
    lead, follow = [.9, 0, 0], [-.9, 0, 0]
    assert cost([lead, follow]) < cost([lead, [0, 0, 0]]) < cost([lead, lead])
    assert cost([follow, follow]) == cost([lead, lead]), "nobody deciding is no better than both"


def test_a_similar_wish_for_closeness_costs_less():
    friend, own = [0, .9, 0], [0, -.9, 0]
    assert cost([friend, friend]) == cost([own, own]) < cost([friend, [0, 0, 0]]) < cost([friend, own])


def test_only_two_quiet_ones_cost_extra_when_something_is_wrong():
    early, late = [0, 0, .9], [0, 0, -.9]
    assert cost([early, late]) == cost([early, early]) < cost([late, late])


def test_shared_interests_help_and_rare_ones_help_more():
    masks = np.array([1] * 8 + [3, 3], np.int64)            # interest 0 is everyone's, interest 1 is two people's
    bits = chemistry.interest_bits(masks)
    assert bits[1] > bits[0]
    part = lambda a, b: chemistry.parts(np.zeros((10, 3)), masks, np.array([[a, b]]), bits).interests[0]  # noqa: E731
    assert part(8, 9) < part(0, 1) < 1
    assert chemistry.shared_interests(masks, (8, 9), bits) == [chemistry.INTERESTS[1], chemistry.INTERESTS[0]]


def test_every_part_is_bounded_and_the_order_of_roommates_does_not_matter():
    rng = np.random.default_rng(0)
    tr, masks = rng.uniform(-1, 1, (60, 3)), rng.integers(0, 1 << 16, 60)
    for g in (2, 3):
        idx = np.array([rng.choice(60, g, replace=False) for _ in range(300)])
        p = chemistry.parts(tr, masks, idx)
        for x in (p.steer, p.close, p.voice, p.interests):
            assert (x >= 0).all() and (x <= 1).all()
        assert (p.units() <= chemistry.MAX_UNITS).all()
        assert np.allclose(p.units(), chemistry.parts(tr, masks, idx[:, ::-1]).units())


def test_off_by_default_so_the_published_ruleset_is_unchanged():
    assert ScoringConfig().chemistry == 0
    c = make_cohort(60, 4)
    assert c.traits is not None
    bare = c.subset(np.arange(c.n))
    bare.traits = None
    idx = np.stack(np.triu_indices(c.n, 1), 1)
    a, b = Scorer(c).score(idx), Scorer(bare).score(idx)
    assert (a.cost == b.cost).all() and (a.feasible == b.feasible).all()
    assert (Scorer(bare, ON).score(idx).cost == a.cost).all(), "not measured: no effect even when on"


def test_chemistry_never_changes_which_rooms_are_possible():
    c = make_cohort(80, 5)
    idx = np.stack(np.triu_indices(c.n, 1), 1)
    a, b = Scorer(c).score(idx), Scorer(c, ScoringConfig(chemistry=1000.0)).score(idx)
    assert not a.feasible.all()
    for f in ("feasible", "review", "norms", "burden", "change", "tol"):
        assert np.array_equal(getattr(a, f), getattr(b, f)), f


@pytest.mark.parametrize("beds", [2, 3])
def test_perfect_company_never_buys_a_crossed_firm_limit(beds):
    # A made-for-each-other pair where one can't take the other's late nights, among bland strangers.
    n = 6
    traits = [[.9, .9, .9], [-.9, .9, .9]] + [[.9, -.9, -.9]] * (n - 2)
    beh, acc = np.ones((n, T), np.int8), np.tile(np.array([*(N_LEVELS[:-1] - 1), 4], np.int8), (n, 1))
    beh[0, 0], acc[1, 0] = 4, 1
    c = cohort(traits, [0b1111, 0b1111] + [0] * (n - 2), behaviour=beh, flex=beh.copy(), acc=acc, pref=np.minimum(acc, [1] * 7 + [0]).astype(np.int8))
    assert not Scorer(c, ON).score(PAIR).feasible[0]
    job = run_job(c, [Room(f"R{k}", beds) for k in range(n // beds)], ScoringConfig(chemistry=1000.0), workers=1)
    assert job.solve.placed == n and not any({0, 1} <= set(g) for g in job.solve.groups)


def test_no_placed_room_crosses_a_firm_limit_with_chemistry_on():
    c = make_cohort(80, 6)
    job = run_job(c, [Room(f"R{k}", 2) for k in range(40)], ScoringConfig(chemistry=50.0), workers=1)
    gs = Scorer(c).score(np.array(job.solve.groups))
    assert gs.feasible.all()
    for g, norm in zip(job.solve.groups, gs.norms):
        for me, other in (g, g[::-1]):
            for t in np.flatnonzero(INTENSITY):
                if c.behaviour[other, t] != UNKNOWN and not gs.review.any():
                    assert min(c.behaviour[other, t], norm[t]) <= c.acc[me, t]


def test_unanswered_students_neither_gain_nor_lose_by_chemistry():
    blank = [0, 0, 0]
    sure = [[.9, -.9, .9], [-.9, -.9, .9], [0, -.9, 0]]
    p = chemistry.parts(np.array([blank, blank, *sure]), np.zeros(5, np.int64), np.array([[0, 1]]))
    assert p.steer[0] == p.close[0] == p.voice[0] == 0
    c = cohort([blank] * 4)
    idx = np.array([[0, 1], [0, 2], [1, 3], [2, 3]])
    assert len(set(Scorer(c, ON).score(idx).cost.tolist())) == 1, "no pair of them is preferred"


def test_the_placement_prefers_people_who_live_well_together():
    traits = [[.9, .8, .5], [.9, .8, .5], [-.9, .8, .5], [-.9, .8, .5]]
    job = run_job(cohort(traits), [Room("1", 2), Room("2", 2)], ON, workers=1)
    assert all(len({x > 1 for x in g}) == 2 for g in job.solve.groups), "each room gets one who leads and one who's easy"
