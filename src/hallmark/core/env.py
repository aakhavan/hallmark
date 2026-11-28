"""Process environment: ``HALLMARK_*`` first, then ``GOVERNOR_*``.

``get`` never puts a value in a warning. ``child_env`` copies a mapping and
sets every resolved pair under both names so a child (dbt profiles, an older
process) still sees the name it was generated with.
"""

from __future__ import annotations

import os
import warnings
from collections.abc import Mapping

_warned: set[str] = set()


def label(suffix: str) -> str:
    """The public name, for messages. The value is never included."""
    return f"HALLMARK_{suffix}"


def reset_warnings() -> None:
    """Forget which old names have already warned. Tests call this."""
    _warned.clear()


def _resolve(mapping: Mapping[str, str], suffix: str) -> tuple[str | None, str]:
    """Return ``(value, kind)``. ``value`` is ``None`` when neither name is set.

    ``kind`` is ``"ignored"`` when the new name wins over a set old name,
    ``"old"`` when the old name is set and does not lose, else ``""``.
    """
    new_name = f"HALLMARK_{suffix}"
    old_name = f"GOVERNOR_{suffix}"
    new_set = new_name in mapping
    old_set = old_name in mapping
    new_val = mapping[new_name] if new_set else ""
    old_val = mapping[old_name] if old_set else ""
    kind = "ignored" if old_set and new_set and new_val != "" else ("old" if old_set else "")
    if new_set and new_val != "":
        return new_val, kind
    if old_set and old_val != "":
        return old_val, kind
    if new_set:
        return "", kind
    if old_set:
        return "", kind
    return None, ""


def _warn(suffix: str, kind: str) -> None:
    if kind not in ("old", "ignored"):
        return
    old = f"GOVERNOR_{suffix}"
    if old in _warned:
        return
    _warned.add(old)
    new = label(suffix)
    message = f"{old} is deprecated; set {new} (the old name still works)"
    if kind == "ignored":
        message += f"; it is ignored because {new} is set"
    warnings.warn(message, FutureWarning, stacklevel=3)


def pick(mapping: Mapping[str, str], suffix: str, default: str | None = None) -> str | None:
    """``get`` against an explicit mapping (a passed env, not only the process)."""
    value, kind = _resolve(mapping, suffix)
    _warn(suffix, kind)
    return default if value is None else value


def get(suffix: str, default: str | None = None) -> str | None:
    """``HALLMARK_<suffix>``, then ``GOVERNOR_<suffix>``, else ``default``.

    A non-empty new value wins. A non-empty old value is next. If either name
    is set to an empty string, that empty string is returned (the new name
    first): an empty value keeps today's meaning. Otherwise ``default``.
    """
    return pick(os.environ, suffix, default)


def child_env(base: Mapping[str, str] | None = None) -> dict[str, str]:
    """A copy of ``base`` (default ``os.environ``) with every pair set under both names."""
    src: Mapping[str, str] = os.environ if base is None else base
    out = dict(src)
    suffixes: set[str] = set()
    for key in src:
        if key.startswith("HALLMARK_"):
            suffixes.add(key[len("HALLMARK_"):])
        elif key.startswith("GOVERNOR_"):
            suffixes.add(key[len("GOVERNOR_"):])
    for suffix in suffixes:
        value, kind = _resolve(src, suffix)
        _warn(suffix, kind)
        if value is None:
            continue
        out[f"HALLMARK_{suffix}"] = value
        out[f"GOVERNOR_{suffix}"] = value
    return out


def set_default(suffix: str, value: str) -> None:
    """Set ``HALLMARK_<suffix>`` when neither name is present."""
    if f"HALLMARK_{suffix}" in os.environ or f"GOVERNOR_{suffix}" in os.environ:
        return
    os.environ[label(suffix)] = value
