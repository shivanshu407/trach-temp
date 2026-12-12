"""The Room-Verse browser port (web/roomverse/js/{data,game}.js) behaves exactly like the reference.

The browser runs a JavaScript port of the survey Session, the scorer and the explanations. These
tests run it under node (skipped when node is not installed) on seeded inputs and compare every
screen, score and sentence with the Python engine. Nothing is stored as a fixture: the node driver
(web/roomverse/tools/parity_driver.js) regenerates its inputs from a seed on every run.
"""
from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
import pytest

from trach import candidates, explain
from trach.instrument.adaptive import Session
from trach.instrument.profile import summary_text
from trach.model import INTENSITY, N_LEVELS, T, TOPICS, Cohort, firm_mask
from trach.scoring import _PER_MONTH, _SUM, Scorer, _others_sum_level

ROOMVERSE = Path(__file__).resolve().parents[1] / "web" / "roomverse"
TOOLS = ROOMVERSE / "tools"
NODE = shutil.which("node")
needs_node = pytest.mark.skipif(NODE is None, reason="node is not installed")


def _driver(mode: str, n: int, seed: int):
    out = subprocess.run([NODE, str(TOOLS / "parity_driver.js"), mode, str(n), str(seed)],
                         capture_output=True, text=True, encoding="utf-8", timeout=60, check=True)
    return json.loads(out.stdout)


@lru_cache(None)
def _sessions():
    return _driver("sessions", 40, 1)


@lru_cache(None)
def _scores():
    return _driver("scores", 6, 1)


def _plain(x):
    if isinstance(x, dict):
        return {k: _plain(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_plain(v) for v in x]
    if isinstance(x, np.ndarray):
        return _plain(x.tolist())
    if isinstance(x, (bool, np.bool_)):
        return bool(x)
    if isinstance(x, np.integer):
        return int(x)
    if isinstance(x, (float, np.floating)):
        return "inf" if np.isinf(x) else float(x)
    return x


def _item(it):
    if it is None:
        return None
    return dict(id=it.id, kind=it.kind, prompt=it.prompt, topic=it.topic, scene=it.scene,
                seconds=float(it.seconds), meta=_plain(it.meta),
                options=[dict(value=_plain(o.value), label=o.label) for o in it.options])


def _value(kind: str, v):
    return tuple(v) if kind in ("tolerance", "bws", "firm_resolve") and isinstance(v, list) else v


def _cohort(members) -> Cohort:
    col = lambda k, dt=np.int8: np.array([m[k] for m in members], dt)  # noqa: E731
    ids = [m["name"] or f"Student {i + 1}" for i, m in enumerate(members)]   # JS fallback for empty names
    c = Cohort(np.array(ids), col("behaviour"), col("flex"), col("pref"), col("acc"),
               col("weight"), col("sociability"), col("interests", np.uint16), col("conflictStyle"))
    c.validate()
    return c


def test_roomverse_data_js_is_regenerated_from_the_instrument_text():
    spec = importlib.util.spec_from_file_location("roomverse_gen_data", TOOLS / "gen_data.py")
    gen = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen)
    assert (ROOMVERSE / "js" / "data.js").read_text(encoding="utf-8") == gen.build(), \
        "web/roomverse/js/data.js is stale: run python web/roomverse/tools/gen_data.py"


@needs_node
def test_roomverse_session_shows_the_same_screens_as_the_python_session():
    """Same screens in the same order (incl. undo, reopen-and-edit, confirm screens, firm-limit
    resolution, best-worst tie-breaks), same progress and time estimates, same engine row and summary."""
    kinds = set()
    for case in _sessions():
        s = Session(seed=case["seed"])
        for e in case["events"]:
            if e["op"] == "next":
                it = s.next_item()
                kinds.add(it.kind)
                assert _item(it) == e["item"]
            elif e["op"] == "answer":
                s.answer(e["id"], _value(s.asked[e["id"]].kind, e["value"]))
            elif e["op"] == "undo":
                assert _item(s.undo()) == e["item"]
            elif e["op"] == "reopen":
                if e.get("error"):
                    with pytest.raises((KeyError, RuntimeError)):
                        s.reopen(e["id"])
                    continue
                assert _item(s.reopen(e["id"])) == e["item"]
            if "chapter" in e:
                assert list(s.chapter()) == [e["chapter"]["index"], e["chapter"]["fraction"]]
                assert s.remaining_seconds() == pytest.approx(e["remaining"], abs=1e-9)
                assert s.complete == e["complete"]
        assert case["responses"] is not None and s.complete
        r, js = s.responses(), case["responses"]
        for k in ("behaviour", "flex", "pref", "acc", "weight", "flex_asked", "pref_answered", "bws_order"):
            assert _plain(getattr(r, k)) == js[k], k
        for k in ("sociability", "interests", "conflict_style", "n_items", "taps"):
            assert int(getattr(r, k)) == js[k], k
        assert list(r.flags) == js["flags"]
        assert summary_text(s) == case["summary"]
        assert case["replay_ok"], "the JS session log must replay to the same answers"
    assert {"behaviour", "tolerance", "flex", "bws", "confirm", "sociability", "conflict_style",
            "interests"} <= kinds


@needs_node
def test_roomverse_room_scores_and_explanations_match_the_scorer():
    n_feasible = 0
    for co in _scores():
        c = _cohort(co["members"])
        sc = Scorer(c)
        for g in co["groups"]:
            grp = tuple(g["idx"])
            gs = sc.score(np.array([grp]))
            assert bool(gs.feasible[0]) == g["feasible"], grp
            assert bool(gs.review[0]) == g["review"], grp
            assert int(gs.cost[0]) == g["cost"], grp
            assert _plain(gs.burden[0]) == g["burden"], grp
            assert _plain(gs.norms[0]) == g["norms"], grp
            assert _plain(explain.fit_card(sc, grp)) == g["fit"], grp
            assert explain.agreement_draft(sc, grp) == g["agreement"], grp
            assert explain.explain_infeasible(sc, grp) == g["explain"], grp
            n_feasible += g["feasible"]
    assert n_feasible > 0


def _crosses_firm_limit(c: Cohort, sc: Scorer, room: tuple[int, ...]) -> bool:
    """Independent check with model.firm_mask: does any member with a firm limit experience more
    than they accept, or anyone have to drop further than they committed, under the agreed norms?"""
    gs = sc.score(np.array([room]))
    if not gs.feasible[0]:
        return True
    beh = sc.beh_opt if gs.review[0] else sc.beh_cons
    flex = sc.flex_opt if gs.review[0] else sc.flex_cons
    idx = list(room)
    for t in range(T):
        n = int(gs.norms[0, t])
        b, a = beh[idx, t].astype(int), c.acc[idx, t].astype(int)
        firm = firm_mask(c.behaviour[idx], c.acc[idx])[:, t]
        if INTENSITY[t]:
            if np.any((b > n) & (flex[idx, t] > n)):
                return True
            adopted = np.minimum(b, n)[None, :].astype(np.int16)
            if _SUM[t] and len(idx) == 3:
                exp = _others_sum_level(adopted, _PER_MONTH[t])[0]
            else:
                exp = np.array([adopted[0, [j for j in range(len(idx)) if j != k]].max() for k in range(len(idx))])
            if np.any(firm & (exp > a)):
                return True
        elif np.any(firm & ~sc.unk[idx, t] & (np.abs(n - b) > a)):
            return True
    return False


@needs_node
def test_roomverse_best_rooms_never_cross_a_firm_limit_and_are_optimal():
    for co in _scores():
        c = _cohort(co["members"])
        sc = Scorer(c)
        for size in (2, 3):
            ex = candidates.exhaustive(sc, (size,))[0]
            cost = {tuple(int(x) for x in ex.idx[i]): int(ex.cost[i]) for i in range(len(ex.idx))}

            @lru_cache(None)
            def best(mask: int) -> tuple[int, int]:      # (students placed, -total cost), maximised
                if mask == (1 << c.n) - 1:
                    return (0, 0)
                i = next(k for k in range(c.n) if not mask >> k & 1)
                out = best(mask | 1 << i)
                for grp, cst in cost.items():
                    if grp[0] == i and not any(mask >> x & 1 for x in grp):
                        sub = best(mask | sum(1 << x for x in grp))
                        out = max(out, (sub[0] + size, sub[1] - cst))
                return out

            js = co["best"][str(size)]
            for room in js["rooms"]:
                assert tuple(room) in cost, f"bestRooms formed an infeasible room {room}"
                assert not _crosses_firm_limit(c, sc, tuple(room)), room
            placed = sum(len(r) for r in js["rooms"])
            assert placed + len(js["unplaced"]) == c.n
            assert (placed, -js["cost"]) == best(0)


@needs_node
def test_roomverse_share_codes_round_trip_exactly_and_reject_garbage():
    for co in _scores():
        for member, code in zip(co["members"], co["codes"]):
            assert code["code"].startswith("RV3-")
            assert code["decoded"] == member
        assert co["garbage"] == [None] * len(co["garbage"])
    for case in _sessions():
        p = case["profile"]
        assert p["behaviour"] == case["responses"]["behaviour"] and p["acc"] == case["responses"]["acc"]
