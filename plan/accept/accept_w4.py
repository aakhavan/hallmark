"""W4 acceptance: recorded demo runs (docs/capstone/batch5.md section 44)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _console import env_clean, front_end_checks  # noqa: E402

env_clean()
from _common import ROOT, check, finish, guarded, pytest_check  # noqa: E402
from _frozen2 import frozen_capstone_ok  # noqa: E402


def static():
    ok, detail = frozen_capstone_ok()
    check("capstone ground truth unchanged", ok, detail)
    check("record script", (ROOT / "scripts/record_console_demo.py").is_file(), "missing")
    doc = ROOT / "docs/console.md"
    t = doc.read_text(encoding="utf-8") if doc.is_file() else ""
    check("docs: record a real run", "Record a real run as a demo" in t, "section missing in docs/console.md")


guarded("static", static)
pytest_check("tests/integrations", ["test_record_copies_run_and_artifacts", "test_record_refuses_denied_values",
                                    "test_record_refuses_unknown_fields", "test_recorded_demos_listed_first"])
pytest_check("tests")
pytest_check("tests/build")
front_end_checks()
finish("W4")
