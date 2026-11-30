"""Process environment: the new name wins, the old name still works, empty stays empty."""
import warnings

from hallmark.core import env as core_env


def test_env_new_name_wins(monkeypatch):
    core_env.reset_warnings()
    monkeypatch.setenv("HALLMARK_ZZA", "from-new")
    monkeypatch.setenv("GOVERNOR_ZZA", "from-old")
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        assert core_env.get("ZZA") == "from-new"
    assert len(caught) == 1
    text = str(caught[0].message)
    assert "GOVERNOR_ZZA" in text and "HALLMARK_ZZA" in text and "ignored" in text
    assert "from-new" not in text and "from-old" not in text


def test_env_old_name_works_with_one_warning(monkeypatch):
    core_env.reset_warnings()
    monkeypatch.delenv("HALLMARK_ZZB", raising=False)
    monkeypatch.setenv("GOVERNOR_ZZB", "from-old")
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        assert core_env.get("ZZB") == "from-old"
        assert core_env.get("ZZB") == "from-old"
    assert len(caught) == 1
    text = str(caught[0].message)
    assert "GOVERNOR_ZZB" in text and "HALLMARK_ZZB" in text
    assert "ignored" not in text and "from-old" not in text


def test_env_empty_value_keeps_meaning(monkeypatch):
    core_env.reset_warnings()
    monkeypatch.delenv("HALLMARK_ZZC", raising=False)
    monkeypatch.delenv("GOVERNOR_ZZC", raising=False)
    assert core_env.get("ZZC", "fallback") == "fallback"
    monkeypatch.setenv("HALLMARK_ZZC", "")
    monkeypatch.setenv("GOVERNOR_ZZC", "kept")
    assert core_env.get("ZZC", "fallback") == "kept"
    monkeypatch.setenv("HALLMARK_ZZD", "")
    monkeypatch.delenv("GOVERNOR_ZZD", raising=False)
    assert core_env.get("ZZD", "fallback") == ""


def test_child_env_sets_both_names():
    core_env.reset_warnings()
    base = {"PATH": "p", "HALLMARK_ZZF": "1", "GOVERNOR_ZZG": "2", "HALLMARK_ZZH": "n", "GOVERNOR_ZZH": "o"}
    out = core_env.child_env(base)
    assert out["HALLMARK_ZZF"] == "1" and out["GOVERNOR_ZZF"] == "1"
    assert out["HALLMARK_ZZG"] == "2" and out["GOVERNOR_ZZG"] == "2"
    assert out["HALLMARK_ZZH"] == "n" and out["GOVERNOR_ZZH"] == "n"
    assert out["PATH"] == "p"
