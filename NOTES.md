# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
Batch 5 W2 is done and reviewed: the run page header shows breadcrumb, 'Build · target' or 'Ask · —', a status chip with a tone dot, and Elapsed, LLM calls, Tokens and Cost chips that read '—' until an event reports the metric. The right panel has Steps | Node for build and Guard path | Steps | Node for ask with Guard path default; the Steps tab holds the Now card (running node, attempt, copy.ts sentence; 'Finished: status' plus total time when done) and a newest-last timeline with auto-scroll. Guard path cards carry Pass / Refused / Repair pills and plain-English lines per node and per refusal code, under the section 42 caption. Summary tiles follow the six-tile mockup. All copy in copy.ts, tokens only in styles.css, 44 tests, lint, typecheck and build pass. Known polish: refusal code shown twice on refused cards, paused rows lack a summary, ask runs have no target name, three views still use hex colours.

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

## W1 result
*Lane layout and the live canvas, 21 Nov 2026 18:52.*

Implementer `cursor-grok`; reviewers `claude-tc-fable`: pass; 1 fix loop(s); branch `factory/W1`.

| check | ok | detail |
|---|---|---|
| reference docs/design/batch5/mockup-main.png | yes | missing |
| reference docs/design/batch5/mockup-askrun.png | yes | missing |
| laneLayout.ts | yes | missing |
| design tokens in styles.css | yes | ok |
| tokens are CSS variables | yes | 264 custom properties |
| fonts loaded | yes | Inter / JetBrains Mono link missing in index.html |
| no hard-coded colours in graph components | yes | ok |
| required console tests present | yes | 7 found |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > governor-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > governor-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m38 passed[39m[22m[90m (38)[39m | [2m   Start at [22m 18:48:21 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |

Review: W1 does what section 41 asks. laneLayout is a pure, fixture-tested function: lanes by registry group, side branches beside their partner, orthogonal edges with back edges in a gutter outside the card column and hit-checked fallbacks. Follow live clamps zoom to the fitted value and only pans. Tokens are CSS variables in both themes, fonts load from index.html, no hex colours in graph components. All seven required tests exist and assert real geometry. Only cosmetic leftovers: ask pair caption wording, unused dagre dependency.

For Amir: Two judgement calls to confirm when you look at W5 screenshots: Record decisions sits in the Design lane (registry group) rather than Silver as in the mockup, and every taken loop stays highlighted (as in the main mockup) rather than only the last one (as the spec wording suggests). The acceptance script prints its failure message as 'detail' even on passing checks, so 'missing' with ok=true is cosmetic.

## Additions for V6
ResultPanel is wired on RunPage (build tabs: summary/lineage/funnel/kpi; ask: guard). Artifacts load only for build graph. V6 Playwright shots need console-build-lineage and console-ask-guard against a demo run with manifest/events; consider toggling theme during screenshot pass since chart theme is untested in Vitest. Fixtures live at tests/fixtures/console/build-full.artifacts.json and ask-repaired.events.json.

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
Guard path lives in the ask right panel (GuardPathView via guardRows(events, view) in views/guardPath.ts); ResultPanel renders only for build. Header metrics gate on metricFlags(events) in run/timeline.ts: a chip shows a dash until some event carries that key. targetName(events) reads run_started.target_name; ask traces never set it so ask H1 is 'Ask · —' until the ask checkpoint (src/governor/ask/checkpoints.py line ~174) or W4 demo traces add target_name. Polish left for W5 screenshots: refused guard cards show the code in a mono span and again in the explanation line (mockup shows only the line); paused timeline rows have empty summary (mockup shows 'waiting for approval'; event.status is available); pair-edge captions still say 'repair N' not the refusal code. Lineage/Funnel/KPI views still hold hex colours for W3 to move to tokens. @dagrejs/dagre still unused.
