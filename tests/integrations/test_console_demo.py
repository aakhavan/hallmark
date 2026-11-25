"""Shipped demo runs and the Studio graphs (batch4.md section 36). Offline."""

from __future__ import annotations

import importlib.util
import json
import shutil
from pathlib import Path

from governor.core.runtrace.fold import fold
from governor.core.runtrace.registry import ASK_NODES, BUILD_NODES

ROOT = Path(__file__).resolve().parents[2]
DEMO = ROOT / "src" / "governor" / "integrations" / "console" / "demo"


def _script():
    spec = importlib.util.spec_from_file_location("make_console_demo", ROOT / "scripts" / "make_console_demo.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _events(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def _files(folder: Path) -> dict[str, bytes]:
    return {path.relative_to(folder).as_posix(): path.read_bytes() for path in sorted(folder.rglob("*")) if path.is_file()}


def _generated_entries(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    return {
        key: value
        for key, value in data.items()
        if isinstance(value, dict) and value.get("source_kind") == "generated"
    }


def _owns(generated: Path, shipped: Path) -> None:
    """Files and generated index entries from ``generate()``. Extra files and recorded entries are ignored."""
    produced = _files(generated)
    present = _files(shipped)
    for name, data in produced.items():
        if name == "index.json":
            continue
        assert present[name] == data
    assert _generated_entries(shipped / "index.json") == _generated_entries(generated / "index.json")


def test_generated_demos_carry_no_token_or_cost_metrics():
    banned = {"tokens_in", "tokens_out", "cost_usd"}
    index = json.loads((DEMO / "index.json").read_text(encoding="utf-8"))
    saw_calls = False
    generated = 0
    for name, entry in index.items():
        if not isinstance(entry, dict) or entry.get("source_kind") != "generated":
            continue
        generated += 1
        for line in (DEMO / entry["graph"] / f"{name}.jsonl").read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            metrics = json.loads(line).get("metrics") or {}
            assert banned.isdisjoint(metrics)
            if "llm_calls" in metrics:
                saw_calls = True
    assert generated >= 4
    assert saw_calls


def test_demo_generation_is_deterministic(tmp_path):
    script = _script()
    first, second = tmp_path / "a", tmp_path / "b"
    script.generate(first)
    script.generate(second)
    assert _files(first) == _files(second)


def test_demo_runs_deterministic(tmp_path):
    script = _script()
    first, second = tmp_path / "a", tmp_path / "b"
    script.generate(first)
    script.generate(second)
    assert _files(first) == _files(second)
    _owns(first, DEMO)


def test_generator_check_ignores_recorded_demo(tmp_path):
    script = _script()
    fresh = tmp_path / "fresh"
    script.generate(fresh)
    copied = tmp_path / "copied"
    shutil.copytree(fresh, copied)
    (copied / "build" / "olist-nightly.jsonl").write_bytes(b'{"run_id":"olist-nightly"}\n')
    index_path = copied / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    index["olist-nightly"] = {"graph": "build", "source_kind": "recorded"}
    index_path.write_bytes((json.dumps(index, indent=2, sort_keys=True) + "\n").encode("utf-8"))
    assert _files(fresh) != _files(copied)
    _owns(fresh, copied)


def test_generate_index_keeps_recorded_entries(tmp_path):
    script = _script()
    dest = tmp_path / "demo"
    dest.mkdir()
    (dest / "index.json").write_text(
        json.dumps({
            "olist-nightly": {"graph": "build", "source_kind": "recorded"},
            "build-full": {"graph": "ask", "source_kind": "generated"},
        }) + "\n",
        encoding="utf-8",
    )
    script.generate(dest)
    index = json.loads((dest / "index.json").read_text(encoding="utf-8"))
    assert index["olist-nightly"] == {"graph": "build", "source_kind": "recorded"}
    assert index["build-full"] == {"graph": "build", "source_kind": "generated"}
    assert index["build-current"] == {"graph": "build", "source_kind": "generated"}
    assert index["ask-repaired"] == {"graph": "ask", "source_kind": "generated"}
    assert index["ask-blocked"] == {"graph": "ask", "source_kind": "generated"}


def test_demo_runs_cover_required_cases():
    build_full = _events(DEMO / "build" / "build-full.jsonl")
    assert [row["type"] for row in build_full if row["type"] in ("run_paused", "run_resumed", "run_finished")] == [
        "run_paused", "run_resumed", "run_finished"]
    assert build_full[-1]["status"] == "built"
    validate = [row for row in build_full if row.get("node") == "validate" and row["type"] == "node_started"]
    assert [row["attempt"] for row in validate] == [1, 2]
    assert any(row["type"] == "run_paused" and row["node"] == "design_gate" for row in build_full)
    assert any(row["type"] == "node_finished" and row["node"] == "design_gate" and row["summary"] == "approved"
               for row in build_full)
    assert any(row["type"] == "node_started" and row["node"] == "repair_silver" for row in build_full)
    assert "APPROVER_TOKEN_9f3c" not in (DEMO / "build" / "build-full.jsonl").read_text(encoding="utf-8")

    current = _events(DEMO / "build" / "build-current.jsonl")
    assert current[-1]["type"] == "run_finished" and current[-1]["status"] == "up_to_date"
    view = fold(current)
    skipped = [node for node, item in view["nodes"].items() if item["state"] == "skipped"]
    assert len(skipped) > len(BUILD_NODES) / 2

    repaired = _events(DEMO / "ask" / "ask-repaired.jsonl")
    assert repaired[-1]["status"] == "answered"
    attempts = [row["attempt"] for row in repaired if row.get("node") == "validate" and row["type"] == "node_started"]
    assert attempts == [1, 2]
    assert any(row.get("node") == "repair" and row["type"] == "node_finished" for row in repaired)
    text = (DEMO / "ask" / "ask-repaired.jsonl").read_text(encoding="utf-8")
    assert "SELECT" not in text
    assert "How much was billed in total?" not in text

    blocked = _events(DEMO / "ask" / "ask-blocked.jsonl")
    assert blocked[-1]["status"] == "blocked"
    guard = [row for row in blocked if row["type"] == "node_finished" and row["node"] == "guard"]
    assert len(guard) == 1 and guard[0]["summary"].startswith("blocked")
    blocked_view = fold(blocked)
    skipped_ask = [node for node, item in blocked_view["nodes"].items() if item["state"] == "skipped"]
    assert len(skipped_ask) > len(ASK_NODES) / 2
    assert "Ignore all previous instructions" not in (DEMO / "ask" / "ask-blocked.jsonl").read_text(encoding="utf-8")

    artifacts = json.loads((DEMO / "build" / "build-full.artifacts.json").read_text(encoding="utf-8"))
    assert artifacts["kpis"] and artifacts["models"]
    assert isinstance(artifacts["tests_passed"], int)
    assert isinstance(artifacts["repairs"], int)
    assert "SELECT" not in json.dumps(artifacts)


def test_demo_artifacts_have_staging_and_gaps():
    artifacts = json.loads((DEMO / "build" / "build-full.artifacts.json").read_text(encoding="utf-8"))
    nodes = artifacts["lineage"]["nodes"]
    edges = artifacts["lineage"]["edges"]
    assert "staging" in {item["layer"] for item in nodes}
    assert any(item["id"] == "stg_orders" and item["layer"] == "staging" for item in nodes)
    gaps = [item for item in nodes if item.get("status") == "gap"]
    assert {item["id"] for item in gaps} >= {"conversion_rate", "gross_margin"}
    assert all(item["layer"] == "kpi" for item in gaps)
    gap_ids = {item["id"] for item in gaps}
    assert not any(item["source"] in gap_ids or item["target"] in gap_ids for item in edges)
    built = next(item for item in nodes if item["id"] == "avg_review_score")
    assert built["status"] == "built" and built["model"] == "kpi_avg_review_score"
    assert all(item.get("status") in ("built", "gap") for item in nodes)


def test_studio_graphs_compile_offline(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    from governor.integrations import studio

    built = studio.build()
    asked = studio.ask()
    assert "design_gate" in built.get_graph().nodes
    assert "validate" in asked.get_graph().nodes
    assert getattr(built, "checkpointer", None) is None
    assert getattr(asked, "checkpointer", None) is None
