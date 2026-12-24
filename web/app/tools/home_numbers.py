"""Put the benchmark's numbers on the front page.

    python web/app/tools/home_numbers.py

Every number about results in ``web/app/home.html`` sits in an element with ``data-bench`` and comes
from ``bench/results.json``. Run this after ``python -m bench.run_bench``; a test fails if you forget.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
PAGE = REPO / "web" / "app" / "home.html"
ROWS = {"random": "random (status quo proxy)", "feasible": "random among firm-limit-feasible rooms",
        "greedy": "greedy cheapest-first", "trach": "Trach engine (optimised)"}
MISREPORT = "realistic mix"          # students who describe themselves a little too kindly, with robust scoring on


def numbers() -> dict[str, str]:
    res = json.loads((REPO / "bench" / "results.json").read_text(encoding="utf-8"))
    by = {r["method"]: r for r in res["baselines"]}
    n = by[ROWS["trach"]]["students_placed"]
    out = {"n": f"{n:,}"}
    for k, method in ROWS.items():
        r = by[method]
        out |= {f"{k}.left": str(n - r["students_placed"]), f"{k}.crossed": f"{r['rooms_crossing_firm_limit_pct']:.1f}%",
                f"{k}.burden": f"{r['mean_burden_in_feasible_rooms']:.2f}"}
    bent = next(r for r in res["robustness"]["misreporting"] if r["answers"].startswith(MISREPORT) and r["policy"] == "robust scoring")
    return out | {"misreport": f"{bent['rooms_crossing_true_firm_limit_pct']:.1f}%"}


def render(html: str) -> str:
    num = numbers()
    return re.sub(r'(data-bench="([^"]+)">)[^<]*', lambda m: m[1] + num[m[2]], html)


if __name__ == "__main__":
    PAGE.write_text(render(PAGE.read_text(encoding="utf-8")), encoding="utf-8")
    print("home.html is up to date")
