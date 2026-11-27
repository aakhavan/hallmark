"""Helpers for batch-7 acceptance: rename governor -> Hallmark (docs/capstone/batch7.md sections 51-58).

Stdlib only at import time. Also a CLI for H1:
    uv run python plan/accept/_rename.py baseline docs/rename/baseline.json
"""
from __future__ import annotations

import csv
import fnmatch
import json
import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import ROOT, check, run  # noqa: E402

APP = ROOT / "apps" / "console"
RENAME = ROOT / "docs" / "rename"
BASE = "main"                                     # batch 7 branches from main; history is compared against it
SUITES = ["tests", "tests/build", "tests/integrations"]
ONE_LINE = ("Hallmark — an agentic data platform: agents build a governed medallion warehouse from raw tables, "
            "people approve each step, and business users get answers only from certified data.")
# Section 51.3. fnmatch: '*' crosses '/'.
HISTORY = ["docs/capstone/*", "docs/adr/*", "docs/design/*", "evaluation/*", "NOTES.md", "NOTES-archive.md",
           "PLAN.md", "PROVENANCE.md", "plan/*", "plan*.yaml", "_launch_batch*.ps1", "_finish_batch*.ps1"]
FACTORY_OWNED = {"NOTES.md", "NOTES-archive.md", "STATUS.md"}
# The batch-7 spec commit adds these; they are history for the inventory but changed on purpose vs main.
SPEC_FILES = ["plan-batch7.yaml", "docs/capstone/batch7.md", "_launch_batch7.ps1", "plan/batch7/*",
              "plan/prompts/H*.md", "plan/accept/accept_h*.py", "plan/accept/_rename.py"]
DB_NAMES = re.compile(r"\b(dev_governor|governor_[a-z_]+)\b")
PKG_REF = re.compile(r"(\bfrom\s+governor\b|\bimport\s+governor\b|-m\s+governor\b|\bgovernor\.(core|ask|build|eval|api|"
                     r"integrations)\b|src/governor\b)")


def sub(s: str) -> str:
    """The exact substitution of section 51.7."""
    return s.replace("governor", "hallmark").replace("Governor", "Hallmark").replace("GOVERNOR", "HALLMARK")


def is_history(p: str) -> bool:
    return any(fnmatch.fnmatch(p, g) for g in HISTORY)


def is_spec(p: str) -> bool:
    return any(fnmatch.fnmatch(p, g) for g in SPEC_FILES)


# ---------------------------------------------------------------- environment

def env_clean_all() -> dict:
    """Drop every GOVERNOR_*/HALLMARK_* var and the Slack tokens; pin the test bed to the empty acceptance port."""
    for k in list(os.environ):
        if k.startswith(("GOVERNOR_", "HALLMARK_")):
            os.environ.pop(k, None)
    for k in ("SLACK_BOT_TOKEN", "SLACK_APP_TOKEN"):
        os.environ.pop(k, None)
    # Set only the name the code reads: HALLMARK_ once the H3 env helper exists, GOVERNOR_ before. Setting both
    # would make the helper warn about the old name in every test that reads the test bed settings.
    pre = "HALLMARK_" if (ROOT / "src/hallmark/core/env.py").is_file() else "GOVERNOR_"
    os.environ[pre + "PG_PORT"] = "55433"
    os.environ[pre + "PG_HOST"] = "localhost"
    return dict(os.environ)


# ---------------------------------------------------------------- hits (section 53)

def _git(*args: str, timeout: float = 300):
    return run(["git", "-c", "core.quotepath=off", *args], timeout=timeout)


def hits(skip_rename_dir: bool = True) -> dict[tuple[str, int], str]:
    """{(path, line): text}. Line 0 is a path-name hit (text = the path)."""
    out: dict[tuple[str, int], str] = {}
    r = _git("grep", "-I", "-n", "-i", "--untracked", "--null", "-e", "governor")
    for raw in (r.stdout or "").splitlines():
        if "\0" not in raw:
            continue
        path, rest = raw.split("\0", 1)
        if "\0" in rest:
            ln, text = rest.split("\0", 1)
        else:
            ln, _, text = rest.partition(":")
        if ln.isdigit():
            out[(path, int(ln))] = text
    r = _git("ls-files", "-co", "--exclude-standard", "-z")
    for p in (r.stdout or "").split("\0"):
        if p and "governor" in p.lower() and (ROOT / p).exists():
            out[(p, 0)] = p
    if skip_rename_dir:
        out = {k: v for k, v in out.items() if not k[0].startswith("docs/rename/")}
    return out


# ---------------------------------------------------------------- tests (baseline)

def pytest_outcomes(target: str, env: dict | None = None, timeout: float = 1500) -> dict:
    fd, xml = tempfile.mkstemp(suffix=".xml", prefix="hallmark-junit-")
    os.close(fd)
    r = run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", target, f"--junitxml={xml}"],
            timeout=timeout, env=env)
    res = {"rc": r.returncode, "passed": [], "skipped": 0, "failed": [], "tail": (r.stdout or r.stderr or "")[-300:]}
    try:
        root = ET.parse(xml).getroot()
    except (ET.ParseError, OSError) as exc:
        res["error"] = f"no junit xml: {exc}"
        return res
    finally:
        try:
            os.unlink(xml)
        except OSError:
            pass
    for tc in root.iter("testcase"):
        key = f"{tc.get('classname', '')}::{tc.get('name', '')}"
        tags = {c.tag for c in tc}
        if "skipped" in tags:
            res["skipped"] += 1
        elif tags & {"failure", "error"}:
            res["failed"].append(key)
        else:
            res["passed"].append(key)
    res["passed"].sort()
    res["failed"].sort()
    return res


def _npm() -> str | None:
    import shutil  # noqa: PLC0415
    return shutil.which("npm") or shutil.which("npm.cmd")


def vitest_passed(timeout: float = 900) -> dict:
    exe = _npm()
    if not exe:
        return {"error": "npm not found", "passed": []}
    if not (APP / "node_modules").is_dir():
        subprocess.run([exe, "ci", "--no-audit", "--no-fund"], cwd=APP, capture_output=True, timeout=1200)
    fd, out = tempfile.mkstemp(suffix=".json", prefix="hallmark-vitest-")
    os.close(fd)
    r = subprocess.run([exe, "run", "test", "--", "--run", "--reporter=json", f"--outputFile={out}"], cwd=APP,
                       capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    try:
        data = json.loads(Path(out).read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"error": f"no vitest json ({exc}); rc {r.returncode}", "passed": []}
    finally:
        try:
            os.unlink(out)
        except OSError:
            pass
    passed, failed = [], []
    for f in data.get("testResults", []):
        name = f.get("name", "")
        try:
            rel = Path(name).resolve().relative_to(APP.resolve()).as_posix()
        except ValueError:
            rel = Path(name).name
        for a in f.get("assertionResults", []):
            key = f"{rel} > {a.get('fullName') or a.get('title')}"
            (passed if a.get("status") == "passed" else failed if a.get("status") == "failed" else []).append(key)
    return {"rc": r.returncode, "passed": sorted(passed), "failed": sorted(failed)}


def make_baseline() -> dict:
    env = env_clean_all()
    data = {"suites": {s: pytest_outcomes(s, env=env) for s in SUITES}, "vitest": vitest_passed()}
    for v in data["suites"].values():
        v.pop("tail", None)
    return data


def load_baseline() -> dict | None:
    p = RENAME / "baseline.json"
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def suites_vs_baseline(mapped: bool = True) -> None:
    """Every baseline-passing pytest id still passes (under the substitution); no failures."""
    base = load_baseline()
    if not check("baseline.json readable", base is not None, "docs/rename/baseline.json missing or invalid"):
        return
    env = env_clean_all()
    for s in SUITES:
        b = base.get("suites", {}).get(s, {})
        now = pytest_outcomes(s, env=env)
        want = {sub(k) if mapped else k for k in b.get("passed", [])}
        have = set(now["passed"])
        lost = sorted(want - have)
        ok = now["rc"] == 0 and not now["failed"] and not lost and "error" not in now
        detail = (f"{len(have)} passed (baseline {len(want)}), {now['skipped']} skipped"
                  if ok else f"rc {now['rc']}; failed {now['failed'][:3]}; lost {lost[:3]} ({len(lost)}); "
                             f"{now.get('error', '')} {now.get('tail', '')[-120:]}")
        check(f"pytest {s} vs baseline", ok, detail)


def vitest_vs_baseline() -> None:
    base = load_baseline() or {}
    want = {sub(k) for k in base.get("vitest", {}).get("passed", [])}
    now = vitest_passed()
    have = set(now.get("passed", []))
    lost = sorted(want - have)
    ok = "error" not in now and not now.get("failed") and not lost and bool(want)
    check("vitest vs baseline", ok, f"{len(have)} passed (baseline {len(want)})" if ok
          else f"{now.get('error', '')} failed {now.get('failed', [])[:3]} lost {lost[:3]} ({len(lost)})")


# ---------------------------------------------------------------- invariants (sections 51.3-51.4)

def changed_vs_base() -> list[str]:
    r = _git("diff", "--name-only", BASE, "--")
    names = [l.strip() for l in (r.stdout or "").splitlines() if l.strip()]
    r2 = _git("ls-files", "-o", "--exclude-standard")
    return sorted(set(names) | {l.strip() for l in (r2.stdout or "").splitlines() if l.strip()})


def history_untouched() -> None:
    bad = [p for p in changed_vs_base() if is_history(p) and not is_spec(p) and p not in FACTORY_OWNED]
    check("history files untouched", not bad, f"changed: {bad[:6]}" if bad else "ok")


def frozen_untouched() -> None:
    r = _git("diff", "--name-only", BASE, "--", "evaluation")
    names = [l for l in (r.stdout or "").splitlines() if l.strip()]
    check("evaluation/ byte-identical", r.returncode == 0 and not names, f"changed: {names[:5]}" if names else "ok")


def prompts_identical() -> None:
    """Every file under a prompts folder of the old package has the same bytes under the current package."""
    r = _git("ls-tree", "-r", "--name-only", BASE, "--", "src/governor")
    olds = [p for p in (r.stdout or "").splitlines() if re.search(r"/(certified_)?prompts/", p)]
    if not check("prompt files found in base", bool(olds), "none"):
        return
    pkg = "src/hallmark" if (ROOT / "src/hallmark").is_dir() else "src/governor"
    bad = []
    for p in olds:
        new = ROOT / (pkg + p[len("src/governor"):])
        old = subprocess.run(["git", "show", f"{BASE}:{p}"], cwd=ROOT, capture_output=True).stdout
        if not new.is_file() or new.read_bytes().replace(b"\r\n", b"\n") != old.replace(b"\r\n", b"\n"):
            bad.append(p)
    check("prompt files byte-identical", not bad, f"differ or missing: {bad[:4]}" if bad else f"{len(olds)} identical")


def knowledge_semantic() -> None:
    import yaml  # noqa: PLC0415
    r = _git("ls-tree", "-r", "--name-only", BASE, "--", "knowledge")
    bad = []
    for p in (r.stdout or "").splitlines():
        if not p.endswith((".yaml", ".yml")):
            continue
        old = subprocess.run(["git", "show", f"{BASE}:{p}"], cwd=ROOT, capture_output=True).stdout.decode("utf-8")
        f = ROOT / p
        if not f.is_file() or yaml.safe_load(f.read_text(encoding="utf-8")) != yaml.safe_load(old):
            bad.append(p)
    check("knowledge YAML parses identical", not bad, f"changed content: {bad}" if bad else "ok")


def invariants() -> None:
    from _common import guarded  # noqa: PLC0415
    guarded("history", history_untouched)
    guarded("frozen", frozen_untouched)
    guarded("prompts", prompts_identical)
    guarded("knowledge", knowledge_semantic)


# ---------------------------------------------------------------- inventory and allowlist

COUNTS = re.compile(r"rename:\s*(\d+)\s*·\s*history:\s*(\d+)\s*·\s*manual:\s*(\d+)\s*·\s*total:\s*(\d+)")


def read_inventory() -> list[dict]:
    p = RENAME / "inventory.csv"
    with p.open(encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def read_allowlist() -> list[tuple[str, str | None, int]]:
    p = RENAME / "allowlist.txt"
    out = []
    for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
        s = line.strip()
        if not s or s.startswith("#"):
            continue
        if " :: " in s:
            g, lit = s.split(" :: ", 1)
            out.append((g.strip(), lit, i))
        else:
            out.append((s, None, i))
    return out


def lines_with(paths: list[str], rx: re.Pattern, exts: tuple[str, ...] | None = None, skip_md: bool = False) -> list[str]:
    found = []
    for (p, ln), text in hits(skip_rename_dir=True).items():
        if ln == 0 or not any(fnmatch.fnmatch(p, g) for g in paths):
            continue
        if skip_md and p.endswith(".md"):
            continue
        if exts and not p.endswith(exts) and Path(p).name not in ("Dockerfile",):
            continue
        if rx.search(text):
            found.append(f"{p}:{ln}")
    return found


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "baseline":
        data = make_baseline()
        out = ROOT / sys.argv[2]
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        s = {k: (len(v["passed"]), v["skipped"], len(v["failed"])) for k, v in data["suites"].items()}
        print(json.dumps({"written": str(out), "pytest (passed, skipped, failed)": s,
                          "vitest passed": len(data["vitest"].get("passed", [])),
                          "vitest error": data["vitest"].get("error")}))
    else:
        print("usage: uv run python plan/accept/_rename.py baseline docs/rename/baseline.json", file=sys.stderr)
        sys.exit(2)
