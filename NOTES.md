# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
H3 done: hallmark.core.env (get/pick/child_env/label/set_default/reset_warnings) is the single env reader, with HALLMARK_* names first and GOVERNOR_* as a fallback that gives one FutureWarning per name. hallmark.core.legacy holds every kept external name (dev_governor schema, governor_* roles and passwords, <target>/governor folder, dbt profile 'governor', the governor/build- branch prefix, persisted tables, Slack action ids and channel). dbt and other child envs come from child_env, so existing targets keep working. Slack answers /hallmark and /governor through one handler. MCP servers are named hallmark-*. The Docker image is hallmark:local with user hallmark, and compose passes both names and keeps the data volumes. Tests: 812 passed (baseline 804), 33 skipped.

## Open questions
- G2b gate review (claude.ai, 22 Oct): golden set fine; but `fixture/build_green.py` stamps as_of from the wall clock (Sprint 4 behaviour), so a rebuild on another day shifts days_outstanding/overdue answers and breaks the golden as_of check. Spec change for G3 (item 0 + locked check): pin as_of in `fixture/AS_OF` = 2026-10-22T14:11:26+00:00. Needs `factory relock` before `approve G2b`.
- `fct_invoices.days_outstanding` follows the spec literally: 0 only when fully paid. Void invoices (416 not paid) therefore show days outstanding. Should void count as 0 / be excluded? (Amir decides; one-line change in the SQL.)
- `as_of` is the build's wall-clock instant (S4 design: source freshness needs `_loaded_at` within 12 h). Data dates are fixed (seed 42) but `days_outstanding` shifts with each rebuild. Pin as_of if golden answers must be stable across rebuilds.
- `governor.core.config` replaces S4 `triage.config`, which was not imported. Values reconstructed: `ALLOWED_MODELS` from the S4 test, MAX_TOKENS 4096 from the llm docstring; `FAST_MODEL` (`openai/gpt-5-nano`) and `EMBED_MODEL` (`openai/text-embedding-3-small`) are guesses, overridable by env. Check before G4/G5 use them.
- `chromadb` is not a dependency (not in the G1 list). `retrieval.build_index/load_index` need it; add it in the step that uses dense retrieval.
- access.yaml: every model and grant name matches the real warehouse (allowlist = the four marts; `dim_accounts.contact_email` exists and is tagged `email`). No renames needed.
- Capstone brief not yet available; PLAN §1 holds the provisional stance (ask = spine, one triage path = stretch).
- G2b gold numbers are frozen against as_of 2026-10-22T14:11:26+00:00 and the current green build. m05, m06 and j04 depend on days_outstanding / paid amounts; a rebuild that moves as_of changes them and the gold must be rechecked (FROZEN hashes cover the files, not the results).
- G2b metric gold (m01-m03) mirrors metrics.yaml and returns (month_start, value). compare needs equal column counts, so a bare number fails these items. Amir: keep (forces the snapshot month to be stated), or drop month_start from the gold?
- Sol suggested comparing column names/types in the checker; kept name-agnostic on purpose (LLM aliases vary; Spider-style execution accuracy), with equal column counts and permutation matching.

- G3: dbt `source freshness` measures `_loaded_at` against the wall clock (DuckDB now()), and `_loaded_at` is now the pinned as_of, so green sources report warn after 12 h and error after 24 h. build_green.py accepts that (status pass/warn/error, 2 results) instead of failing. Side effect: green sources.json / meta.freshness are not "pass", so `lineage.failing_nodes` on the green build would flag the two sources. Clean fix (outside G3 paths): a project macro overriding `collect_freshness` to use `var('as_of')` as snapshotted_at, or `loaded_at_query` in _sources.yml. Amir decides.
- G3: the prompt gave AS_OF as `2026-10-22T14:11:26+00:00`, but the locked check compares against `str()` of the YAML datetime, so fixture/AS_OF and as_of.txt use `2026-10-22 14:11:26+00:00` (same instant; fromisoformat reads both).
- G3: `--llm` defaults to `fake` so nothing spends money by accident; G10 must pass `--llm openrouter`. The report records `llm`.

## H2 result
*Package and imports, 27 Nov 2026 20:43.*

Implementer `cursor-grok`; reviewers `claude-me-opus`: pass; 0 fix loop(s); branch `factory/H2`.

| check | ok | detail |
|---|---|---|
| src/governor is gone | yes | src/governor still exists |
| src/hallmark/__init__.py | yes | missing |
| src/hallmark/__main__.py | yes | missing |
| distribution name hallmark | yes | name = 'hallmark' |
| pyproject description is the one-liner | yes | 'Hallmark — an agentic data platform: agents build a governed medallion warehouse from raw tables, people approve each s |
| wheel packages src/hallmark | yes | ['src/hallmark'] |
| script hallmark | yes | {'hallmark': 'hallmark.__main__:main'} |
| uv.lock names hallmark | yes | run `uv lock` |
| python -m hallmark --help | yes | rc 0: Hallmark � an agentic data platform: agents build a governed medallion warehouse from raw tables, people approve e |
| hallmark --help (script) | yes | rc 0 |
| unknown module exits 2 | yes | rc 2 |
| no old package references in code | yes | ok |
| test_cli_help_lists_entry_points present | yes | missing |
| history files untouched | yes | ok |
| evaluation/ byte-identical | yes | ok |
| prompt files found in base | yes | none |
| prompt files byte-identical | yes | 11 identical |
| knowledge YAML parses identical | yes | ok |
| baseline.json readable | yes | docs/rename/baseline.json missing or invalid |
| pytest tests vs baseline | yes | 805 passed (baseline 804), 33 skipped |
| pytest tests/build vs baseline | yes | 208 passed (baseline 208), 12 skipped |
| pytest tests/integrations vs baseline | yes | 63 passed (baseline 63), 0 skipped |

Review: H2 moves src/governor to src/hallmark in one git mv (renames in status) and has no import shim. Imports, module strings, -m commands, langgraph.json, Dockerfile RUN/CMD, airflow command and scripts all use hallmark. pyproject name/description/packages/script are exact; uv.lock only renames and reorders, no dependency drift. __main__.py scans for real entry points and uses runpy; an unknown module exits 2. Prompts and evaluation/ are byte-identical. 805 vs 804 baseline passed, renamed ids follow the substitution. Env, Slack, Docker image and DB names are untouched.

For Amir: The acceptance JSON prints each check's failure text even when it passes (e.g. 'src/governor still exists' with ok:true); the real state was confirmed. Worth fixing the script's detail strings before H5 so the gate output isn't misleading.

## H3 result
*Runtime names with backward compatibility, 28 Nov 2026 16:52.*

Implementer `cursor-grok`; reviewers `claude-me-opus`: pass; 1 fix loop(s); branch `factory/H3`.

| check | ok | detail |
|---|---|---|
| src/hallmark/core/env.py | yes | missing |
| src/hallmark/core/legacy.py | yes | missing |
| env helper runs | yes |  |
| new name wins | yes | {"val": "new", "warn": 1, "msgs": ["GOVERNOR_ZZA is deprecated; set HALLMARK_ZZA (the old name still works); it is ignor |
| old name works with one warning | yes | {"val": ["s3cr3t-old", "s3cr3t-old"], "warn": 1, "msgs": ["GOVERNOR_ZZB is deprecated; set HALLMARK_ZZB (the old name st |
| warning never shows a value | yes | value in warning text |
| default when unset | yes | {"val": "d", "warn": 0, "msgs": []} |
| empty new value falls back to old | yes | {"val": "x", "warn": 1, "msgs": ["GOVERNOR_ZZD is deprecated; set HALLMARK_ZZD (the old name still works)"]} |
| empty value keeps its meaning | yes | {"val": "", "warn": 0, "msgs": []} |
| child_env sets both names | yes | {"HALLMARK_ZZF": "1", "GOVERNOR_ZZF": "1", "HALLMARK_ZZG": "2", "GOVERNOR_ZZG": "2", "HALLMARK_ZZH": "n", "GOVERNOR_ZZH" |
| GOVERNOR_ only in env.py | yes | ok |
| vars read through env.get | yes | ok |
| Slack answers /hallmark and /governor | yes | a command is missing |
| MCP server names | yes | ['hallmark-certified', 'hallmark-ask'] |
| new profiles.yml reads HALLMARK_ names | yes | workspace template |
| legacy.py keeps dev_governor | yes | missing |
| compose image hallmark:local | yes | image name |
| compose keeps the data volume | yes | the governor-data volume name must stay |
| Dockerfile runtime names | yes | CMD / ENV / USER |
| H3 tests present | yes | 7 found |
| history files untouched | yes | ok |
| evaluation/ byte-identical | yes | ok |
| prompt files found in base | yes | none |
| prompt files byte-identical | yes | 11 identical |
| knowledge YAML parses identical | yes | ok |
| baseline.json readable | yes | docs/rename/baseline.json missing or invalid |
| pytest tests vs baseline | yes | 812 passed (baseline 804), 33 skipped |
| pytest tests/build vs baseline | yes | 209 passed (baseline 208), 12 skipped |
| pytest tests/integrations vs baseline | yes | 65 passed (baseline 63), 0 skipped |

Review: H3 meets section 55. env.get follows the order and empty-value rules, warns once per old name with no value in the text, and child_env sets both names. Every src env read goes through env (only OPENROUTER_API_KEY is read directly). dbt, deploy, tenant and fixture dbt runs get child_env. legacy.py keeps all external defaults unchanged. /hallmark and /governor share one handler. Compose passes both names and keeps the volumes. The seven compat tests are real. Suites are at or above the baseline.

For Amir: The acceptance JSON prints failure-style detail text (e.g. 'missing', 'baseline.json missing or invalid') on checks that pass. That looks like a cosmetic bug in the locked script, not in the code. Because compose always sets GOVERNOR_X (empty), the container gives one deprecation warning per var at startup, as the spec's dual-name pattern implies.

## Additions for H4
H4: env names in docs and README should be HALLMARK_*, plus one sentence saying the old GOVERNOR_* names still work with a FutureWarning. docs/slack.md shows /hallmark and says /governor is still accepted. Many docstrings and user-facing strings in src still say 'governor-ask' or 'governor's' (api/app.py, ask/*, mcp_certified.py docstring, pgconn, paths, __init__ files, redteam). Strings that mean the target folder 'governor/...' or DB roles and schemas are kept names (legacy.py) and must stay. Airflow Variable names (governor_pg_host etc.) are external and kept. H5 allowlist entries need: env.py, legacy.py, slack/app.py '/governor', docker-compose GOVERNOR_ lines and volumes, testbed compose fallbacks, scripts/make_console_demo.py prefix tuple.
