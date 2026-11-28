"""Slack settings, read from env only (batch2c section 17). Tokens are read by name and never printed.

- ``SLACK_BOT_TOKEN`` (xoxb-...), ``SLACK_APP_TOKEN`` (xapp-..., Socket Mode)
- ``HALLMARK_SLACK_CHANNEL``: channel for build messages (default ``governor``)
- ``HALLMARK_SLACK_APPROVERS``: comma-separated Slack user ids allowed to approve, reject and publish
- ``HALLMARK_SLACK_RUNNERS``: comma-separated Slack user ids allowed to ``/hallmark run`` (default: the approvers)
- ``HALLMARK_SLACK_NAMES``: ``<user id>=<name>`` pairs; the name becomes ``approved_by``
- ``HALLMARK_SLACK_TARGETS``: ``<name>=<path>`` pairs, for example ``olist=..\\olist-dbt`` (relative to the repo)
- ``HALLMARK_SLACK_LLM``: the build model for run, approve and reject (``openrouter`` default, or ``fake:<script>``)
- ``HALLMARK_SLACK_ASK_ROLE``: the reader role for ``/hallmark ask`` (default ``analyst``; one of the certified
  reader roles, else a configuration error at start)
- ``HALLMARK_SLACK_ASKERS``: comma-separated Slack user ids allowed to ``/hallmark ask``, or ``*`` for everyone
  (default: the runners)
- ``HALLMARK_SLACK_ASK_LLM``: the model for ``/hallmark ask`` (``openrouter`` default, or ``fake:<script>``)
- ``HALLMARK_TENANTS`` (batch3.md section 32): the tenant registry file. When set, the targets are the tenant names
  (each run, approve, reject and publish goes to its tenant) and ``HALLMARK_SLACK_TARGETS`` is ignored with a
  start-up warning. Unset: single-tenant, exactly as before.
"""

from __future__ import annotations

from hallmark.core import env as core_env

import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Mapping

from hallmark.core import legacy, paths
from hallmark.core.serving import READER_ROLES
from hallmark.core.tenancy import ENV_TENANTS, Tenant, TenantError, load_tenants

DEFAULT_CHANNEL = legacy.SLACK_CHANNEL
DEFAULT_ASK_ROLE = "analyst"
EVERYONE = "*"
NOTIFIER_SPEC = "hallmark.integrations.slack.notifier:notify"
TARGET_NAME = re.compile(r"^[A-Za-z0-9_-]+$")
TARGETS_IGNORED = (f"HALLMARK_SLACK_TARGETS is ignored: {core_env.label(ENV_TENANTS)} is set, so the targets are the tenant names "
                   "of the registry")


class ConfigError(ValueError):
    """A setting cannot be parsed; the message names the variable, never its value."""


def _pairs(raw: str | None, var: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for item in (raw or "").split(","):
        item = item.strip()
        if not item:
            continue
        key, sep, value = item.partition("=")
        if not sep or not key.strip() or not value.strip():
            raise ConfigError(f"{var}: every entry must be <key>=<value>")
        out[key.strip()] = value.strip()
    return out


def _ids(raw: str | None) -> frozenset[str]:
    return frozenset(a.strip() for a in (raw or "").split(",") if a.strip())


def _target_path(raw: str) -> Path:
    p = Path(raw)
    return (p if p.is_absolute() else paths.ROOT / p).resolve()


@dataclass(frozen=True)
class SlackConfig:
    bot_token: str | None = None
    app_token: str | None = None
    channel: str = DEFAULT_CHANNEL
    approvers: frozenset[str] = frozenset()
    runners: frozenset[str] | None = None  # None: the approvers
    names: dict[str, str] = field(default_factory=dict)
    targets: dict[str, Path] = field(default_factory=dict)
    llm: str = "openrouter"
    ask_role: str = DEFAULT_ASK_ROLE
    askers: frozenset[str] | None = None  # None: the runners; {"*"}: everyone
    ask_llm: str = "openrouter"
    tenants: dict[str, Tenant] = field(default_factory=dict)  # HALLMARK_TENANTS (empty: single-tenant)
    warnings: tuple[str, ...] = ()  # printed at start-up (never the value of a setting)

    def __post_init__(self) -> None:
        if self.ask_role not in READER_ROLES:
            raise ConfigError(f"HALLMARK_SLACK_ASK_ROLE: must be one of {', '.join(sorted(READER_ROLES))}")

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "SlackConfig":
        env = os.environ if env is None else env
        targets: dict[str, Path] = {}
        tenants: dict[str, Tenant] = {}
        warnings: list[str] = []
        raw_tenants = (core_env.pick(env, ENV_TENANTS) or "").strip()
        if raw_tenants:
            # batch3 section 32.1: the registry names the targets; HALLMARK_SLACK_TARGETS is ignored
            try:
                tenants = load_tenants(raw_tenants)
            except TenantError as exc:
                raise ConfigError(f"{core_env.label(ENV_TENANTS)}: {exc}") from None
            targets = {name: t.target for name, t in tenants.items()}
            if (core_env.pick(env, "SLACK_TARGETS") or "").strip():
                warnings.append(TARGETS_IGNORED)
        else:
            for name, raw in _pairs(core_env.pick(env, "SLACK_TARGETS"), core_env.label("SLACK_TARGETS")).items():
                if not TARGET_NAME.match(name):
                    raise ConfigError(f"{core_env.label('SLACK_TARGETS')}: target names use letters, digits, _ and - only")
                targets[name] = _target_path(raw)
        approvers = _ids(core_env.pick(env, "SLACK_APPROVERS"))
        raw_runners = core_env.pick(env, "SLACK_RUNNERS")
        runners = _ids(raw_runners) if raw_runners and raw_runners.strip() else None
        raw_askers = core_env.pick(env, "SLACK_ASKERS")
        askers = _ids(raw_askers) if raw_askers and raw_askers.strip() else None
        return cls(bot_token=env.get("SLACK_BOT_TOKEN") or None, app_token=env.get("SLACK_APP_TOKEN") or None,
                   channel=(core_env.pick(env, "SLACK_CHANNEL") or DEFAULT_CHANNEL).strip().lstrip("#"),
                   approvers=approvers, runners=runners,
                   names=_pairs(core_env.pick(env, "SLACK_NAMES"), core_env.label("SLACK_NAMES")),
                   targets=targets, llm=(core_env.pick(env, "SLACK_LLM") or "openrouter").strip(),
                   ask_role=(core_env.pick(env, "SLACK_ASK_ROLE") or DEFAULT_ASK_ROLE).strip(),
                   askers=askers, ask_llm=(core_env.pick(env, "SLACK_ASK_LLM") or "openrouter").strip(),
                   tenants=tenants, warnings=tuple(warnings))

    def is_approver(self, user_id: str) -> bool:
        return user_id in self.approvers

    def is_runner(self, user_id: str) -> bool:
        """``HALLMARK_SLACK_RUNNERS`` may start builds; unset, the approvers may."""
        return user_id in (self.approvers if self.runners is None else self.runners)

    def is_asker(self, user_id: str) -> bool:
        """``HALLMARK_SLACK_ASKERS`` (``*``: everyone) may ``/hallmark ask``; unset, the runners may."""
        if self.askers is None:
            return self.is_runner(user_id)
        return EVERYONE in self.askers or (bool(user_id) and user_id in self.askers)

    def name_for(self, user_id: str) -> str:
        """The ``approved_by`` name: the mapped name, else the Slack user id."""
        return self.names.get(user_id) or user_id


def workspace() -> tuple[Path, str]:
    """The knowledge folder this process serves and the build database as ``host:port/db`` (batch3 section 27).
    Never a user name, password or full DSN."""
    from hallmark.build.workspace import build_address

    return paths.KNOWLEDGE, build_address()


def tenant_list(tenants: Mapping[str, Tenant]) -> str:
    """``<name>: <host>:<port>/<db>`` per tenant (batch3 section 32.3); never a user, password or full DSN."""
    return ", ".join(f"{name}: {tenants[name].address}" for name in sorted(tenants))


def start_line(config: SlackConfig) -> str:
    """The one line printed before connecting: channel, targets, knowledge folder and build database; with a
    tenant registry, each tenant and its database instead."""
    if config.tenants:
        return f"hallmark slack: Socket Mode, channel #{config.channel}, tenants {tenant_list(config.tenants)}"
    knowledge, database = workspace()
    return (f"hallmark slack: Socket Mode, channel #{config.channel}, targets {sorted(config.targets) or 'none'}, "
            f"knowledge {knowledge}, database {database}")


def ensure_notifier_registered(env: dict | None = None) -> None:
    """Add the Slack notifier to ``HALLMARK_BUILD_NOTIFIERS`` (builds started from the app report to Slack)."""
    env = os.environ if env is None else env
    specs = [s.strip() for s in (core_env.pick(env, "BUILD_NOTIFIERS") or "").split(",") if s.strip()]
    if NOTIFIER_SPEC not in specs:
        env[core_env.label("BUILD_NOTIFIERS")] = ",".join(specs + [NOTIFIER_SPEC])


__all__ = ["ConfigError", "DEFAULT_ASK_ROLE", "DEFAULT_CHANNEL", "EVERYONE","NOTIFIER_SPEC", "SlackConfig", "TARGETS_IGNORED",
           "ensure_notifier_registered", "start_line", "tenant_list", "workspace"]
