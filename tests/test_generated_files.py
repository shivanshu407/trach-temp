"""Generated browser files must match the Python they come from, so no question text lives twice."""
import importlib.util
import re
import subprocess
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[1]


def test_the_front_pages_results_come_from_the_benchmarks():
    """Fix: python web/app/tools/home_numbers.py"""
    spec = importlib.util.spec_from_file_location("home_numbers", REPO / "web" / "app" / "tools" / "home_numbers.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    html = mod.PAGE.read_text(encoding="utf-8")
    assert mod.render(html) == html and html.count("data-bench=") >= 14


@pytest.mark.parametrize("script", ["web/app/tools/gen_data.py", "web/roomverse/tools/gen_data.py"])
def test_generated_browser_files_are_up_to_date(script):
    r = subprocess.run([sys.executable, str(REPO / script), "--check"], cwd=REPO, capture_output=True, text=True)
    assert r.returncode == 0, f"{r.stdout}{r.stderr}\nRun: python {script}"


def test_the_drawn_labels_say_what_the_report_says():
    from trach.persona.content import PERSONAS
    faces = (REPO / "web" / "app" / "shared" / "faces.js").read_text(encoding="utf-8").replace("\\u2019", "\u2019")
    drawn = {k: (name, f"{a} {b}") for k, name, a, b in re.findall(r"^ +(\w+): \['([^']+)', ['\"](.+?)['\"], ['\"](.+?)['\"], '\w+'\]", faces, re.M)}
    assert drawn == {p["id"]: (p["name"], p["line"].replace("'", "\u2019")) for p in PERSONAS.values()}
