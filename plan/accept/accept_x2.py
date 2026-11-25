"""X2 acceptance: tight canvas, edge roles, heading, honest demo metrics (docs/capstone/batch6.md sections 47, 49)."""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _console import APP, env_clean, front_end_checks, test_titles_present  # noqa: E402

env_clean()
from _common import ROOT, check, finish, guarded, py_json, pytest_check  # noqa: E402
from _frozen2 import frozen_capstone_ok  # noqa: E402

DEMO = ROOT / "src/governor/integrations/console/demo"
FAKE_KEYS = ("tokens_in", "tokens_out", "cost_usd")


def _read(rel: str) -> str:
    p = APP / rel
    return p.read_text(encoding="utf-8") if p.is_file() else ""


def static():
    ok, detail = frozen_capstone_ok()
    check("capstone ground truth unchanged", ok, detail)
    fv = _read("src/graph/followViewport.ts")
    m = re.search(r"export const CANVAS_FLOOR\s*=\s*(\d+)", fv)
    check("canvas floor is 420", bool(m and m.group(1) == "420"), f"CANVAS_FLOOR = {m.group(1) if m else 'not found'}")
    edges = _read("src/graph/edges.ts")
    check("edgeRole in edges.ts", "edgeRole" in edges, "ok" if "edgeRole" in edges else "missing")
    src = "".join(p.read_text(encoding="utf-8") for p in (APP / "src").rglob("*.ts*") if ".test." not in p.name)
    for needle in ("runHeading", "data-edge-role", "data-edge-visual", "data-edge-target", "aria-pressed"):
        check(f"console source has {needle}", needle in src, "ok" if needle in src else "missing")
    copy = _read("src/copy.ts")
    for text in ("All paths", "not measured in generated demos"):
        check(f"copy: {text}", text in copy, "ok" if text in copy else "missing in copy.ts")
    test_titles_present(["canvas height follows the graph and the zoom", "side panel never makes the canvas taller",
                         "edge roles split main loop and branch", "untaken branch edges are hidden on run pages",
                         "all paths shows every edge", "run heading never shows a lone dash",
                         "generated demo shows a dash for tokens and cost"])


def demo_metrics():
    index = json.loads((DEMO / "index.json").read_text(encoding="utf-8"))
    generated = [(n, e["graph"]) for n, e in index.items() if e.get("source_kind") == "generated"]
    check("generated demos present", len(generated) >= 4, f"{len(generated)} generated")
    leaks = []
    for name, graph in generated:
        for line in (DEMO / graph / f"{name}.jsonl").read_text(encoding="utf-8").splitlines():
            metrics = (json.loads(line).get("metrics") or {}) if line.strip() else {}
            leaks += [f"{name}:{k}" for k in FAKE_KEYS if k in metrics]
    check("generated demos carry no token or cost metrics", not leaks, f"found: {sorted(set(leaks))[:6]}" if leaks else "ok")


def demo_committed_is_fresh():
    """The committed generated logs equal a fresh generation (regenerated and committed, deterministic)."""
    code = r"""
import importlib.util, json, hashlib, sys, tempfile
from pathlib import Path
root = Path.cwd()
spec = importlib.util.spec_from_file_location("mcd", root / "scripts" / "make_console_demo.py")
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
out = {}
with tempfile.TemporaryDirectory() as d:
    mod.generate(Path(d))
    for p in sorted(Path(d).rglob("*")):
        if p.is_file():
            out[p.relative_to(d).as_posix()] = hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
print(json.dumps(out))
"""
    data, err = py_json(code, timeout=600)
    if data is None:
        check("demo generation runs", False, err)
        return
    diff = []
    for rel, h in data.items():
        if rel == "index.json":
            continue
        p = DEMO / rel
        if not p.is_file() or __import__("hashlib").sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest() != h:
            diff.append(rel)
    check("committed generated demos match a fresh generation", not diff, f"differ: {diff[:5]}" if diff else f"{len(data)} files")


guarded("static", static)
guarded("demo metrics", demo_metrics)
guarded("demo freshness", demo_committed_is_fresh)
pytest_check("tests/integrations", ["test_generated_demos_carry_no_token_or_cost_metrics", "test_demo_generation_is_deterministic"])
pytest_check("tests")
pytest_check("tests/build")
front_end_checks()
finish("X2")
