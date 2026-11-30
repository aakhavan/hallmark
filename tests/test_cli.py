"""`python -m hallmark --help` lists only the entry points that exist."""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

_MAIN = re.compile(r"""^if __name__ == ['"]__main__['"]:""", re.M)


def _scanned() -> set[str]:
    root = Path(__file__).resolve().parents[1] / "src" / "hallmark"
    found: set[str] = set()
    for path in root.rglob("*.py"):
        if "prompts" in path.parts or "certified_prompts" in path.parts:
            continue
        rel = path.relative_to(root)
        if path.name == "__main__.py":
            if rel.parts == ("__main__.py",):
                continue
            found.add("hallmark." + ".".join(rel.parts[:-1]))
            continue
        if _MAIN.search(path.read_text(encoding="utf-8")):
            found.add("hallmark." + ".".join(rel.with_suffix("").parts))
    return found


def test_cli_help_lists_entry_points():
    help_run = subprocess.run(
        [sys.executable, "-m", "hallmark", "--help"],
        capture_output=True, text=True, check=False,
    )
    out = help_run.stdout + help_run.stderr
    assert help_run.returncode == 0, out
    assert "Hallmark" in out
    listed = set(re.findall(r"\bhallmark(?:\.[a-z_]+)+", out))
    assert listed == _scanned()
    assert "hallmark.build" in listed
    unknown = subprocess.run(
        [sys.executable, "-m", "hallmark", "no_such_module"],
        capture_output=True, text=True, check=False,
    )
    assert unknown.returncode == 2
