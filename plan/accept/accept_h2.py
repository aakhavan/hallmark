"""H2 acceptance: package and imports (docs/capstone/batch7.md sections 51, 54)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _rename import ONE_LINE, PKG_REF, env_clean_all, invariants, lines_with, suites_vs_baseline  # noqa: E402

env_clean_all()
from _common import ROOT, check, finish, guarded, run  # noqa: E402

CODE = ["src/*", "tests/*", "scripts/*", "fixture/*", "apps/streamlit/*", "airflow/*", "testbed/*", "Dockerfile",
        "docker-compose.yml", "langgraph.json", "pyproject.toml"]


def package():
    check("src/governor is gone", not (ROOT / "src/governor").exists(), "src/governor still exists")
    check("src/hallmark/__init__.py", (ROOT / "src/hallmark/__init__.py").is_file(), "missing")
    check("src/hallmark/__main__.py", (ROOT / "src/hallmark/__main__.py").is_file(), "missing")
    import tomllib  # noqa: PLC0415
    pp = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    proj = pp.get("project", {})
    check("distribution name hallmark", proj.get("name") == "hallmark", f"name = {proj.get('name')!r}")
    check("pyproject description is the one-liner", proj.get("description") == ONE_LINE, repr(proj.get("description"))[:120])
    pk = pp.get("tool", {}).get("hatch", {}).get("build", {}).get("targets", {}).get("wheel", {}).get("packages")
    check("wheel packages src/hallmark", pk == ["src/hallmark"], f"{pk}")
    check("script hallmark", proj.get("scripts", {}).get("hallmark") == "hallmark.__main__:main",
          f"{proj.get('scripts')}")
    lock = (ROOT / "uv.lock").read_text(encoding="utf-8")
    check("uv.lock names hallmark", 'name = "hallmark"' in lock and 'name = "governor"' not in lock, "run `uv lock`")


def cli():
    r = run([sys.executable, "-m", "hallmark", "--help"], timeout=120)
    out = (r.stdout or "") + (r.stderr or "")
    check("python -m hallmark --help", r.returncode == 0 and "hallmark.build" in out and "Hallmark" in out,
          f"rc {r.returncode}: {out.strip()[:160]}")
    r = run(["uv", "run", "hallmark", "--help"], timeout=300)
    check("hallmark --help (script)", r.returncode == 0 and "hallmark" in (r.stdout or "").lower(), f"rc {r.returncode}")
    r = run([sys.executable, "-m", "hallmark", "no_such_module"], timeout=120)
    check("unknown module exits 2", r.returncode == 2, f"rc {r.returncode}")


def refs():
    left = lines_with(CODE, PKG_REF, skip_md=True)
    check("no old package references in code", not left, f"{len(left)}: {left[:6]}" if left else "ok")
    c = run([sys.executable, "-m", "pytest", "--collect-only", "-q", "-p", "no:cacheprovider", "tests"], timeout=600)
    check("test_cli_help_lists_entry_points present", "test_cli_help_lists_entry_points" in (c.stdout or ""), "missing")


guarded("package", package)
guarded("cli", cli)
guarded("refs", refs)
invariants()
suites_vs_baseline()
finish("H2")
