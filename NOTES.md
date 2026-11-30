# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
Rename governor→Hallmark is done (H1-H5). Package hallmark, env HALLMARK_* with GOVERNOR_* fallback via hallmark.core.env, kept external names in hallmark.core.legacy, Slack /hallmark plus /governor, compose volume pinned to governor_governor-data. docs/rename/allowlist.txt (79 entries) leaves zero hits outside it; docs/rename/manual-steps.md lists the 5 human steps. Tests: pytest 812 passed, 33 skipped; Vitest 67 passed. Waiting on the human gate (manual steps, allowlist skim, five showcase shots).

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

## H5 result
*Final check, allowlist and manual steps (gate), 30 Nov 2026 15:34.*

Implementer `cursor-grok`; reviewers `claude-me-opus`: pass; 2 fix loop(s); branch `factory/H5`.

| check | ok | detail |
|---|---|---|
| allowlist.txt exists | yes | missing |
| whole-file entries only for history and docs/rename | yes | ok |
| zero hits outside the allowlist | yes | 2465 hits allowed |
| no stale allowlist entries | yes | 79 entries |
| no string-built old names | yes | ok |
| manual-steps.md exists | yes | missing |
| numbered steps | yes | items ['1', '2', '3', '4', '5'] |
| manual steps cover the five items | yes | ok |
| manual steps in the agreed order | yes | [280, 469, 926, 2433] |
| docs/rename/notes.md exists | yes | missing |
| python -m hallmark --help | yes | rc 0 |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > hallmark-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > hallmark-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m67 passed[39m[22m[90m (67)[39m | [2m   Start at [22m 14:51:01 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |
| vitest vs baseline | yes | 67 passed (baseline 67) |
| history files untouched | yes | ok |
| evaluation/ byte-identical | yes | ok |
| prompt files found in base | yes | none |
| prompt files byte-identical | yes | 11 identical |
| knowledge YAML parses identical | yes | ok |
| baseline.json readable | yes | docs/rename/baseline.json missing or invalid |
| pytest tests vs baseline | yes | 812 passed (baseline 804), 33 skipped |
| pytest tests/build vs baseline | yes | 209 passed (baseline 208), 12 skipped |
| pytest tests/integrations vs baseline | yes | 65 passed (baseline 63), 0 skipped |

Review: H5 meets §57/§58. Allowlist: history and docs/rename are the only whole-file entries; every other entry matches specific text, and all remaining hits are kept DB, persisted, compat, Airflow or volume names. No §51.8 misses found in src, tests, apps/console, scripts, Docker, airflow or fixture. Tests: pytest 812 vs 804, build 209 vs 208, integrations 65 vs 63, Vitest 67 vs 67. Frozen files and prompts unchanged. manual-steps.md is plain English, in the agreed order, complete and correct.

For Amir: Read docs/rename/manual-steps.md before renaming the folder (do it only when the factory is idle) and before triggering the Airflow DAG (build hallmark:local first). The allowlist entry for legacy.py covers every line in that file that mentions the old name; it is correct today but broader than it needs to be.

## Additions for the next plan
Batch 7 is done after the human gate. Possible follow-ups (not rename scope): narrow the allowlist entry 'src/hallmark/core/legacy.py :: governor' to quoted-default patterns; docs/slack.md names HALLMARK_BUILD_DSN, which no code reads; the Dockerfile sample uses -v governor-data, which differs from the compose-pinned governor_governor-data; acceptance check details print 'missing' even when ok.
