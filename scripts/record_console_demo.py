"""Copy one live run into the console demo folder.

Usage: ``uv run python scripts/record_console_demo.py <run_id> --graph build|ask --name <name> [--deny <file>]``

The copy replaces the run id with ``--name``. A build run also writes artifacts from the
same code the API uses. Any event that breaks the run-log field rules, or any deny-list
value found in those files or in the original log, refuses the copy and leaves the demo
folder unchanged. A missing build target is named on stderr and the artifacts are empty.
``index.json`` records ``source_kind: recorded`` for the new name.
"""

from __future__ import annotations

import argparse
import json
import re
import string
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from governor.core.runtrace.log import TYPES, VERSION, log_path  # noqa: E402
from governor.integrations.console.artifacts import empty, from_target  # noqa: E402
from governor.integrations.console.runs import demo_dir, resolve_target, target_name  # noqa: E402

_NAME = re.compile(r"^[A-Za-z0-9_.-]{1,128}$")
_KNOWN = {
    "v", "ts", "run_id", "graph", "seq", "type", "node", "attempt", "duration_ms",
    "summary", "status", "metrics", "error_code", "target_name",
}
_METRIC_KEYS = {"llm_calls", "tokens_in", "tokens_out", "cost_usd"}
_TEXT_KEYS = ("node", "summary", "status", "error_code")
_LIMIT = 80
_NAME_CHARS = frozenset(string.ascii_letters + string.digits + "_.-")


class RecordError(RuntimeError):
    """The copy was refused. The demo folder is unchanged."""


def _whole(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _text_ok(value: object) -> bool:
    """Accept text RunLog writes. Truncation at 80 can leave one trailing space."""
    if not isinstance(value, str):
        return False
    flat = " ".join(value.split())
    return 1 <= len(value) <= _LIMIT and (value == flat or (len(value) == _LIMIT and value.rstrip() == flat))


def _ts_ok(value: object) -> bool:
    if not isinstance(value, str) or not value or len(value) > 40 or value != value.strip():
        return False
    try:
        datetime.fromisoformat(value)
    except ValueError:
        return False
    return True


def _target_ok(value: object) -> bool:
    if not isinstance(value, str) or value != value.strip() or not value or len(value) > 80:
        return False
    if not value[0].isalnum():
        return False
    return all(ch in _NAME_CHARS for ch in value)


def _number_ok(value: object) -> bool:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    if isinstance(value, float) and (value != value or value in (float("inf"), float("-inf"))):
        return False
    return True


def _check_events(events: list[dict], graph: str, name: str) -> None:
    if not events:
        raise RecordError("refused: field rules")
    for index, event in enumerate(events, start=1):
        if not isinstance(event, dict):
            raise RecordError("refused: field rules")
        if set(event) - _KNOWN:
            raise RecordError("refused: unknown field")
        for key in ("v", "ts", "run_id", "graph", "seq", "type"):
            if key not in event:
                raise RecordError("refused: field rules")
        if isinstance(event["v"], bool) or event["v"] != VERSION:
            raise RecordError("refused: field rules")
        if not _ts_ok(event["ts"]) or event["graph"] != graph or event["run_id"] != name:
            raise RecordError("refused: field rules")
        if not _whole(event["seq"]) or event["seq"] != index or event["type"] not in TYPES:
            raise RecordError("refused: field rules")
        for key in _TEXT_KEYS:
            if key in event and not _text_ok(event[key]):
                raise RecordError("refused: field rules")
        if "attempt" in event and (not _whole(event["attempt"]) or event["attempt"] < 1):
            raise RecordError("refused: field rules")
        if "duration_ms" in event and (not _whole(event["duration_ms"]) or event["duration_ms"] < 0):
            raise RecordError("refused: field rules")
        if "target_name" in event and (event["type"] != "run_started" or not _target_ok(event["target_name"])):
            raise RecordError("refused: field rules")
        if "metrics" not in event:
            continue
        metrics = event["metrics"]
        if not isinstance(metrics, dict) or not metrics:
            raise RecordError("refused: field rules")
        if set(metrics) - _METRIC_KEYS:
            raise RecordError("refused: unknown field")
        for key, value in metrics.items():
            if key == "cost_usd" and value is None:
                continue
            if not _number_ok(value):
                raise RecordError("refused: field rules")


def _read_strict(path: Path) -> tuple[str, list[dict]]:
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        raise RecordError("refused: run log missing") from None
    events: list[dict] = []
    for line in text.splitlines():
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            raise RecordError("refused: field rules") from None
        if not isinstance(row, dict) or not isinstance(row.get("run_id"), str):
            raise RecordError("refused: field rules")
        events.append(row)
    if not events:
        raise RecordError("refused: field rules")
    return text, events


def _deny_values(path: Path | None) -> list[str]:
    if path is None:
        return []
    if not path.is_file():
        raise RecordError("refused: deny file")
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        raise RecordError("refused: deny file") from None
    return [line.strip() for line in text.splitlines() if line.strip()]


def _denied(banned: list[str], texts: list[str]) -> bool:
    """Same substring rule as ``make_console_demo._assert_clean``: a deny line inside the text refuses."""
    if not banned:
        return False
    for text in texts:
        for item in banned:
            if item and item in text:
                return True
    return False


def _artifacts(events: list[dict]) -> dict:
    try:
        name = target_name(events)
        folder = resolve_target(name)
        if folder is None:
            label = name if name else "unknown"
            print(f"warning: target {label} was not found; artifacts will be empty", file=sys.stderr)
            payload = empty()
        else:
            payload = from_target(folder)
    except Exception:
        raise RecordError("refused: artifacts") from None
    if not isinstance(payload, dict):
        raise RecordError("refused: artifacts")
    return payload


def _load_index(path: Path) -> dict:
    if not path.exists():
        return {}
    if not path.is_file():
        raise RecordError("refused: index")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        raise RecordError("refused: index") from None
    if not isinstance(data, dict):
        raise RecordError("refused: index")
    return data


def _json_bytes(data: object) -> bytes:
    return (json.dumps(data, indent=2, sort_keys=True) + "\n").encode("utf-8")


def _publish(files: list[tuple[Path, bytes]]) -> None:
    saved: list[tuple[Path, bytes | None]] = []
    try:
        for path, data in files:
            saved.append((path, path.read_bytes() if path.is_file() else None))
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    except OSError:
        for path, old in reversed(saved):
            try:
                if old is None:
                    path.unlink(missing_ok=True)
                else:
                    path.write_bytes(old)
            except OSError:
                pass
        raise RecordError("refused: write") from None


def _safe_name(value: str) -> bool:
    return value not in {".", ".."} and _NAME.fullmatch(value) is not None


def record(run_id: str, graph: str, name: str, deny: Path | None = None) -> int:
    """Copy the run. Returns the event count. Raises ``RecordError`` and writes nothing on failure."""
    if graph not in ("build", "ask"):
        raise RecordError("refused: graph")
    if not _safe_name(run_id):
        raise RecordError("refused: run id")
    if not _safe_name(name):
        raise RecordError("refused: name")
    source = log_path(graph, run_id)
    if not source.is_file():
        raise RecordError("refused: run log missing")
    banned = _deny_values(deny)
    source_text, events = _read_strict(source)
    rewritten = []
    for event in events:
        copied = dict(event)
        copied["run_id"] = name
        rewritten.append(copied)
    _check_events(rewritten, graph, name)
    artifacts = _artifacts(rewritten) if graph == "build" else None
    demo = demo_dir()
    log_out = (demo / graph / f"{name}.jsonl").resolve()
    if log_out.parent != (demo / graph).resolve():
        raise RecordError("refused: name")
    index_path = demo / "index.json"
    index = _load_index(index_path)
    index[name] = {"graph": graph, "source_kind": "recorded"}
    files = [
        (log_out, ("\n".join(json.dumps(event, ensure_ascii=False) for event in rewritten) + "\n").encode("utf-8")),
        (index_path, _json_bytes(index)),
    ]
    if artifacts is not None:
        files.insert(1, (demo / graph / f"{name}.artifacts.json", _json_bytes(artifacts)))
    texts = [source_text, *(data.decode("utf-8") for _path, data in files)]
    if _denied(banned, texts):
        raise RecordError("refused: denied value")
    _publish(files)
    return len(rewritten)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Copy a live run into the console demo folder.")
    parser.add_argument("run_id")
    parser.add_argument("--graph", required=True, choices=("build", "ask"))
    parser.add_argument("--name", required=True)
    parser.add_argument("--deny", type=Path)
    args = parser.parse_args(argv)
    try:
        count = record(args.run_id, args.graph, args.name, args.deny)
    except RecordError as exc:
        print(exc, file=sys.stderr)
        return 1
    print(f"recorded {args.name} events {count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
