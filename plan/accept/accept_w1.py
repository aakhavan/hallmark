"""W1 acceptance: lane layout and the live canvas (docs/capstone/batch5.md sections 40-41)."""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _console import APP, env_clean, front_end_checks, test_titles_present  # noqa: E402

env_clean()
from _common import ROOT, check, finish, guarded  # noqa: E402

TOKENS = ["#0b0d12", "#11141b", "#161a23", "#262c3a", "#e7e9f0", "#3fb37f", "#6e8bff", "#e3a43a", "#ef5b5b", "#8ea4ff"]
HEX = re.compile(r"#[0-9a-fA-F]{6}\b")


def static():
    for rel in ("docs/design/batch5/mockup-main.png", "docs/design/batch5/mockup-askrun.png"):
        check(f"reference {rel}", (ROOT / rel).is_file(), "missing")
    check("laneLayout.ts", (APP / "src/graph/laneLayout.ts").is_file(), "missing")
    css = (APP / "src/styles.css").read_text(encoding="utf-8") if (APP / "src/styles.css").is_file() else ""
    miss = [t for t in TOKENS if t.lower() not in css.lower()]
    check("design tokens in styles.css", not miss, f"missing: {miss}" if miss else "ok")
    check("tokens are CSS variables", css.count("--") >= 12, f"{css.count('--')} custom properties")
    idx = (APP / "index.html").read_text(encoding="utf-8") if (APP / "index.html").is_file() else ""
    check("fonts loaded", "Inter" in idx and "JetBrains+Mono" in idx, "Inter / JetBrains Mono link missing in index.html")
    bad = []
    for p in list((APP / "src/graph").glob("*.tsx")):
        if p.name.endswith(".test.tsx"):
            continue
        if HEX.search(p.read_text(encoding="utf-8")):
            bad.append(p.name)
    check("no hard-coded colours in graph components", not bad, f"hex colours in: {bad}" if bad else "ok")
    test_titles_present(["lane layout groups nodes by registry group", "lane layout places side branches beside their loop partner",
                         "lane layout has no overlapping cards", "back edges route outside the lane", "edge states follow the run",
                         "follow live never zooms in", "node card truncates long status"])


guarded("static", static)
front_end_checks()
finish("W1")
