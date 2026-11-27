# NOTES: governor

Rules: under 150 lines. Current state, open questions, last two steps' result + additions. Older sections go to `NOTES-archive.md` (the factory rotates).

## Current state
H1 done: docs/rename/inventory.csv (1869 rows; 2849 hits: rename 1425, history 1144, manual 280), inventory.md with the counts line, per-folder table and a complete ## Manual section, baseline.json (tests 804, tests/build 208, tests/integrations 63, Vitest 67, no failures) and notes.md (no unrelated issues). No code changed. Next: H2 moves the package and imports.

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

## Additions for H2
Use docs/rename/inventory.csv as the checklist. Manual rows keep their literal values: DB roles/schemas/*_local passwords, target-folder governor/ paths and governor/build-<id8> branches, Slack action_ids and /governor registration (slack/app.py:535), default channel 'governor' (slack/config.py:32), volumes governor-data/governor_pgdata, Airflow vars and DAG id governor_profile_raw, SQLite governor_finished_threads, localStorage governor-console-theme, .git/governor_published.json. Partial rows: rename only the non-kept part. slack/config.py:4 states the kept default channel 'governor'; keep that word. /governor in Slack docstrings (config.py:6-14, app.py:1/103/141) is still accepted. 'partial: no DB object stays' rows are plain renames. Every passing baseline id must survive under governor->hallmark.
