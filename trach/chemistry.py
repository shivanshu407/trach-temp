"""Who lives well together: a small, bounded term on top of the house-rule negotiation.

The negotiation (``scoring``) answers "can these people share a room without wearing each other
down?". Among the many rooms that pass, this module prefers the ones roommate research
associates with better relationships (docs §19.4):

  * **making plans: complement.** One who takes the lead with one who's easy about it. Two
    leaders compete; with two followers nothing gets decided. Cost = (s_i + s_j)^2 / 4.
  * **closeness: match.** Both want a friend in the room, or both want a calm shared space.
    Cost = (c_i - c_j)^2 / 4.
  * **speaking up: not both silent.** Cost only when both let things settle.
  * **something in common.** Shared interests, worth more when few others share them.

Each part is 0..1, so the whole is at most ``MAX_UNITS`` compromise units per room times
``ScoringConfig.chemistry``. Firm limits are constraints, not costs, so no amount of chemistry
can buy a crossed one. Within the rooms that pass, the multiplier says how much everyday
friction the college trades for better company; ``bench/chemistry_bench.py`` measures that
trade. Weights are expert priors, not estimates, until outcome data exists.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .instrument.items import INTERESTS
from .persona.content import MATCH_TRAITS

STEER, CLOSE, VOICE = (MATCH_TRAITS.index(k) for k in ("steer", "close", "voice"))
WEIGHTS = {"steer": 1.0, "close": 1.25, "voice": 0.5, "interests": 0.75}
MAX_UNITS = sum(WEIGHTS.values())
# Multiplier used by the product. It was 3 until instrument 2.0. At 1 the term costs almost no extra
# everyday friction (docs §12.14), which is as much as unproven evidence should buy.
PRODUCT_WEIGHT = 1.0
COMMON_FULL = 3.0           # bits of "rare shared interest" that count as plenty in common


@dataclass
class ChemistryParts:
    steer: np.ndarray       # (m,) 0 = perfectly complementary, 1 = both at the same extreme
    close: np.ndarray       # (m,) 0 = same wish for closeness, 1 = opposite
    voice: np.ndarray       # (m,) 0 = someone will speak up, 1 = both keep quiet
    interests: np.ndarray   # (m,) 0 = plenty in common, 1 = nothing

    def units(self) -> np.ndarray:
        return sum(WEIGHTS[k] * getattr(self, k) for k in WEIGHTS)


def interest_bits(masks: np.ndarray) -> np.ndarray:
    """How much one shared interest says, per interest: rarer in this cohort = more (1/2..3)."""
    n = max(1, len(masks))
    share = np.array([((masks >> k) & 1).sum() for k in range(len(INTERESTS))], float) / n
    return np.clip(-np.log2(np.maximum(share, 1e-3)), 0.5, COMMON_FULL)


def parts(traits: np.ndarray, masks: np.ndarray, idx: np.ndarray, bits: np.ndarray | None = None) -> ChemistryParts:
    """Chemistry of each group; a triple is the mean over its three pairs."""
    masks = masks.astype(np.int64)
    bits = interest_bits(masks) if bits is None else bits
    g = idx.shape[1]
    pairs = [(a, b) for a in range(g) for b in range(a + 1, g)]
    out = np.zeros((4, len(idx)))
    for a, b in pairs:
        x, y = traits[idx[:, a]], traits[idx[:, b]]
        out[0] += (x[:, STEER] + y[:, STEER]) ** 2 / 4
        out[1] += (x[:, CLOSE] - y[:, CLOSE]) ** 2 / 4
        out[2] += np.maximum(0, -x[:, VOICE]) * np.maximum(0, -y[:, VOICE])
        both = masks[idx[:, a]] & masks[idx[:, b]]
        common = sum(((both >> k) & 1) * bits[k] for k in range(len(INTERESTS)))
        out[3] += 1 - np.minimum(1, common / COMMON_FULL)
    return ChemistryParts(*(out / len(pairs)))


def shared_interests(masks: np.ndarray, group: tuple[int, ...], bits: np.ndarray) -> list[str]:
    """Interests everyone in the room picked, the least common first."""
    m = int(np.bitwise_and.reduce(masks[list(group)].astype(np.int64)))
    return [INTERESTS[k] for k in sorted((k for k in range(len(INTERESTS)) if m >> k & 1), key=lambda k: -bits[k])]
