"""H5 acceptance: final check, allowlist and manual steps (docs/capstone/batch7.md sections 51, 57; human gate)."""
import fnmatch
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _rename import (RENAME, env_clean_all, hits, invariants, is_history, read_allowlist,  # noqa: E402
                     suites_vs_baseline, vitest_vs_baseline)
from _console import front_end_checks  # noqa: E402

env_clean_all()
from _common import ROOT, check, finish, guarded, run  # noqa: E402

BUILT = re.compile(r"[\"']gov[\"']\s*\+|[\"']ernor[\"']|[\"']GOV[\"']\s*\+|[\"']ERNOR[\"']")


def allowlist():
    if not check("allowlist.txt exists", (RENAME / "allowlist.txt").is_file(), "missing"):
        return
    entries = read_allowlist()
    every = hits(skip_rename_dir=False)
    tracked = {p for (p, _ln) in every}
    bad_whole = []
    for g, lit, i in entries:
        if lit is None:
            wide = [p for p in tracked if fnmatch.fnmatch(p, g) and not is_history(p) and not p.startswith("docs/rename/")]
            if wide:
                bad_whole.append(f"line {i} '{g}' covers non-history files {wide[:2]}")
    check("whole-file entries only for history and docs/rename", not bad_whole, f"{bad_whole[:3]}" if bad_whole else "ok")
    used = set()
    left = []
    for (p, ln), text in sorted(every.items()):
        hit_by = [i for g, lit, i in entries if fnmatch.fnmatch(p, g) and (lit is None or lit in text)]
        if hit_by:
            used.update(hit_by)
        else:
            left.append(f"{p}:{ln}: {text.strip()[:70]}")
    check("zero hits outside the allowlist", not left, f"{len(left)} left, e.g. {left[:4]}" if left else f"{len(every)} hits allowed")
    stale = [f"line {i}: {g}{' :: ' + lit if lit else ''}" for g, lit, i in entries if i not in used]
    check("no stale allowlist entries", not stale, f"{stale[:4]}" if stale else f"{len(entries)} entries")


def hidden():
    found = []
    for base in ("src", "apps/console/src", "apps/console/scripts", "scripts", "tests"):
        for f in (ROOT / base).rglob("*"):
            if f.is_file() and f.suffix in (".py", ".ts", ".tsx", ".mjs", ".js", ".ps1"):
                for i, line in enumerate(f.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                    if BUILT.search(line):
                        found.append(f"{f.relative_to(ROOT).as_posix()}:{i}")
    check("no string-built old names", not found, f"{found[:5]}" if found else "ok")


def manual_steps():
    p = RENAME / "manual-steps.md"
    t = p.read_text(encoding="utf-8") if p.is_file() else ""
    if not check("manual-steps.md exists", bool(t), "missing"):
        return
    items = re.findall(r"^\s*(\d+)\.\s", t, re.M)
    check("numbered steps", len(items) >= 5 and items[:5] == ["1", "2", "3", "4", "5"], f"items {items[:8]}")
    low = t.lower()
    need = {"github repo": "github", "remote": "remote", "slash command": "/hallmark", "env vars": "hallmark_",
            "local folder": "folder", "db names": "dev_governor", "factory idle": "idle"}
    miss = [k for k, v in need.items() if v not in low]
    check("manual steps cover the five items", not miss, f"missing: {miss}" if miss else "ok")
    order = [low.find(x) for x in ("github", "/hallmark", "hallmark_", "idle")]
    check("manual steps in the agreed order", all(x >= 0 for x in order) and order == sorted(order), f"{order}")
    check("docs/rename/notes.md exists", (RENAME / "notes.md").is_file(), "missing")


def cli():
    r = run([sys.executable, "-m", "hallmark", "--help"], timeout=120)
    check("python -m hallmark --help", r.returncode == 0 and "hallmark.build" in (r.stdout or ""), f"rc {r.returncode}")


guarded("allowlist", allowlist)
guarded("hidden names", hidden)
guarded("manual steps", manual_steps)
guarded("cli", cli)
front_end_checks()
guarded("vitest baseline", vitest_vs_baseline)
invariants()
suites_vs_baseline()
finish("H5")
