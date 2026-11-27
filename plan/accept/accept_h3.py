"""H3 acceptance: runtime names with backward compatibility (docs/capstone/batch7.md sections 51, 55)."""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _rename import env_clean_all, invariants, lines_with, suites_vs_baseline  # noqa: E402

env_clean_all()
from _common import ROOT, check, finish, guarded, py_json, run  # noqa: E402

SRC = ROOT / "src" / "hallmark"
REQUIRED = ["test_env_new_name_wins", "test_env_old_name_works_with_one_warning", "test_env_empty_value_keeps_meaning",
            "test_child_env_sets_both_names", "test_dbt_runner_env_has_both_names", "test_slash_command_hallmark",
            "test_slash_command_governor_still_works"]

ENV_PROBE = r'''
import json, os, warnings
from hallmark.core import env
def case(setup, call):
    for k, v in setup.items():
        os.environ[k] = v
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter("always")
        val = call()
    msgs = [str(x.message) for x in w if issubclass(x.category, FutureWarning)]
    return {"val": val, "warn": len(msgs), "msgs": msgs}
env.reset_warnings()
out = {
 "both": case({"HALLMARK_ZZA": "new", "GOVERNOR_ZZA": "s3cr3t-old"}, lambda: env.get("ZZA")),
 "old": case({"GOVERNOR_ZZB": "s3cr3t-old"}, lambda: [env.get("ZZB"), env.get("ZZB")]),
 "none": case({}, lambda: env.get("ZZC", "d")),
 "empty_new_old_set": case({"HALLMARK_ZZD": "", "GOVERNOR_ZZD": "x"}, lambda: env.get("ZZD")),
 "empty_new_only": case({"HALLMARK_ZZE": ""}, lambda: env.get("ZZE", "d")),
}
ce = env.child_env({"HALLMARK_ZZF": "1", "GOVERNOR_ZZG": "2", "HALLMARK_ZZH": "n", "GOVERNOR_ZZH": "o", "PATH": "p"})
out["child"] = {k: ce.get(k) for k in ("HALLMARK_ZZF", "GOVERNOR_ZZF", "HALLMARK_ZZG", "GOVERNOR_ZZG",
                                       "HALLMARK_ZZH", "GOVERNOR_ZZH", "PATH")}
print(json.dumps(out))
'''


def env_helper():
    check("src/hallmark/core/env.py", (SRC / "core/env.py").is_file(), "missing")
    check("src/hallmark/core/legacy.py", (SRC / "core/legacy.py").is_file(), "missing")
    d, err = py_json(ENV_PROBE, timeout=120)
    if not check("env helper runs", d is not None, err):
        return
    check("new name wins", d["both"]["val"] == "new" and d["both"]["warn"] == 1, json.dumps(d["both"])[:200])
    o = d["old"]
    check("old name works with one warning", o["val"] == ["s3cr3t-old"] * 2 and o["warn"] == 1
          and "HALLMARK_ZZB" in o["msgs"][0] and "GOVERNOR_ZZB" in o["msgs"][0], json.dumps(o)[:200])
    leak = any("s3cr3t" in m for c in ("both", "old") for m in d[c]["msgs"])
    check("warning never shows a value", not leak, "value in warning text")
    check("default when unset", d["none"]["val"] == "d" and d["none"]["warn"] == 0, json.dumps(d["none"]))
    check("empty new value falls back to old", d["empty_new_old_set"]["val"] == "x", json.dumps(d["empty_new_old_set"]))
    check("empty value keeps its meaning", d["empty_new_only"]["val"] == "", json.dumps(d["empty_new_only"]))
    want = {"HALLMARK_ZZF": "1", "GOVERNOR_ZZF": "1", "HALLMARK_ZZG": "2", "GOVERNOR_ZZG": "2",
            "HALLMARK_ZZH": "n", "GOVERNOR_ZZH": "n", "PATH": "p"}
    check("child_env sets both names", d["child"] == want, json.dumps(d["child"]))


def code_rules():
    left = [h for h in lines_with(["src/*"], re.compile(r"GOVERNOR_")) if not h.startswith("src/hallmark/core/env.py:")]
    check("GOVERNOR_ only in env.py", not left, f"{len(left)}: {left[:6]}" if left else "ok")
    direct = []
    rx = re.compile(r"(environ\.get\(\s*[\"']HALLMARK_|getenv\(\s*[\"']HALLMARK_|environ\[\s*[\"']HALLMARK_)")
    for f in SRC.rglob("*.py"):
        if f.name == "env.py":
            continue
        for i, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            if rx.search(line):
                direct.append(f"{f.relative_to(ROOT).as_posix()}:{i}")
    check("vars read through env.get", not direct, f"{direct[:6]}" if direct else "ok")
    slack = "\n".join(f.read_text(encoding="utf-8") for f in (SRC / "integrations/slack").rglob("*.py"))
    check("Slack answers /hallmark and /governor", '"/hallmark"' in slack and '"/governor"' in slack, "a command is missing")
    mcp = "\n".join(f.read_text(encoding="utf-8") for f in (SRC / "ask").glob("mcp_*.py"))
    names = re.findall(r"FastMCP\(\s*(?:name\s*=\s*)?[\"']([^\"']+)", mcp, re.S)
    check("MCP server names", bool(names) and all("hallmark" in n for n in names), f"{names}")
    ws = (SRC / "build/workspace.py").read_text(encoding="utf-8")
    check("new profiles.yml reads HALLMARK_ names", "env_var('HALLMARK_PG_HOST'" in ws and "env_var('GOVERNOR_" not in ws,
          "workspace template")
    leg = (SRC / "core/legacy.py").read_text(encoding="utf-8") if (SRC / "core/legacy.py").is_file() else ""
    check("legacy.py keeps dev_governor", "dev_governor" in leg, "missing")
    comp = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    check("compose image hallmark:local", "hallmark:local" in comp and "governor:local" not in comp, "image name")
    check("compose keeps the data volume", "governor-data" in comp, "the governor-data volume name must stay")
    dock = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    check("Dockerfile runtime names", "hallmark.api.app:app" in dock and "HALLMARK_STATE_DIR" in dock
          and "USER hallmark" in dock, "CMD / ENV / USER")
    c = run([sys.executable, "-m", "pytest", "--collect-only", "-q", "-p", "no:cacheprovider", "tests"], timeout=600)
    miss = [t for t in REQUIRED if t not in (c.stdout or "")]
    check("H3 tests present", not miss, f"missing: {miss}" if miss else f"{len(REQUIRED)} found")


guarded("env helper", env_helper)
guarded("code rules", code_rules)
invariants()
suites_vs_baseline()
finish("H3")
