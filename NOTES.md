# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
Batch 5 W3 is done and reviewed: lineage layers are raw, staging, silver and kpi; every node carries status and built KPIs carry their gold model name; gap KPIs are edge-less dashed nodes. The lineage view draws four banded columns with orthogonal edges, shared trunks for one-to-many, KPIs grouped by silver model with silver rows centred and staging/raw rows aligned, and a selection that highlights the full path, fades the rest to 40 % and shows a names-only Selected card. Demo artifacts were regenerated deterministically (test_demo_runs_deterministic compares bytes). Lineage, funnel and KPI colours use CSS tokens. 48 console tests, lint, typecheck and build pass; acceptance 16/16.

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

## W2 result
*Run page chrome, Now card, steps timeline and guard path, 21 Nov 2026 19:18.*

Implementer `cursor-grok`; reviewers `claude-tc-fable`: pass; 0 fix loop(s); branch `factory/W2`.

| check | ok | detail |
|---|---|---|
| refusal codes explained in copy.ts | yes | ok |
| guard path caption in copy.ts | yes | caption missing |
| required console tests present | yes | 6 found |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > governor-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > governor-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m44 passed[39m[22m[90m (44)[39m | [2m   Start at [22m 19:15:15 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |

Review: W2 does what section 42 asks: breadcrumb + H1, status chip with dot, Elapsed/LLM calls/Tokens/Cost chips that show a dash until an event reports the metric, Now card with attempt and a copy.ts sentence, newest-last steps timeline with auto-scroll, and a guard path (ask default tab) with Pass/Refused/Repair pills and per-code explanations plus the spec caption. Copy is in copy.ts, no hex in components, no data values. Six required tests exist and exercise the behaviour with pinned fixtures. 44 tests, lint, typecheck, build pass.

For Amir: Two cosmetic items will be visible at the W5 screenshot gate: refused guard cards print the code twice (mono chip plus the explanation line), and ask runs show 'Ask · —' because the ask backend never emits target_name. Both are small; the second needs a one-line backend change or a W4 demo-trace tweak.

## Additions for W3
Guard path lives in the ask right panel (GuardPathView via guardRows(events, view) in views/guardPath.ts); ResultPanel renders only for build. Header metrics gate on metricFlags(events) in run/timeline.ts: a chip shows a dash until some event carries that key. targetName(events) reads run_started.target_name; ask traces never set it so ask H1 is 'Ask · —' until the ask checkpoint (src/governor/ask/checkpoints.py line ~174) or W4 demo traces add target_name. Polish left for W5 screenshots: refused guard cards show the code in a mono span and again in the explanation line (mockup shows only the line); paused timeline rows have empty summary (mockup shows 'waiting for approval'; event.status is available); pair-edge captions still say 'repair N' not the refusal code. @dagrejs/dagre still unused.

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
