# Batch 6: console polish, round 2 (sections 47–50)

*Written by Claude on 25 Nov 2026 for the factory (steps X1–X3). Batch 5 (sections 40–46) brought the console close to the approved mockups. Amir's W5 gate review (22 Nov) left six polish items; this batch closes them. Step ids are X1–X3 because the factory's state already holds W1–W5 as done.*

**The reference is still the mockups** in `docs/design/batch5/` (PNG + static HTML). Section 46 still holds: lanes follow the mockup, the canvas grows with the graph, fit view never goes below zoom 0.85, readable means rendered size.

**The six items, and where each is fixed:**

| # | Item (W5 gate review) | Step |
|---|---|---|
| 1 | The ask page title shows "Ask · —" | X2 |
| 2 | Card status lines are cut off | X1 |
| 3 | Every card has the same icon | X1 |
| 4 | Dashed skipped edges bunch up under the ask lanes | X2 |
| 5 | Empty space above and below the graph | X2 |
| 6 | The demo shows Tokens 0 and Cost $0 | X2 (honest dash); a real recorded Olist run is Amir's step after the merge |

## 47. Rules for the whole batch

1. **All batch-4 and batch-5 rules hold** (sections 33, 40, 46): no data values, package boundaries, code owns the edges, tests offline, original icons only, design tokens as CSS variables, no hard-coded colours in components.
2. **Rendered pixels are the truth.** Every new layout rule has a check in `apps/console/scripts/screenshots.mjs` that measures the real DOM (bounding boxes, computed styles × viewport zoom, scroll sizes), not CSS source values.
3. **Unit-tested pure functions** for anything with a rule in it (layout constants, edge roles, the heading text).
4. **Width budget.** At 1440 px page width the whole build graph and the whole ask graph stay in view at zoom ≥ 0.85 (section 46). Do not widen cards or lanes; grow height instead.
5. Tests whose expectations this batch changes on purpose (for example card height, the canvas floor) are updated, and NOTES.md names them.

## 48. Cards: two-line status and distinct icons (X1, items 2 and 3)

**Status line (item 2).**

- The card keeps its width (184 px) and grows in height: `CARD_H` 64 → **80**. Vertical gap stays 36, lane gap 56, side gap 40.
- The label stays one line (Inter 600, 13.5–14 px, ellipsis).
- The status line (JetBrains Mono, 11.5 px, line height 15 px) **wraps to at most two lines**; only text beyond the second line is cut (`-webkit-line-clamp: 2`), and the full text stays in the tooltip.
- The ` · <duration>` suffix belongs to the status text and wraps with it.
- Every summary in the generated demos fits in two lines at 184 px. If one does not, shorten that summary at its source (the node's summary builder) rather than shrinking the font.

**Icons (item 3).**

- Replace the shared robot body. Each card shows **one glyph chosen by node role**, drawn as an original 16 × 16 line icon (stroke 1.5, `currentColor`, round caps) inside the existing icon slot. The icon colour follows the card state colour.
- The mapping lives in one table in `src/graph/icons.tsx`: `nodeIcon(graph, nodeId, kind)`, node id first, kind as the fallback. Glyphs:

  | Glyph | Build nodes | Ask nodes |
  |---|---|---|
  | magnifier | profile | retrieve_context |
  | shield | compare, validate | guard, validate, dry_run |
  | spark (model call) | propose, write_silver, repair_silver | plan, draft_sql, repair, answer |
  | document | write_report, record_decisions, write_gold | record_trace |
  | person | design_gate | clarify |
  | cylinder (database) | dbt_build_silver, dbt_build_gold | execute |
  | check circle | silver_done | — |
  | three lines (summary) | summarise | — |

- A node id the table does not know falls back to its kind's glyph; an unknown kind falls back to the document glyph. No glyph copies a third-party icon set.

**Tests** (Vitest; titles must contain):

- `status line wraps to two lines`
- `card height is 80`
- `node icons differ by role`: at least 7 distinct glyphs across the build topology and at least 5 across the ask topology (compare rendered SVG markup).
- `unknown node falls back to its kind icon`

## 49. Canvas, edges, heading and honest demo metrics (X2, items 1, 4, 5, 6)

**Tight canvas (item 5).**

1. The graph panel's height comes from the graph alone: laid-out graph height × the fitted zoom + 24 px top + 24 px bottom + the toolbar. The floor drops from 560 to **420** px.
2. The graph panel does **not** stretch to the side panel (`align-self: start` or equivalent). The side panel (Steps / Node / Guard path) gets the same height as the graph panel and scrolls inside.
3. The fitted viewport is aligned to the **top** of the canvas (24 px padding), centred horizontally; it is not centred vertically.
4. The zoom buttons stay bottom-left and never overlap a card.
5. `canvasPanelHeight` in `followViewport.ts` takes the zoom as an argument and stays a pure, tested function.

**Quiet branch edges (item 4).**

1. Every edge gets a **role** from one pure function in `src/graph/edges.ts`, `edgeRole(topology, edge)`:
   - `main`: between consecutive nodes of the main path (registry order, skipping the side and rarely-taken nodes that `laneLayout` already places aside: build `repair_silver`; ask `repair`, `clarify`), and the lane-to-lane hand-offs on that path;
   - `loop`: between a node and its side branch;
   - `branch`: everything else (exits, refusals, skips, edges into `clarify`).
   `laneLayout` and `edgeRole` share the same side-node rule (one source of truth).
2. **On run pages**, `main` and `loop` edges are always drawn (state-styled as today). A `branch` edge is drawn only when the run traversed it or it is the active edge.
3. A toolbar toggle **"All paths"** (off by default, real `<button aria-pressed>`) draws every edge. The Graph pages (topology without a run) always draw every edge.
4. When drawn, no edge routes more than 24 px below the lowest card of the graph.
5. Each rendered edge carries `data-edge-role` (`main|loop|branch`), `data-edge-visual` (the existing `EdgeVisual`) and `data-edge-target` (public node id), so the screenshot script can check it.

**Heading (item 1).**

- The run heading is built by one pure function, `runHeading(graph, targetName, startedTs)`:
  - `"<Graph> · <target>"` when `run_started` carries `target_name` (build today);
  - otherwise `"<Graph> · <d Mon, HH:MM>"` from the first event's timestamp, in the viewer's local time (ask today: "Ask · 22 Nov, 14:05");
  - never a lone dash. A dash appears only when there is no event at all.

**Honest demo metrics (item 6).**

- The generated demos run the real graphs with a fake model, so their tokens and cost are not real. `scripts/make_console_demo.py` drops `tokens_in`, `tokens_out` and `cost_usd` from every event's `metrics` in the **generated** logs (keep `llm_calls`). Regenerate the demo folder; the output stays byte-identical across two runs.
- With no token or cost metric in the events, the header shows "—" for Tokens and Cost (existing `metricFlags`), and the Summary "Cost" tile shows "—" with the caption "not measured in generated demos" (copy in `copy.ts`).
- Recorded demos (`source_kind: recorded`) keep their real numbers; `record_console_demo.py` is unchanged.
- A real recorded Olist build and ask run is **Amir's step after the merge** (`docs/console.md`, "Record a real run as a demo"); it needs the live warehouse and OpenRouter, so it is outside the factory.

**Tests.**

- Vitest (titles must contain): `canvas height follows the graph and the zoom`, `side panel never makes the canvas taller`, `edge roles split main loop and branch`, `untaken branch edges are hidden on run pages`, `all paths shows every edge`, `run heading never shows a lone dash`, `generated demo shows a dash for tokens and cost`.
- pytest (`tests/integrations/`): `test_generated_demos_carry_no_token_or_cost_metrics`, `test_demo_generation_is_deterministic`.

## 50. Screenshots, checks and the gate (X3, human gate)

Extend `apps/console/scripts/screenshots.mjs`. Same five full-page PNGs at 1440 px width into `docs/showcase/`. **New checks** (each fails the script):

| Check | Shots |
|---|---|
| No status line is clipped beyond two lines: for each card status element, `scrollHeight ≤ clientHeight + 1` | live build, ask run |
| Top gap: canvas stage top → top of the first lane band ≤ 40 px rendered | live build, ask run |
| Bottom gap: bottom of the lowest lane band → canvas stage bottom ≤ 56 px rendered | live build, ask run |
| The side panel's bottom is not below the graph panel's bottom (+1 px) | live build, ask run |
| No rendered edge with `data-edge-role="branch"` and `data-edge-visual="dim"` | live build, ask run |
| No rendered edge's box extends more than 24 px below the lowest node box | live build, ask run |
| The zoom controls' box intersects no node box | live build, ask run |
| At least 7 distinct icon markups on the live build, at least 5 on the ask run | live build, ask run |
| The `<h1>` does not end with "—" | every run page shot |
| Header Tokens and Cost read "—" when the shown run is a generated demo | live build, ask run |

**Deterministic capture** (open items from the W5 review):

- The run page root exposes `data-run-state` (`running|paused|finished|failed`) from the folded view.
- The lineage, guard-path and ask-run shots wait for `data-run-state="finished"` before capture (not the header chip).
- The lineage shot selects one KPI (the first KPI node whose status is not `gap`) before capture, as in `mockup-lineage.png`.
- The live shot keeps the batch-5 hold on Build silver attempt 2.
- Prefer a recorded demo when one exists (unchanged).

**Docs.**

- `docs/console.md`: one short paragraph on the "All paths" toggle and one sentence that generated demos show "—" for tokens and cost because the model is fake.
- README "Run console" keeps its shots (regenerated).

**Human gate:** Amir compares the five shots with `docs/design/batch5/` and the six items in the table at the top.

**Tests** (Vitest; titles must contain): `run page exposes the run state`, `lineage shot selection helper picks a built KPI`.
