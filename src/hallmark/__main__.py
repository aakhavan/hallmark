"""`python -m hallmark`: print the entry points, or run one of them.

An entry point is a `hallmark.<module>` that has a `__main__` block or a
`__main__.py`. The list is read from the package on disk.
"""

from __future__ import annotations

import re
import runpy
import sys
from pathlib import Path

PRODUCT = (
    "Hallmark — an agentic data platform: agents build a governed medallion warehouse from raw tables, "
    "people approve each step, and business users get answers only from certified data."
)

_MAIN = re.compile(r"""^if __name__ == ['"]__main__['"]:""", re.M)


def entry_points() -> list[str]:
    """Every runnable `hallmark.<module>`, in sorted order."""
    root = Path(__file__).resolve().parent
    found: set[str] = set()
    for path in sorted(root.rglob("*.py")):
        if "prompts" in path.parts or "certified_prompts" in path.parts:
            continue
        rel = path.relative_to(root)
        if path.name == "__main__.py":
            if rel.parts == ("__main__.py",):
                continue
            found.add("hallmark." + ".".join(rel.parts[:-1]))
            continue
        if _MAIN.search(path.read_text(encoding="utf-8")):
            found.add("hallmark." + ".".join(rel.with_suffix("").parts))
    return sorted(found)


def _usage(points: list[str]) -> str:
    lines = [PRODUCT, "", "usage: python -m hallmark <module> [args]", "", "entry points:"]
    lines.extend(f"  {name}" for name in points)
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> None:
    args = list(sys.argv[1:] if argv is None else argv)
    points = entry_points()
    if not args or args[0] in ("-h", "--help"):
        print(_usage(points))
        return
    name = args[0]
    module = name if name.startswith("hallmark.") else "hallmark." + name
    if module not in points:
        print(_usage(points), file=sys.stderr)
        raise SystemExit(2)
    sys.argv = [module, *args[1:]]
    runpy.run_module(module, run_name="__main__", alter_sys=True)


if __name__ == "__main__":
    main()
