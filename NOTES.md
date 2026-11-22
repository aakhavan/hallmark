# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
Batch 5 W4 is done and reviewed. scripts/record_console_demo.py copies a live run log into the demo folder under a new name, re-checks every event against rules matching the RunLog writer, builds build-run artifacts through the same from_target chain the API router uses, and refuses before writing anything if a field is unknown or a deny-list value appears in the original log or any output file. generate() now writes demo/index.json with source_kind for the four shipped demos and preserves recorded entries. GET /runs lists recorded demos, then generated demos, then live runs, newest first within each group; the runs page shows a recorded badge beside demo. Docs carry the five-step recording procedure. No recorded demo is committed yet. Acceptance 13/13; 801 Python tests and 49 console tests pass.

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

## W3 result
*Lineage with edges (staging layer, gap KPIs, selection), 21 Nov 2026 19:59.*

Implementer `cursor-grok`; reviewers `claude-tc-fable`: pass; 0 fix loop(s); branch `factory/W3`.

| check | ok | detail |
|---|---|---|
| capstone ground truth unchanged | yes | capstone ground truth unchanged |
| build-full.artifacts.json: staging layer | yes | ['kpi', 'raw', 'silver', 'staging'] |
| build-full.artifacts.json: gap KPIs as nodes | yes | 2 gap nodes |
| required console tests present | yes | 4 found |
| pytest tests/api | yes | 30 passed in 7.86s |
| required tests present | yes | 2 found |
| pytest tests/integrations | yes | 50 passed in 17.33s |
| required tests present | yes | 1 found |
| pytest tests | yes | 790 passed, 33 skipped in 171.38s (0:02:51) |
| pytest tests/build | yes | 207 passed, 12 skipped in 69.68s (0:01:09) |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > governor-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > governor-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m48 passed[39m[22m[90m (48)[39m | [2m   Start at [22m 19:55:29 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |

Review: W3 does what section 43 asks. Backend lineage has raw/staging/silver/kpi layers, status on every node, gold model names on built KPIs, gap KPIs as edge-less nodes, names only. Demo artifacts regenerated; test_demo_runs_deterministic compares regenerated bytes with the shipped files and passed. Hand-tracing the layout on the demo data reproduces the mockup row order, straight raw edges, in-gap trunks, correct Selected sentence and fade. Colours moved to tokens. Acceptance 16/16.

For Amir: The lineage view now reproduces mockup-lineage.png row for row on the demo data. Sandbox approval blocked me from re-running the generator myself, but the shipped test does the same byte comparison and passed in acceptance.

## Additions for W4
Lineage layout lives in views/lineageLayout.ts (pure, testable: lineageLayout(nodes, edges, kpiOrder)); LineageView only renders it. Node ids are KPI ids (gmv), not model names; node.model holds kpi_gmv. Selected card copy is built from names in SelectedCard. Gap note is positioned at bands[3].x+16 below the last KPI. Polish left for W5: canvas padding outside the board does not clear selection; PlacedEdge.trunk is non-empty for bent single edges despite the comment; dead .layer-* CSS and --gold tokens remain; Recharts fill="var(--done)" should be eyeballed in the W5 screenshots. W2 polish items (refused guard card repeats code, paused rows lack summary, ask runs have no target_name) still open.

## W4 result
*Recorded demo runs, 22 Nov 2026 02:43.*

Implementer `cursor-grok`; reviewers `claude-tc-fable`: pass; 2 fix loop(s); branch `factory/W4`.

| check | ok | detail |
|---|---|---|
| capstone ground truth unchanged | yes | capstone ground truth unchanged |
| record script | yes | missing |
| docs: record a real run | yes | section missing in docs/console.md |
| pytest tests/integrations | yes | 61 passed in 17.01s |
| required tests present | yes | 4 found |
| pytest tests | yes | 801 passed, 33 skipped in 174.13s (0:02:54) |
| pytest tests/build | yes | 207 passed, 12 skipped in 71.89s (0:01:11) |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > governor-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > governor-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m49 passed[39m[22m[90m (49)[39m | [2m   Start at [22m 21:20:10 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |

Review: Record script copies a run under a new name, re-checks every event against rules that match the RunLog writer, builds artifacts via the same from_target/resolve_target chain the router uses, and refuses before any write when a field is unknown or a deny value appears in the source log or any output file. Recorded demos lead the listing and get a second badge; docs give the five steps correctly. Validated on synthetic logs only; no live logs exist on disk.

For Amir: Pass. One cosmetic nit in plan/accept/accept_w4.py: the detail strings for 'record script' and 'docs' are failure messages, so the acceptance JSON shows 'missing' and 'section missing' even when the checks pass. Consider a one-word hardening in the record script: serialise artifacts with ensure_ascii=False so accented deny values are matched inside the artifacts file too.

## Additions for W5
GOVERNOR_DEMO_DIR now overrides the demo folder (relative paths resolve against the repo root); tests use it to avoid the real folder. demo/index.json maps run name to {graph, source_kind}; generate() rewrites the four generated entries and keeps recorded ones; _kinds() in runs.py also tolerates a bare string value. list_runs sorts newest-first then stable-sorts by group (recorded 0, generated 1, live 2). RunSummary.source_kind is optional and absent on live rows. No recorded demo exists in the repo yet; W5 screenshots will show only generated demos unless someone records a real Olist run first. Small follow-up outside W5 scope: in scripts/record_console_demo.py, _json_bytes serialises artifacts and index with ensure_ascii=True, so a non-ASCII deny value inside the artifacts JSON would be escaped and missed by _denied; use ensure_ascii=False (or check the decoded objects). Also note make_console_demo._assert_clean scans every file in the demo folder, including recorded logs, with banned values such as SELECT and @; regenerating demos with a recorded run present could trip on a real summary.
