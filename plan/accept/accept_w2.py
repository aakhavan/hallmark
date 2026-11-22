"""W2 acceptance: run page chrome, Now card, steps timeline, guard path (docs/capstone/batch5.md section 42)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _console import APP, env_clean, front_end_checks, test_titles_present  # noqa: E402

env_clean()
from _common import check, finish, guarded  # noqa: E402


def static():
    copy = (APP / "src/copy.ts").read_text(encoding="utf-8") if (APP / "src/copy.ts").is_file() else ""
    miss = [c for c in ("COLUMN_UNKNOWN", "TABLE_NOT_ALLOWED", "PII_COLUMN", "UNSAFE_CAST") if c not in copy]
    check("refusal codes explained in copy.ts", not miss, f"missing: {miss}" if miss else "ok")
    check("guard path caption in copy.ts", "before it touches the warehouse" in copy, "caption missing")
    test_titles_present(["header chips show dash for unknown metrics", "now card shows the running node", "now card shows the finished status",
                         "steps timeline is newest last", "guard path explains each refusal code", "ask run defaults to the guard path tab"])


guarded("static", static)
front_end_checks()
finish("W2")
