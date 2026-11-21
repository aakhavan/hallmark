"""W3 acceptance: lineage with edges (docs/capstone/batch5.md section 43)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _console import env_clean, front_end_checks, test_titles_present  # noqa: E402

env_clean()
from _common import ROOT, check, finish, guarded, pytest_check  # noqa: E402
from _frozen2 import frozen_capstone_ok  # noqa: E402


def static():
    ok, detail = frozen_capstone_ok()
    check("capstone ground truth unchanged", ok, detail)
    demo = ROOT / "src/governor/integrations/console/demo"
    arts = sorted(demo.rglob("*.artifacts.json"))
    if not arts:
        check("demo artifacts", False, "none found")
    for p in arts:
        try:
            lin = json.loads(p.read_text(encoding="utf-8")).get("lineage", {})
            layers = {n.get("layer") for n in lin.get("nodes", [])}
            gaps = [n for n in lin.get("nodes", []) if n.get("status") == "gap"]
            check(f"{p.name}: staging layer", "staging" in layers, str(sorted(x for x in layers if x)))
            check(f"{p.name}: gap KPIs as nodes", len(gaps) >= 1, f"{len(gaps)} gap nodes")
        except (OSError, ValueError) as exc:
            check(f"{p.name}", False, type(exc).__name__)
    test_titles_present(["lineage draws every edge", "lineage orders rows to group KPIs by model",
                         "selecting a KPI highlights its upstream", "gap KPIs are dashed"])


guarded("static", static)
pytest_check("tests/api", ["test_artifacts_lineage_has_staging_layer", "test_artifacts_lineage_includes_gap_kpis"])
pytest_check("tests/integrations", ["test_demo_artifacts_have_staging_and_gaps"])
pytest_check("tests")
pytest_check("tests/build")
front_end_checks()
finish("W3")
