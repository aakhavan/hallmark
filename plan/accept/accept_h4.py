"""H4 acceptance: console, README and current docs (docs/capstone/batch7.md sections 51, 56).

Screenshots use the batch-6 X3 harness: the API in open mode on an empty state dir, `vite preview`, Playwright.
"""
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _rename import ONE_LINE, PKG_REF, env_clean_all, invariants, suites_vs_baseline, vitest_vs_baseline  # noqa: E402
from _console import APP, free_port, front_end_checks, node, npm_step  # noqa: E402

env_clean_all()
from _common import ROOT, check, finish, guarded  # noqa: E402

SHOTS = ["console-runs.png", "console-build-live.png", "console-build-lineage.png", "console-ask-guard.png",
         "console-ask-run.png"]
DOCS = ["CONTEXT.md", "AGENTS.md", "docs/console.md", "docs/slack.md", "docs/mcp.md", "docs/deploy.md",
        "docs/tenants.md", "docs/airflow.md", "docs/demo-script.md", "testbed/README.md"]


def _read(rel: str) -> str:
    p = ROOT / rel
    return p.read_text(encoding="utf-8") if p.is_file() else ""


def console():
    import json  # noqa: PLC0415
    html = _read("apps/console/index.html")
    m = re.search(r"<title>(.*?)</title>", html, re.S)
    check("browser tab title", bool(m and "Hallmark" in m.group(1) and "Governor" not in m.group(1)),
          m.group(1) if m else "no <title>")
    pkg = json.loads(_read("apps/console/package.json") or "{}")
    check("package.json name", pkg.get("name") == "hallmark-console", repr(pkg.get("name")))
    lock = json.loads(_read("apps/console/package-lock.json") or "{}")
    check("package-lock.json name", lock.get("name") == "hallmark-console", repr(lock.get("name")))
    copy = _read("apps/console/src/copy.ts")
    check("appName Hallmark", re.search(r"appName:\s*[\"']Hallmark", copy) is not None, "copy.ts appName")
    idents, ntype = [], []
    for f in list((APP / "src").rglob("*.ts")) + list((APP / "src").rglob("*.tsx")) + [APP / "scripts/screenshots.mjs"]:
        t = f.read_text(encoding="utf-8")
        rel = f.relative_to(ROOT).as_posix()
        idents += [f"{rel}: {x}" for x in set(re.findall(r"\bGovernor[A-Z]\w*", t))]
        if re.search(r"react-flow__node-governor|type:\s*[\"']governor[\"']|\bgovernor:\s*Governor|__governor", t):
            ntype.append(rel)
    check("no Governor* identifiers", not idents, f"{idents[:5]}" if idents else "ok")
    check("node type and globals renamed", not ntype, f"{ntype}" if ntype else "ok")
    check("component file renamed", (APP / "src/graph/HallmarkNode.tsx").is_file()
          and not (APP / "src/graph/GovernorNode.tsx").exists(), "src/graph/HallmarkNode.tsx")


def readme_docs():
    rd = _read("README.md")
    lines = [l for l in rd.splitlines() if l.strip()]
    check("README heading", bool(lines) and lines[0].strip() == "# Hallmark", lines[0][:60] if lines else "empty")
    check("README one-liner", len(lines) > 1 and ONE_LINE in "\n".join(lines[1:4]), "one-line description missing at the top")
    check("README formerly line", "Formerly called governor." in "\n".join(lines[1:6]), "missing near the top")
    for rel in ["README.md", *DOCS]:
        t = _read(rel)
        bad = [i for i, l in enumerate(t.splitlines(), 1) if PKG_REF.search(l)]
        named = "allmark" in t or rel not in ("README.md", "CONTEXT.md", "AGENTS.md")
        check(f"{rel}: commands use hallmark", bool(t) and not bad and named,
              f"old package refs on lines {bad[:5]}" if bad else ("missing" if not t else
                                                                  "ok" if named else "never names Hallmark"))
    ctx = _read("CONTEXT.md").lower()
    check("CONTEXT.md names the product", "to be decided" not in ctx and "hallmark" in ctx, "CONTEXT.md")
    sl = _read("docs/slack.md")
    check("docs/slack.md shows /hallmark", "/hallmark" in sl, "missing")


def _wait(url: str, secs: float = 60) -> bool:
    end = time.time() + secs
    while time.time() < end:
        try:
            with urllib.request.urlopen(url, timeout=3) as r:
                if r.status < 500:
                    return True
        except Exception:  # noqa: BLE001
            time.sleep(0.5)
    return False


def _kill(p) -> None:
    if p is None or p.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True)
    else:
        p.terminate()
        try:
            p.wait(10)
        except subprocess.TimeoutExpired:
            p.kill()


def screenshots():
    api_port, ui_port = free_port(), free_port()
    origin = f"http://127.0.0.1:{ui_port}"
    state = tempfile.mkdtemp(prefix="hallmark-h4-")
    env = {**os.environ, "HALLMARK_CONSOLE_OPEN": "1", "HALLMARK_CONSOLE_ORIGINS": origin, "HALLMARK_STATE_DIR": state}
    env.pop("OPENROUTER_API_KEY", None)
    api = ui = None
    out_dir = ROOT / "docs" / "showcase"
    started = time.time()
    try:
        api = subprocess.Popen([sys.executable, "-m", "uvicorn", "hallmark.api.app:app", "--host", "127.0.0.1",
                                "--port", str(api_port)], cwd=ROOT, env=env,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if not check("API up in open mode", _wait(f"http://127.0.0.1:{api_port}/v1/console/runs"), f"port {api_port}"):
            return
        benv = {**os.environ, "VITE_API_BASE": f"http://127.0.0.1:{api_port}/"}
        if not npm_step("build against the test API", ["run", "build"], env=benv):
            return
        ui = subprocess.Popen([node(), "node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port",
                               str(ui_port), "--strictPort"], cwd=APP, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if not check("vite preview up", _wait(origin), origin):
            return
        npm_step("playwright chromium", ["exec", "--", "playwright", "install", "chromium"], timeout=1200)
        npm_step("screenshots (all batch-5/6 checks)", ["run", "screenshots", "--", "--url", origin, "--out", str(out_dir)],
                 timeout=600)
        for s in SHOTS:
            p = out_dir / s
            fresh = p.is_file() and p.stat().st_mtime >= started - 5
            check(f"screenshot {s}", fresh and p.stat().st_size > 30_000,
                  "missing, stale or tiny" if not fresh else f"{p.stat().st_size} bytes")
    finally:
        _kill(ui)
        _kill(api)


guarded("console", console)
guarded("readme and docs", readme_docs)
front_end_checks()
guarded("vitest baseline", vitest_vs_baseline)
guarded("screenshots", screenshots)
invariants()
suites_vs_baseline()
finish("H4")
