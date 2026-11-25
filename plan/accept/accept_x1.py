"""X1 acceptance: cards with a two-line status and distinct icons (docs/capstone/batch6.md sections 47-48)."""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _console import APP, env_clean, front_end_checks, test_titles_present  # noqa: E402

env_clean()
from _common import ROOT, check, finish, guarded  # noqa: E402

HEX = re.compile(r"#[0-9a-fA-F]{6}\b")
ROBOT_BODY = 'x="8" y="6" width="16" height="13"'  # the shared robot head of batch 5


def _read(rel: str) -> str:
    p = APP / rel
    return p.read_text(encoding="utf-8") if p.is_file() else ""


def static():
    for rel in ("docs/design/batch5/mockup-main.png", "docs/design/batch5/mockup-askrun.png"):
        check(f"reference {rel}", (ROOT / rel).is_file(), "ok" if (ROOT / rel).is_file() else "missing")
    lay = _read("src/graph/laneLayout.ts")
    m = re.search(r"export const CARD_H\s*=\s*(\d+)", lay)
    check("CARD_H is 80", bool(m and m.group(1) == "80"), f"CARD_H = {m.group(1) if m else 'not found'}")
    m = re.search(r"export const CARD_W\s*=\s*(\d+)", lay)
    check("CARD_W stays 184", bool(m and m.group(1) == "184"), f"CARD_W = {m.group(1) if m else 'not found'}")
    icons = _read("src/graph/icons.tsx")
    check("nodeIcon in icons.tsx", "nodeIcon" in icons, "ok" if "nodeIcon" in icons else "missing")
    check("robot body removed", ROBOT_BODY not in icons, "ok" if ROBOT_BODY not in icons else "shared robot body still drawn")
    css = _read("src/styles.css")
    check("status line clamps at two lines", "line-clamp: 2" in css, "ok" if "line-clamp: 2" in css else "no line-clamp: 2 in styles.css")
    bad = [p.name for p in (APP / "src/graph").glob("*.tsx")
           if not p.name.endswith(".test.tsx") and HEX.search(p.read_text(encoding="utf-8"))]
    check("no hard-coded colours in graph components", not bad, f"hex colours in: {bad}" if bad else "ok")
    test_titles_present(["status line wraps to two lines", "card height is 80", "node icons differ by role",
                         "unknown node falls back to its kind icon"])


guarded("static", static)
front_end_checks()
finish("X1")
