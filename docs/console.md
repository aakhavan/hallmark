# Hallmark Console

The run console shows a build or a question moving through its graph. Each node lights up while it runs and keeps a one-line result, a duration and a retry count. Under the canvas, a build shows its summary, lineage, funnel and KPI evidence. An ask shows the guard path.

It reads the run log. It does not call a model.

The console follows the approved mockups in [docs/design/batch5/](design/batch5/).

## Run it in dev

From the repo root, start the API in open mode (no token; the ask routes stay protected):

```powershell
$env:HALLMARK_CONSOLE_OPEN = "1"
uv run uvicorn hallmark.api.app:app
```

In `apps/console`:

```powershell
npm run dev
```

Vite serves the UI at `http://localhost:5173` and proxies `/v1/` to `http://localhost:8000`. Set `HALLMARK_CONSOLE_ORIGINS` if the UI is on another origin. `VITE_API_BASE` overrides the API URL (default `/`). The old `GOVERNOR_*` names still work, with one FutureWarning per name.

`docker compose up` builds this UI into nginx on host port 8080 and proxies `/v1/` to the `api` service. Open mode stays off unless `HALLMARK_CONSOLE_OPEN` is set in the environment.

## Replay and demo mode

A demo run is a shipped log. Opening one starts a replay: the original gaps, sped up, with no model call. The speeds are 1×, 4× and 16×. A run that is still going stays live; Replay switches a finished run back through the log.

On a run, the canvas draws the main path and any loop the run took. Branch edges the run did not take stay hidden. All paths draws every edge, including those branches. The Graph pages always draw every edge.

Generated demos show "—" for tokens and cost because the model is fake.

The shipped demos are a full build (one design repair and one silver repair), an up-to-date build, an ask that was repaired, and an ask the guard blocked.

## Record a real run as a demo

A recorded demo is a real run copied into the demo folder after a second privacy check. The runs page lists it before the generated demos and marks it demo and recorded.

1. Run a build or an ask on Olist, from Slack or the CLI.
2. Find the run id on the runs page.
3. From the repo root, with the same `HALLMARK_STATE_DIR` and `HALLMARK_TARGETS_DIR` the server uses, run `uv run python scripts/record_console_demo.py <run_id> --graph build|ask --name <name>`. Add `--deny <file>` (one forbidden value per line) to refuse the copy when any field contains one of those values. A problem writes nothing.
4. Open the new row and check the replay. The steps, durations and cost are the ones from the live run, with the run id replaced by the name.
5. Commit `demo/build/<name>.jsonl` or `demo/ask/<name>.jsonl`, the `.artifacts.json` beside a build log, and `demo/index.json`, under `src/hallmark/integrations/console/demo/`.

## Event contract

A run is one build or ask thread, stored as JSON lines with a version, a time, a run id, a graph name and a sequence number.
Each line is one of: run started, node started, node finished, node failed, run paused, run resumed, run finished.
Node lines carry the node id, the attempt count (the ×N badge), a duration and a summary of counts, names and codes.
Run totals are model calls, tokens and cost.
The fields and the reducer are specified in [batch 4, section 34](capstone/batch4.md).

## LangGraph Studio

Studio is a developer view of the build and ask graphs. It is not the product UI. The product UI is the run console, which reads the same graphs through `/v1/console`.

Studio needs a LangSmith account. From the repo root:

```
uvx --from "langgraph-cli[inmem]" langgraph dev
```

`langgraph.json` names the two graphs and has no `env` key. The server reads `OPENROUTER_API_KEY` from the shell. When that key is unset, the graphs compile with the offline fake model.

## Screenshots

Taken full page at 1440 px wide by `npm run screenshots` in `apps/console` (`--url` of a running console, `--out` folder).

![Runs, including the shipped demos](showcase/console-runs.png)

![A build replay at 4×, one step working and one step on its second try](showcase/console-build-live.png)

![Lineage from raw tables to KPIs](showcase/console-build-lineage.png)

![An ask run with its guard path](showcase/console-ask-run.png)

![Guard path of an ask that was repaired](showcase/console-ask-guard.png)
