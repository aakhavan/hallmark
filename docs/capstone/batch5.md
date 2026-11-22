# Batch 5: console polish to the approved mockups (sections 40–45)

*Written by Claude on 21 Nov 2026 for the factory (steps W1–W5). Batch 4 (sections 33–39) built the run console; this batch makes it look and read like the mockups Amir approved on 21 Nov 2026.*

**The reference is the mockups, not taste.** `docs/design/batch5/` holds three PNGs and their static HTML. Open them with your file tools before you write any UI code:

- `mockup-main.png` / `.html`: the live build run;
- `mockup-lineage.png` / `.html`: lineage;
- `mockup-askrun.png` / `.html`: the ask run.

Colours, sizes, spacing and wording come from the HTML (inline styles). Where this contract and a mockup disagree, the contract wins. Where the mockup shows something the contract does not mention, follow the mockup.

## 40. Rules for the whole batch

1. **All batch-4 rules still hold** (section 33): no data values, package boundaries, code owns the edges, tests offline, original icons only.
2. **The mockups are the target.** Times, tokens and costs in the mockups are placeholders. The UI shows the real values from the run view.
3. **Design tokens** (put them in `apps/console/src/styles.css` as CSS variables and use them everywhere; no hard-coded colours in components):

   | Token | Value |
   |---|---|
   | background | `#0b0d12` |
   | canvas | `#0d1016` with an 18 px dot grid `#222838` |
   | panel | `#11141b` |
   | card | `#161a23` |
   | border | `#262c3a` |
   | text | `#e7e9f0` |
   | muted | `#a3aabb` |
   | faint | `#8a92a6` |
   | done | `#3fb37f` |
   | running | `#6e8bff` (glow `0 0 0 4px rgba(110,139,255,.18), 0 0 24px rgba(110,139,255,.35)`) |
   | waiting | `#e3a43a` |
   | failed | `#ef5b5b` |
   | pending border | `#3a4254` |
   | edge | `#596178` |
   | highlighted edge | `#8ea4ff` |
   | dim edge | `#2f3545` |

   - **Fonts:** Inter for UI text, JetBrains Mono for status lines, ids and numbers, loaded from Google Fonts in `index.html`.
   - **Radii:** 12 px for cards, 16 px for panels.
   - **Light theme:** keep it working with sensible equivalents.
4. **Accessibility:**
   - text contrast 4.5:1;
   - real `<button>`s;
   - icon-only buttons carry an `aria-label`;
   - "Steps as list" stays.

## 41. Lane layout and the live canvas (W1)

**Lanes replace the free dagre layout for both graphs.** Each registry `group` is one lane, in registry order:

- build: Design | Silver | Gold;
- ask: Understand | SQL | Answer.

**Inside a lane:**

- the main path runs top to bottom, in registry `order`;
- a node that is a **side branch** (build `repair_silver`; ask `repair`) sits to the right of the node it loops with, in the same lane;
- a node reached only by a skipped-in-most-runs branch (ask `clarify`) sits under its source.
- Put this in `src/graph/laneLayout.ts`: a pure function from topology to positions, unit-tested.
- Keep the optional top-down/left-right toggle only if it stays readable; otherwise remove it and the copy for it.

**Sizes:**

- node card 184 × 64;
- vertical gap between cards 36 px;
- 56 px between lanes;
- 40 px between a card and its side branch.

Lanes are drawn as background bands with an uppercase label (see the mockups).

**Node card** (`GovernorNode`):

- the kind icon left, label (Inter 600, 13.5–14 px), and an `×N` pill after the label when attempts > 1;
- under it, one mono status line (11.5–12 px): the summary, or "Working… 18 s" (live elapsed), "Waiting for approval", "Not started" or "Skipped", plus " · <duration>" when done;
- text never overflows the card: the status line ellipsizes, and the full text is in the tooltip;
- **state styles:** done = green border; running = blue border + glow; paused = amber; failed = red; pending = dim border; skipped = dashed dim.

**Edges:**

- orthogonal (`smoothstep` with small radius, or custom step edges).
- A back edge (target earlier in its lane, e.g. validate→propose) is routed around the **outside** of the lane, never through cards.
- A lane-to-lane edge leaves the last card's right side, runs in the gap between lanes and enters the next lane's first card from the left (as in the mockups).
- Pair edges (dbt_build_silver↔repair_silver, validate↔repair) are two parallel arrows on the thirds of the facing edges.
- **States:**
  - traversed = edge colour, solid;
  - the edge into the running node and the last loop taken = highlighted colour, the active one `animated`;
  - not yet traversed = dim, dashed.
- Edge labels only where they fit without covering a card; otherwise the meaning goes in the node status or a small label under the loop (as in the mockups: "test failed → repair 1").

**Fit and follow:**

- On load and on every layout change, `fitView` with padding 0.12 shows the **whole graph**.
- "Follow live" (default on for live runs and replays) never zooms in. It keeps the whole graph in view and only pans when the active node would leave the viewport.
- The zoom buttons (+, −, fit) stay bottom-left.
- The canvas toolbar: Fit graph, Follow live, Steps as list, and the legend (Done, Running, Waiting for you, Not started, Skipped) on the right.

**Tests** (Vitest, titles must contain these strings):

- `lane layout groups nodes by registry group`
- `lane layout places side branches beside their loop partner`
- `lane layout has no overlapping cards`
- `back edges route outside the lane`
- `edge states follow the run`
- `follow live never zooms in`
- `node card truncates long status`

## 42. Run page chrome and the guard path (W2)

Follow `mockup-main.png` and `mockup-askrun.png`.

**Header:**

- breadcrumb "Runs / build" (or ask) over an H1 "Build · <tenant or target name>";
- chips: status (with a coloured dot), Elapsed, LLM calls, Tokens, Cost;
- on the right, the playback group: "● Live" or "Replay" with 1× / 4× / 16× and restart.
- Unknown values show "—", never "$0.00" or "0" when the metric is missing.

**Right panel:**

- **Tabs:** Steps | Node for build. Ask gets Guard path | Steps | Node, with Guard path the default.
- **Now card** (blue-tinted, label "NOW"):
  - the running or paused node with its attempt, and one plain sentence from `copy.ts` per node id ("Re-running the silver models after the repair of <model>." uses the summary, never data values);
  - when the run is finished: "Finished: <status>" and the total time.
- **Steps timeline:** one row per finished, failed or paused node event, newest last, auto-scrolling while live. Each row: time (mono), a state dot, the node label with ×N, and the summary in mono.

**Guard path** (ask runs, right panel):

- one card per check in order: guard, validate (each attempt), repair (between attempts), dry run, execute, answer;
- each card has a Pass / Refused / Repair pill and a one-line plain-English explanation from `copy.ts` keyed by node and by refusal code (at least: COLUMN_UNKNOWN, TABLE_NOT_ALLOWED, PII_COLUMN, UNSAFE_CAST, plus a generic fallback);
- a caption on top: "Every query passes these checks before it touches the warehouse. A refusal sends the SQL back for one repair; nothing unchecked runs."

**Results section** under the canvas (build): tabs Summary | Lineage | Build funnel | KPI evidence. The Summary tiles follow the mockup:

- Tables profiled (+ PII columns);
- Models (x of y);
- KPIs (x of y, gaps);
- Repairs (design · SQL);
- Tests;
- Cost (+ model calls).

**Tests:**

- `header chips show dash for unknown metrics`
- `now card shows the running node`
- `now card shows the finished status`
- `steps timeline is newest last`
- `guard path explains each refusal code`
- `ask run defaults to the guard path tab`

## 43. Lineage with edges (W3)

**Back end** (`src/governor/integrations/console/artifacts.py` and the demo artifacts):

- The lineage layers become `raw`, `staging`, `silver`, `kpi`. A dbt model in the staging folder (or named `stg_*`) is `staging`.
- Gap KPIs are lineage nodes too (`layer: kpi`, `status: gap`, no edges).
- Every lineage node carries `status` (`built` or `gap`) and, for KPIs, the gold model name.
- Edges stay names only.
- Regenerate the shipped demo artifacts with `scripts/make_console_demo.py`. It must stay deterministic.

**Front end** (`LineageView`):

- four columns (Raw · Postgres, Staging, Silver, Gold KPIs) as banded lanes, cards with mono labels at 12.5 px or more;
- **every edge drawn**, orthogonal: one-to-many uses a shared trunk in the gap between columns, then a short arrow into each child, as in `mockup-lineage.png`;
- order rows to reduce crossings: KPIs grouped by their silver model, silver models centred on their KPI group, staging and raw rows aligned with their targets.
- **Selection:**
  - clicking a KPI (or any node) highlights its full upstream and downstream path in the highlighted colour, fades the rest to about 40 % opacity, and shows a "Selected" card above the graph with a plain sentence built from names only;
  - clicking empty space clears the selection.
- Gap KPIs are dashed, with the note "Dashed = gap: no source column yet".

**Tests:**

- pytest: `test_artifacts_lineage_has_staging_layer`, `test_artifacts_lineage_includes_gap_kpis`, `test_demo_artifacts_have_staging_and_gaps`
- Vitest: `lineage draws every edge`, `lineage orders rows to group KPIs by model`, `selecting a KPI highlights its upstream`, `gap KPIs are dashed`

## 44. Recorded demo runs (W4)

The shipped demos look artificial (40 ms steps, $0.00, 0 tokens).

**`scripts/record_console_demo.py <run_id> --graph build|ask --name <demo name>`:**

- copies a real run log from `GOVERNOR_STATE_DIR/runs/<graph>/` into the demo folder as `<name>.jsonl`, with the run id replaced by the name;
- for build runs, also writes `<name>.artifacts.json` by calling the same artifacts code the API uses;
- **before writing, it re-checks privacy:**
  - every event passes the `RunLog` field rules;
  - no field contains a value from a deny-list file given with `--deny <file>` (one value per line; used to prove no data values leak);
  - otherwise it refuses and writes nothing.
- Recorded demos are tagged `"source_kind": "recorded"` in a small `index.json` in the demo folder.

**Listing:**

- `GET /runs` lists recorded demos first, then generated demos, each still marked `demo`;
- the runs page shows a "recorded" badge next to "demo".

**Docs:** `docs/console.md` gets "Record a real run as a demo" in five steps:

1. Run a build or ask on Olist (Slack or CLI).
2. Find the run id on the runs page.
3. Run the script.
4. Check the replay.
5. Commit the files.

**Tests** (`tests/integrations/`):

- `test_record_copies_run_and_artifacts`
- `test_record_refuses_denied_values`
- `test_record_refuses_unknown_fields`
- `test_recorded_demos_listed_first`

## 45. Screenshots and the gate (W5, human gate)

Extend `apps/console/scripts/screenshots.mjs`: the same four PNGs plus `console-ask-run.png`, all 1440 × 900, into `docs/showcase/`.

**It fails when:**

- the page logs a console error;
- the page overflows horizontally;
- in `console-build-live.png`, fewer than 14 nodes are rendered, or any node's box is not fully inside the canvas viewport;
- any two node boxes overlap;
- a node label's computed font size is under 12 px;
- in `console-build-lineage.png`, fewer than 19 edges are rendered.

**Capture:**

- `console-build-live.png` captures the full-build demo mid-replay: one node running, one ×2 visible, the Now card filled;
- prefer a recorded demo when one exists.

**Docs:**

- `docs/console.md` and the README "Run console" section use the new screenshots;
- one sentence in the README says the console follows the approved mockups in `docs/design/batch5/`.

**Human gate:** Amir compares the screenshots with the mockups.

## 46. Correction after the W5 review (22 Nov 2026)

Fable stopped W5 because sections 41 and 45 contradicted each other. "Fit the whole graph" at 1440 × 900, with seven cards in the Design lane, renders card labels at about 8 px. The 12 px check passed anyway, because it read the CSS font size and ignored the canvas zoom. This section wins over sections 41 and 45 where they differ.

1. **Lanes follow the mockup.** `record_decisions` belongs to the **silver** group (registry), as in `mockup-main.png`. The Design lane then holds six cards.
2. **The canvas grows with the graph instead of shrinking it:**
   - The graph panel's height is the laid-out graph height at zoom 1.0 plus padding, with a floor of 560 px. The page scrolls; the right panel scrolls on its own.
   - `fitView` uses `minZoom: 0.85`. "Fit graph" and "Follow live" never go below 0.85.
   - At 1440 px width the whole build graph and the whole ask graph are in view at zoom ≥ 0.85.
3. **Readable means rendered size.** The screenshot check computes each node label's rendered font size as CSS font size × the React Flow viewport zoom. It fails under 12 px for labels and under 10.5 px for status lines.
4. **Screenshots are full-page captures at 1440 px width.**
   - `console-build-live.png` and `console-ask-run.png` show the whole canvas.
   - The other checks (no overflow, no overlap, every node inside the canvas box, at least 14 nodes, at least 19 lineage edges) stay as they are.

**Tests** (Vitest; titles must contain):

- `record decisions sits in the silver lane`
- `canvas height follows the graph`
- `fit view never goes below 0.85`
