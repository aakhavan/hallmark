"""Record a live run as a console demo (batch5.md section 44). Offline. Temp dirs only."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

from hallmark.integrations.console.artifacts import empty, from_target
from hallmark.integrations.console.runs import list_runs

ROOT = Path(__file__).resolve().parents[2]


def _script():
    spec = importlib.util.spec_from_file_location(
        "record_console_demo", ROOT / "scripts" / "record_console_demo.py",
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _write(folder: Path, graph: str, run_id: str, events: list[dict], *, nested: bool = True) -> Path:
    path = folder / "runs" / graph / f"{run_id}.jsonl" if nested else folder / graph / f"{run_id}.jsonl"
    path.parent.mkdir(parents=True, exist_ok=True)
    text = "".join(json.dumps(event) + "\n" for event in events)
    path.write_bytes(text.encode("utf-8"))
    return path


def _snapshot(folder: Path) -> dict[str, bytes]:
    if not folder.exists():
        return {}
    return {
        path.relative_to(folder).as_posix(): path.read_bytes()
        for path in sorted(folder.rglob("*"))
        if path.is_file()
    }


def _events(run_id: str, graph: str, **extra) -> list[dict]:
    started = {
        "v": 1, "ts": "2026-04-01T00:00:00.000+00:00", "run_id": run_id, "graph": graph,
        "seq": 1, "type": "run_started",
    }
    started.update(extra)
    return [
        started,
        {
            "v": 1, "ts": "2026-04-01T00:00:01.000+00:00", "run_id": run_id, "graph": graph, "seq": 2,
            "type": "node_finished", "node": "summarise", "attempt": 1, "duration_ms": 1200,
            "summary": "built", "metrics": {"llm_calls": 3, "tokens_in": 100, "tokens_out": 20, "cost_usd": 0.01},
        },
        {
            "v": 1, "ts": "2026-04-01T00:00:02.000+00:00", "run_id": run_id, "graph": graph, "seq": 3,
            "type": "run_finished", "status": "built",
        },
    ]


def test_record_copies_run_and_artifacts(tmp_path, monkeypatch):
    script = _script()
    demo = tmp_path / "demo"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    monkeypatch.setenv("GOVERNOR_TARGETS_DIR", str(tmp_path / "targets"))
    shop = tmp_path / "targets" / "shop"
    (shop / "target").mkdir(parents=True)
    manifest = {"nodes": {
        "model.shop.int_orders": {
            "resource_type": "model", "name": "int_orders", "fqn": ["shop", "intermediate", "int_orders"],
        },
    }}
    (shop / "target" / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    demo.mkdir()
    (demo / "index.json").write_text(
        json.dumps({"kept": {"graph": "ask", "source_kind": "recorded"}}) + "\n", encoding="utf-8",
    )
    state = tmp_path / "state"
    build_events = _events("live-1", "build", target_name="shop")
    source = _write(state, "build", "live-1", build_events)
    before = source.read_bytes()
    _write(state, "ask", "ask-live", _events("ask-live", "ask"))

    assert script.record("live-1", "build", "shop-demo") == 3
    assert script.record("ask-live", "ask", "ask-demo") == 3

    written = [
        json.loads(line)
        for line in (demo / "build" / "shop-demo.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    assert [event["run_id"] for event in written] == ["shop-demo", "shop-demo", "shop-demo"]
    assert "live-1" not in (demo / "build" / "shop-demo.jsonl").read_text(encoding="utf-8")
    for src, out in zip(build_events, written, strict=True):
        assert out == {**src, "run_id": "shop-demo"}
    assert source.read_bytes() == before
    artifacts = json.loads((demo / "build" / "shop-demo.artifacts.json").read_text(encoding="utf-8"))
    assert artifacts == from_target(shop)
    assert artifacts["lineage"]["nodes"]
    assert not (demo / "ask" / "ask-demo.artifacts.json").exists()
    assert not (demo / "build" / "ask-demo.artifacts.json").exists()
    index = json.loads((demo / "index.json").read_text(encoding="utf-8"))
    assert index["shop-demo"] == {"graph": "build", "source_kind": "recorded"}
    assert index["ask-demo"] == {"graph": "ask", "source_kind": "recorded"}
    assert index["kept"] == {"graph": "ask", "source_kind": "recorded"}


def test_record_refuses_denied_values(tmp_path, monkeypatch):
    script = _script()
    demo = tmp_path / "demo"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    demo.mkdir()
    (demo / "keep.txt").write_bytes(b"keep")
    events = _events("live-1", "build", target_name="shop")
    events[1]["summary"] = "saw MARKER_VALUE_91"
    _write(tmp_path / "state", "build", "live-1", events)
    deny = tmp_path / "deny.txt"
    deny.write_text("\nMARKER_VALUE_91\n", encoding="utf-8")
    before = _snapshot(demo)

    with pytest.raises(script.RecordError, match="denied value"):
        script.record("live-1", "build", "shop-demo", deny)

    assert _snapshot(demo) == before
    assert "MARKER_VALUE_91" not in "".join(text.decode("utf-8") for text in before.values())


def test_record_refuses_denied_number(tmp_path, monkeypatch):
    script = _script()
    demo = tmp_path / "demo"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    demo.mkdir()
    (demo / "keep.txt").write_bytes(b"keep")
    events = _events("live-1", "ask")
    events[1]["metrics"]["tokens_in"] = 481516234
    _write(tmp_path / "state", "ask", "live-1", events)
    deny = tmp_path / "deny.txt"
    deny.write_text("481516234\n", encoding="utf-8")
    before = _snapshot(demo)

    with pytest.raises(script.RecordError, match="denied value"):
        script.record("live-1", "ask", "ask-demo", deny)

    assert _snapshot(demo) == before


def test_record_refuses_denied_artifact_key(tmp_path, monkeypatch):
    script = _script()
    demo = tmp_path / "demo"
    targets = tmp_path / "targets"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    monkeypatch.setenv("GOVERNOR_TARGETS_DIR", str(targets))
    shop = targets / "shop"
    (shop / "target").mkdir(parents=True)
    (shop / "target" / "manifest.json").write_text('{"nodes": {}}', encoding="utf-8")
    demo.mkdir()
    (demo / "keep.txt").write_bytes(b"keep")
    _write(tmp_path / "state", "build", "live-1", _events("live-1", "build", target_name="shop"))
    deny = tmp_path / "deny.txt"
    deny.write_text("lineage\n", encoding="utf-8")
    before = _snapshot(demo)

    with pytest.raises(script.RecordError, match="denied value"):
        script.record("live-1", "build", "shop-demo", deny)

    assert _snapshot(demo) == before


def test_record_refuses_denied_value_replaced_in_output(tmp_path, monkeypatch):
    script = _script()
    demo = tmp_path / "demo"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    demo.mkdir()
    (demo / "keep.txt").write_bytes(b"keep")
    _write(tmp_path / "state", "ask", "MARKER_VALUE_91", _events("MARKER_VALUE_91", "ask"))
    deny = tmp_path / "deny.txt"
    deny.write_text("MARKER_VALUE_91\n", encoding="utf-8")
    before = _snapshot(demo)

    with pytest.raises(script.RecordError, match="denied value"):
        script.record("MARKER_VALUE_91", "ask", "ask-demo", deny)

    assert _snapshot(demo) == before
    assert not (demo / "ask" / "ask-demo.jsonl").exists()


def test_record_warns_when_build_target_missing(tmp_path, monkeypatch, capsys):
    script = _script()
    demo = tmp_path / "demo"
    targets = tmp_path / "targets"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    monkeypatch.setenv("GOVERNOR_TARGETS_DIR", str(targets))
    demo.mkdir()
    _write(tmp_path / "state", "build", "live-1", _events("live-1", "build", target_name="shop"))

    assert script.record("live-1", "build", "shop-demo") == 3

    err = capsys.readouterr().err.strip().splitlines()
    assert err == ["warning: target shop was not found; artifacts will be empty"]
    assert str(targets) not in err[0]
    artifacts = json.loads((demo / "build" / "shop-demo.artifacts.json").read_text(encoding="utf-8"))
    assert artifacts == empty()


def test_record_refuses_unknown_fields(tmp_path, monkeypatch):
    script = _script()
    demo = tmp_path / "demo"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    demo.mkdir()
    (demo / "index.json").write_text("{}\n", encoding="utf-8")
    events = _events("live-1", "ask")
    events[0]["question"] = "How much was billed?"
    _write(tmp_path / "state", "ask", "live-1", events)
    before = _snapshot(demo)

    with pytest.raises(script.RecordError, match="unknown field"):
        script.record("live-1", "ask", "ask-demo")

    assert _snapshot(demo) == before
    assert "How much was billed?" not in (demo / "index.json").read_text(encoding="utf-8")


def test_record_copies_summary_cut_on_a_space(tmp_path, monkeypatch):
    """RunLog truncates at 80 and can leave a trailing space. That live summary must copy unchanged."""
    script = _script()
    demo = tmp_path / "demo"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    demo.mkdir()
    summary = ("n" * 79) + " "
    events = _events("live-1", "ask")
    events[1]["summary"] = summary
    _write(tmp_path / "state", "ask", "live-1", events)

    assert script.record("live-1", "ask", "ask-demo") == 3

    written = [
        json.loads(line)
        for line in (demo / "ask" / "ask-demo.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    assert written[1]["summary"] == summary
    assert len(written[1]["summary"]) == 80
    assert written[1]["summary"].endswith(" ")


def test_recorded_demos_listed_first(tmp_path, monkeypatch):
    demo = tmp_path / "demo"
    monkeypatch.setenv("GOVERNOR_DEMO_DIR", str(demo))
    state = tmp_path / "state"

    def pair(run_id: str, graph: str, ts: str) -> list[dict]:
        return [
            {"v": 1, "ts": ts, "run_id": run_id, "graph": graph, "seq": 1, "type": "run_started"},
            {"v": 1, "ts": ts, "run_id": run_id, "graph": graph, "seq": 2, "type": "run_finished", "status": "built"},
        ]

    _write(demo, "build", "rec-new", pair("rec-new", "build", "2026-03-02T00:00:00.000+00:00"), nested=False)
    _write(demo, "ask", "rec-old", pair("rec-old", "ask", "2026-03-01T00:00:00.000+00:00"), nested=False)
    _write(demo, "build", "gen-demo", pair("gen-demo", "build", "2026-08-01T00:00:00.000+00:00"), nested=False)
    _write(state, "ask", "live-new", pair("live-new", "ask", "2026-09-01T00:00:00.000+00:00"))
    (demo / "index.json").write_text(json.dumps({
        "rec-new": {"graph": "build", "source_kind": "recorded"},
        "rec-old": {"graph": "ask", "source_kind": "recorded"},
        "gen-demo": {"graph": "build", "source_kind": "generated"},
    }), encoding="utf-8")

    rows = list_runs(None, 50)
    assert [row["run_id"] for row in rows] == ["rec-new", "rec-old", "gen-demo", "live-new"]
    by_id = {row["run_id"]: row for row in rows}
    assert by_id["rec-new"]["source"] == "demo" and by_id["rec-new"]["source_kind"] == "recorded"
    assert by_id["rec-old"]["source"] == "demo" and by_id["rec-old"]["source_kind"] == "recorded"
    assert by_id["gen-demo"]["source"] == "demo" and by_id["gen-demo"]["source_kind"] == "generated"
    assert by_id["live-new"]["source"] == "live" and "source_kind" not in by_id["live-new"]
    assert [row["run_id"] for row in list_runs("build", 50)] == ["rec-new", "gen-demo"]
    assert list_runs(None, 1)[0]["run_id"] == "rec-new"
