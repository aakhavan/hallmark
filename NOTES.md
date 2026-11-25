# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
X3 done: screenshots.mjs measures every section-50 rule on the rendered page (status clip, lane top/bottom gaps, panel heights, no dim branch edges unless All paths, edge depth, zoom controls, icon variety, heading, generated-demo dashes) and fails the run on any violation. The run page exposes data-run-state; lineage/guard/ask shots wait for finished and drawn edges; the lineage shot selects the first built KPI. RunCanvas keeps measured sizes on controlled cards so edges stay drawn after run_finished. Five shots regenerated in docs/showcase; docs/console.md covers All paths and the generated-demo dashes. Awaiting Amir's human gate.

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

## X2 result
*Tight canvas, quiet branch edges, heading, honest demo metrics, 25 Nov 2026 15:23.*

Implementer `cursor-grok`; reviewers `claude-me-opus`: pass; 0 fix loop(s); branch `factory/X2`.

| check | ok | detail |
|---|---|---|
| capstone ground truth unchanged | yes | capstone ground truth unchanged |
| canvas floor is 420 | yes | CANVAS_FLOOR = 420 |
| edgeRole in edges.ts | yes | ok |
| console source has runHeading | yes | ok |
| console source has data-edge-role | yes | ok |
| console source has data-edge-visual | yes | ok |
| console source has data-edge-target | yes | ok |
| console source has aria-pressed | yes | ok |
| copy: All paths | yes | ok |
| copy: not measured in generated demos | yes | ok |
| required console tests present | yes | 7 found |
| generated demos present | yes | 4 generated |
| generated demos carry no token or cost metrics | yes | ok |
| committed generated demos match a fresh generation | yes | 6 files |
| pytest tests/integrations | yes | 63 passed in 26.80s |
| required tests present | yes | 2 found |
| pytest tests | yes | 804 passed, 33 skipped in 243.73s (0:04:03) |
| pytest tests/build | yes | 208 passed, 12 skipped in 96.57s (0:01:36) |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > governor-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > governor-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m65 passed[39m[22m[90m (65)[39m | [2m   Start at [22m 15:22:01 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |

Review: X2 matches section 49. Panel height = ceil(graph x fitted zoom) + 24 + 24 + toolbar, floor 420; top-aligned, horizontally centred fit; panel align-self:start and the side panel is pinned to the same height with internal scroll. edgeRole shares sidePartners with laneLayout; drawEdge hides untaken branches on run pages; the All paths aria-pressed toggle and Graph pages draw everything; data-edge-* attributes are rendered. runHeading falls back to a local timestamp. The generator drops tokens/cost and keeps llm_calls; only generated logs changed and regeneration is deterministic.

For Amir: Small items, none blocking: test_demo_generation_is_deterministic nearly duplicates the existing test_demo_runs_deterministic. runHeading shows a dash if the first event's ts cannot be parsed (an edge case beyond the spec). The zoom-button overlap rule (item 5.4) can only be confirmed by the X3 real-DOM check.

## Additions for X3
X3: check in screenshots.mjs that (a) .canvas-frame and aside.panel have equal inline heights and the frame height is at least 420 and follows the graph; (b) on run pages no [data-edge-role=branch] edge has data-edge-visual=dim unless All paths is pressed; (c) every edge path stays at most 24 px below the lowest card (EDGE_BELOW_CARD); (d) the zoom controls (horizontal, 22px buttons, bottom:1px in the 24px CANVAS_PAD) do not overlap any card at zoom 0.85 and width 1440; (e) the ask heading reads 'Ask · d Mon, HH:MM'. jsdom measures frame width 0, so the zoom falls back to 1 there; only the real-DOM screenshot pass exercises the 0.85 path.

## X3 result
*Screenshots with the batch-6 checks, docs (gate), 25 Nov 2026 18:20.*

Implementer `cursor-grok`; reviewers `claude-me-opus`: pass; 2 fix loop(s); branch `factory/X3`.

| check | ok | detail |
|---|---|---|
| docs/console.md: All paths | yes | ok |
| docs/console.md: generated demo dash | yes | ok |
| README run console section | yes | ok |
| screenshot script has the batch-6 checks | yes | ok |
| required console tests present | yes | 5 found |
| node 20+ on PATH | yes | v24.22.0 |
| npm ci | yes | npm warn install-scripts   esbuild@0.21.5 (postinstall: node install.js) | npm warn install-scripts | npm warn install-s |
| npm run lint | yes | > governor-console@0.0.0 lint | > eslint . |
| npm run typecheck | yes | > governor-console@0.0.0 typecheck | > tsc --noEmit |
| npm test | yes | [2m      Tests [22m [1m[32m67 passed[39m[22m[90m (67)[39m | [2m   Start at [22m 16:37:39 | [2m   Duration [2 |
| npm run build | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |
| API up in open mode | yes | port 63235 |
| build against the test API | yes | - Using dynamic import() to code-split the application | - Use build.rollupOptions.output.manualChunks to improve chunki |
| vite preview up | yes | http://127.0.0.1:63236 |
| playwright chromium | yes |  |
| screenshots | yes | > governor-console@0.0.0 screenshots | > node scripts/screenshots.mjs --url http://127.0.0.1:63236 --out C:\Users\amir0\ |
| screenshot console-runs.png | yes | 56083 bytes |
| screenshot console-build-live.png | yes | 206809 bytes |
| screenshot console-build-lineage.png | yes | 256533 bytes |
| screenshot console-ask-guard.png | yes | 142833 bytes |
| screenshot console-ask-run.png | yes | 148657 bytes |
| pytest tests | yes | 804 passed, 33 skipped in 239.17s (0:03:59) |
| pytest tests/build | yes | 208 passed, 12 skipped in 97.19s (0:01:37) |

Review: All ten section-50 checks are in screenshots.mjs and measure the rendered page; each would fail on the batch-5 shots (icon markup does not change with card state, so the icon count is honest). Lineage, guard and ask shots wait for data-run-state=finished and for drawn edges; the lineage shot selects the first built KPI (aov), with a Vitest test. RunCanvas now keeps the card sizes when it redraws cards, which fixes arrows disappearing when a run finished. Docs short and accurate. Five PNGs regenerated; I opened the four run-page shots and they match the mockup layout.

For Amir: For the gate: (1) live shot, the Now card covers the first row of the steps list (Profile half hidden); (2) guard and ask-run shots are nearly the same (same fallback ask run, Guard path tab), so the guard shot doesn't show a block; (3) Tokens/Cost show a dash everywhere until a real recorded run exists.
