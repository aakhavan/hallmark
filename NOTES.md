# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
H2 done and reviewed (pass). The package now lives in src/hallmark (single git mv, no governor shim). All imports, module path strings and -m commands in src/, tests/, scripts/, fixture/, apps/streamlit/, airflow/, Dockerfile and langgraph.json use hallmark. pyproject is name hallmark with the one-line description, packages src/hallmark and script hallmark = hallmark.__main__:main; uv.lock regenerated with no dependency drift. python -m hallmark --help lists 17 real entry points; an unknown module exits 2. Suites match the baseline (tests 805/804 +1 new CLI test, build 208, integrations 63). Env vars, Slack, Docker image/user, DB names, README and docs are unchanged for H3/H4.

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

## H1 result
*Inventory and test baseline (no code changes), 27 Nov 2026 20:09.*

Implementer `cursor-grok`; reviewers `claude-me-opus`: pass; 0 fix loop(s); branch `factory/H1`.

| check | ok | detail |
|---|---|---|
| no changes outside docs/rename/ | yes | ok |
| docs/rename/inventory.csv exists | yes | missing |
| docs/rename/inventory.md exists | yes | missing |
| docs/rename/baseline.json exists | yes | missing |
| docs/rename/notes.md exists | yes | missing |
| inventory.csv columns | yes | got ['class', 'line', 'note', 'path'] |
| inventory rows well formed | yes | 1869 rows |
| NOTES.md is one * row | yes | NOTES.md must be listed as NOTES.md,*,history,… |
| every fresh hit is listed | yes | 2849 hits |
| no rows for non-hits | yes | ok |
| classes follow section 53 | yes | ok |
| counts line matches the CSV | yes | line (1425, 1144, 280, 2849), CSV (1425, 1144, 280, 2849) |
| ## Manual section covers the external items | yes | missing mentions: [] |
| baseline.json readable | yes | missing or invalid |
| baseline has no failures | yes | {} |
| baseline has vitest titles | yes | empty |
| baseline tests matches a fresh run | yes | 804 ids |
| baseline tests/build matches a fresh run | yes | 208 ids |
| baseline tests/integrations matches a fresh run | yes | 63 ids |
| baseline vitest matches a fresh run | yes | 67 titles |

Review: H1 inventory follows section 53: history rows only on history paths (* rows), DB roles/schemas, target repos, Slack action_ids, volumes, Airflow vars/DAG id and persisted names are manual, mixed lines are rename+partial. ## Manual is complete and plain English. Demo JSONL fixtures hit only by path, so no persisted event fields. baseline.json has 0 failures and matches fresh runs. Only docs/rename/ and NOTES.md changed. Minor: a few Slack mixed lines lack a partial: note; 8 rows use 'partial: no DB object stays' only to satisfy the acceptance regex.

For Amir: The acceptance regex makes code-internal governor_* names (contextvar, cursor name, temp prefix, governor_dir) carry a 'partial:' note even though nothing on the line is kept. This is documented in docs/rename/notes.md. Consider loosening the regex in a later batch.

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

## Additions for H3
H3: identifiers still to rename: class GovernorSlack (slack/app.py:185, imported by 6 integration tests), FastMCP names 'governor-ask'/'governor-certified' (mcp_server.py:42, mcp_certified.py:29), FastAPI title 'governor-ask' (api/app.py:151), thread name 'governor-slack-work', Slack help text '/governor ...' in blocks.py (show /hallmark), publish.py GOVERNOR author tuple and 'governor: build' messages (check inventory: target-repo branch governor/build-<id8> is manual/persisted). The target folder name 'governor' in graph.py/gold.py/publish.py/artifacts.py/workspace.py and the dev_governor SCHEMA constants in silver.py/build_eval.py go to legacy.py. The Dockerfile still has USER governor and the governor:local image; the airflow DAG still uses image governor:local. tests/integrations/test_slack_ask.py keeps the governor_ask/governor_analyst role values with explicit hallmark_* ids; keep those ids.
