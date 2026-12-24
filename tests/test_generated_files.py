"""Generated browser files must match the Python they come from, so no question text lives twice."""
import subprocess
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize("script", ["web/app/tools/gen_data.py", "web/roomverse/tools/gen_data.py"])
def test_generated_browser_files_are_up_to_date(script):
    r = subprocess.run([sys.executable, str(REPO / script), "--check"], cwd=REPO, capture_output=True, text=True)
    assert r.returncode == 0, f"{r.stdout}{r.stderr}\nRun: python {script}"
