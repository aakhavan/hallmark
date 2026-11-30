# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
H1-H4 done. The package is hallmark (H2); runtime names use HALLMARK_* with GOVERNOR_* fallback through hallmark.core.env, kept external names are in hallmark.core.legacy, and Slack answers /hallmark and /governor (H3). H4 renamed the console (Hallmark Console, hallmark-console package, HallmarkNode, React Flow type 'hallmark', __hallmark* globals; theme localStorage key kept), regenerated the five showcase shots, put the README top in the required form, renamed commands and env vars in the current docs with the compat sentence, changed only comments/prose in knowledge/, and changed only product-name docstrings in src/. Tests: pytest 812 passed (baseline 804), Vitest 67/67. Next: H5 allowlist, final hit search, manual-steps.md (human gate).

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

## H4 result
*Console, README and current docs, 30 Nov 2026 12:44.*

Implementer `cursor-grok`; reviewers `claude-me-opus`: pass; 0 fix loop(s); branch `factory/H4`.

| check | ok | detail |
|---|---|---|
| browser tab title | yes | Hallmark Console |
| package.json name | yes | 'hallmark-console' |
| package-lock.json name | yes | 'hallmark-console' |
| appName Hallmark | yes | copy.ts appName |
| no Governor* identifiers | yes | ok |
| node type and globals renamed | yes | ok |
| component file renamed | yes | src/graph/HallmarkNode.tsx |
| README heading | yes | # Hallmark |
| README one-liner | yes | one-line description missing at the top |
| README formerly line | yes | missing near the top |
| README.md: commands use hallmark | yes | ok |
| CONTEXT.md: commands use hallmark | yes | ok |
| AGENTS.md: commands use hallmark | yes | ok |
| docs/console.md: commands use hallmark | yes | ok |
| docs/slack.md: commands use hallmark | yes | ok |
| docs/mcp.md: commands use hallmark | yes | ok |
| docs/deploy.md: commands use hallmark | yes | ok |
| docs/tenants.md: commands use hallmark | yes | ok |
| docs/airflow.md: commands use hallmark | yes | ok |
| docs/demo-script.md: commands use hallmark | yes | ok |
| testbed/README.md: commands use hallmark | yes | ok |
| CONTEXT.md names the product | yes | CONTEXT.md |
| docs/slack.md shows /hallmark | yes | missing |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > hallmark-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > hallmark-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m67 passed[39m[22m[90m (67)[39m | [2m   Start at [22m 12:35:33 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |
| vitest vs baseline | yes | 67 passed (baseline 67) |
| API up in open mode | yes | port 62998 |
| build against the test API | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |
| vite preview up | yes | http://127.0.0.1:62999 |
| playwright chromium | yes |  |
| screenshots (all batch-5/6 checks) | yes | > hallmark-console@0.0.0 screenshots | > node scripts/screenshots.mjs --url http://127.0.0.1:62999 --out C:\Users\amir0\ |
| screenshot console-runs.png | yes | 56739 bytes |
| screenshot console-build-live.png | yes | 207491 bytes |
| screenshot console-build-lineage.png | yes | 257079 bytes |
| screenshot console-ask-guard.png | yes | 143498 bytes |
| screenshot console-ask-run.png | yes | 149236 bytes |
| history files untouched | yes | ok |
| evaluation/ byte-identical | yes | ok |
| prompt files found in base | yes | none |
| prompt files byte-identical | yes | 11 identical |
| knowledge YAML parses identical | yes | ok |
| baseline.json readable | yes | docs/rename/baseline.json missing or invalid |
| pytest tests vs baseline | yes | 812 passed (baseline 804), 33 skipped |
| pytest tests/build vs baseline | yes | 209 passed (baseline 208), 12 skipped |
| pytest tests/integrations vs baseline | yes | 65 passed (baseline 63), 0 skipped |

Review: H4 meets §56/§58. Console: title/header 'Hallmark Console', appName 'Hallmark', package hallmark-console (json+lock), GovernorNode/Card/Data/FlowNode → Hallmark* incl. file rename, React Flow type 'hallmark', .react-flow__node-hallmark selectors, __hallmark* globals, HALLMARK_ comment; localStorage key kept. Shots show Hallmark Console, otherwise unchanged. README top exact. Docs renamed; leftovers are kept names. src docstring-only (human relock); knowledge comments only; history untouched; tests ≥ baseline.

For Amir: The build-live shot shows the sticky 'NOW' card covering the top step row in the steps list. This is not from the rename (screenshot sizes changed by about 600 bytes), but confirm it matches batch 6. accept_h4.py prints failure-sounding details on passing checks (README one-liner, formerly line, /hallmark, baseline.json); consider fixing the wording.

## Additions for H5
H5: the remaining governor hits in the current docs are intended and need allowlist literals: README 'Formerly called governor.', the README repo link (github.com/aakhavan/governor), DB roles and passwords (governor_admin/governor_local, governor_build_local, etc.), dev_governor, 'governor/design.md' (target folder), the governor_profile_raw DAG and governor_* Airflow variables in docs/airflow.md and README, the governor-data volume (docs/deploy.md, docs/airflow.md), the governor_accept compose project (testbed/README.md), /governor and the #governor default channel in docs/slack.md and docs/tenants.md, the 'governor/build-<id8>' branch prefix, the 'old GOVERNOR_* names still work' sentences in every doc, and governor-console-theme in apps/console/index.html and src/theme.tsx. AGENTS.md batch-7 heading and line 73 also mention governor. Several accept_h4 detail strings are static failure text even when ok=true; don't read them as failures.
