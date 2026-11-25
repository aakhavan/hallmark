import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getArtifacts, getTopology, listRuns } from "../api/client";
import type { Artifacts, RunSummary, Topology, TopologyNode } from "../api/types";
import { useRunEvents } from "../api/useRunEvents";
import { attemptBadge, copy, nowSentence, runLabel, statusText } from "../copy";
import { stateLabel } from "../graph/nodeState";
import { RunCanvas } from "../graph/RunCanvas";
import { fold } from "../run/fold";
import { formatClock, formatCost, formatCount, formatDuration, formatElapsed, formatTokens, statusTone } from "../run/format";
import { latestAttempt, metricFlags, runHeading, stepRows, targetName } from "../run/timeline";
import type { RunEvent, RunView } from "../run/types";
import { GuardPathView } from "../views/GuardPathView";
import { ResultPanel } from "../views/ResultPanel";

function isArtifacts(value: unknown): value is Artifacts {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<Artifacts>;
  return Array.isArray(record.kpis) && Array.isArray(record.models) && record.funnel != null && record.lineage != null;
}

const LIVE = new Set(["running", "paused", "awaiting_approval", "awaiting_clarification"]);
const SPEEDS = [1, 4, 16] as const;
type Speed = (typeof SPEEDS)[number];
type SideTab = "guard" | "steps" | "node";

function replayByDefault(run: RunSummary): boolean {
  if (LIVE.has(run.status)) return false;
  return run.source === "demo";
}

function speedLabel(speed: Speed): string {
  if (speed === 1) return copy.speed1;
  if (speed === 4) return copy.speed4;
  return copy.speed16;
}

function sideLabel(tab: SideTab): string {
  if (tab === "guard") return copy.views.tabGuard;
  if (tab === "node") return copy.tabNode;
  return copy.tabSteps;
}

function nodeLabel(topology: Topology | null, nodeId: string): string {
  return topology?.nodes.find((node) => node.id === nodeId)?.label ?? nodeId;
}

export function RunPage() {
  const params = useParams();
  const runId = params.runId ?? null;
  const [meta, setMeta] = useState<RunSummary | null>(null);
  const [topology, setTopology] = useState<Topology | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [replay, setReplay] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<Speed>(4);
  const [follow, setFollow] = useState(true);
  const [listMode, setListMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<SideTab>("steps");
  const [artifacts, setArtifacts] = useState<Artifacts | null>(null);
  const [panelHeight, setPanelHeight] = useState<number | null>(null);
  const onPanelHeight = useCallback((height: number | null) => {
    setPanelHeight((current) => (current === height ? current : height));
  }, []);
  const stepsRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    if (!runId) return undefined;
    const controller = new AbortController();
    setPhase("loading");
    setReplay(null);
    setMeta(null);
    setTopology(null);
    setArtifacts(null);
    setSelectedId(null);
    setTab("steps");
    listRuns(undefined, 500, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return null;
        const found = rows.find((row) => row.run_id === runId) ?? null;
        setMeta(found);
        if (!found) {
          setPhase("missing");
          return null;
        }
        setTab(found.graph === "ask" ? "guard" : "steps");
        setReplay(replayByDefault(found));
        return getTopology(found.graph, controller.signal);
      })
      .then((next) => {
        if (controller.signal.aborted || !next) return;
        setTopology(next);
        setPhase("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setPhase("error");
      });
    return () => controller.abort();
  }, [runId]);

  useEffect(() => {
    if (!runId || meta?.graph !== "build") return undefined;
    const controller = new AbortController();
    let active = true;
    Promise.resolve()
      .then(() => getArtifacts(runId, controller.signal))
      .then((next) => {
        if (active) setArtifacts(isArtifacts(next) ? next : null);
      })
      .catch(() => {
        if (active) setArtifacts(null);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [runId, meta?.graph]);

  const stream = useRunEvents(phase === "ready" && replay !== null ? runId : null, {
    replay: replay ?? false,
    speed,
  });
  const view = useMemo(() => fold(stream.events), [stream.events]);
  const shown = stream.events.length > 0 ? view : null;
  const graph = meta?.graph ?? topology?.graph;
  const labelState = shown?.run.state ?? "running";
  const labelStatus = shown?.run.status ?? (stream.events.length === 0 ? meta?.status ?? null : null);
  const flags = metricFlags(stream.events);
  const elapsedText = shown ? formatElapsed(shown.run.elapsed_ms) : meta ? formatElapsed(meta.elapsed_ms) : copy.emdash;
  const callsText = shown ? (flags.calls ? formatCount(shown.run.llm_calls) : copy.emdash) : meta ? formatCount(meta.llm_calls) : copy.emdash;
  const tokensText = shown && flags.tokens ? formatTokens(shown.run.tokens_in + shown.run.tokens_out) : copy.emdash;
  const costText = shown ? (flags.cost ? formatCost(shown.run.cost_usd) : copy.emdash) : formatCost(meta?.cost_usd);
  const chipStatus = shown ? runLabel(labelState, labelStatus) : meta ? statusText(meta.status) : copy.emdash;
  const tone = statusTone(shown ? (labelState === "failed" ? "failed" : labelStatus ?? labelState) : meta?.status);
  const target = targetName(stream.events);
  const startedTs = stream.events[0]?.ts ?? null;
  const heading = runHeading(graph, target, startedTs);
  const crumb = graph === "ask" ? copy.breadcrumbAsk : graph === "build" ? copy.breadcrumbBuild : copy.emdash;
  const sideTabs: SideTab[] = graph === "ask" ? ["guard", "steps", "node"] : ["steps", "node"];
  const sideTab = sideTabs.includes(tab) ? tab : sideTabs[0];

  useEffect(() => {
    const el = stepsRef.current;
    if (!el || sideTab !== "steps" || !pinned.current) return;
    el.scrollTop = el.scrollHeight;
  }, [stream.events.length, sideTab]);

  const select = (id: string) => {
    setSelectedId(id);
    setTab("node");
  };

  return (
    <div className="page run-page" data-run-state={view.run.state}>
      <header className="run-head">
        <div className="run-title">
          <div className="crumb">
            <Link to="/">{copy.navRuns}</Link>
            <span aria-hidden="true"> / </span>
            <span>{crumb}</span>
          </div>
          <h1>{heading}</h1>
        </div>
        <span className={`chip chip-${tone}`}>
          <span className={`status-dot tone-${tone}`} aria-hidden="true" />
          <span>{chipStatus}</span>
        </span>
        <Metric label={copy.elapsed} value={elapsedText} />
        <Metric label={copy.llmCalls} value={callsText} />
        <Metric label={copy.tokens} value={tokensText} />
        <Metric label={copy.cost} value={costText} />
        <span className="run-head-spacer" />
        {replay === null ? null : (
          <Playback
            replay={replay}
            speed={speed}
            reconnecting={stream.status === "reconnecting"}
            onReplay={setReplay}
            onSpeed={setSpeed}
            onRestart={stream.restart}
          />
        )}
      </header>
      {phase === "error" ? <p className="empty">{copy.apiDown}</p> : null}
      {phase === "missing" ? <p className="empty">{copy.runMissing}</p> : null}
      {phase !== "error" && phase !== "missing" ? (
        <>
          <div className="run-body">
            <div className="canvas-wrap">
              {topology && replay !== null ? (
                <RunCanvas
                  topology={topology}
                  view={shown ?? view}
                  events={stream.events}
                  mode="run"
                  follow={follow}
                  onFollow={setFollow}
                  showFollow
                  listMode={listMode}
                  onListMode={setListMode}
                  selectedId={selectedId}
                  onSelect={select}
                  replay={replay === true}
                  speed={speed}
                  onPanelHeight={onPanelHeight}
                />
              ) : (
                <p className="empty canvas-loading">{copy.loading}</p>
              )}
            </div>
            <aside className="panel" aria-label={copy.runDetails} style={panelHeight ? { height: panelHeight } : undefined}>
              <div className="tabs" role="tablist" aria-label={copy.runDetails}>
                {sideTabs.map((item) => (
                  <button key={item} type="button" role="tab" aria-selected={sideTab === item} onClick={() => setTab(item)}>
                    {sideLabel(item)}
                  </button>
                ))}
              </div>
              <div className="panel-stack" role="tabpanel">
                {sideTab === "steps" ? (
                  <>
                    <NowCard topology={topology} view={shown} events={stream.events} graph={graph} />
                    <div
                      className="panel-body"
                      ref={stepsRef}
                      onScroll={(event) => {
                        const el = event.currentTarget;
                        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
                      }}
                    >
                      <Steps topology={topology} events={stream.events} />
                    </div>
                  </>
                ) : null}
                {sideTab === "guard" ? (
                  <div className="panel-body">
                    <GuardPathView view={shown ?? view} events={stream.events} />
                  </div>
                ) : null}
                {sideTab === "node" ? (
                  <div className="panel-body">
                    <NodeDetail topology={topology} view={shown ?? view} selectedId={selectedId} />
                  </div>
                ) : null}
              </div>
            </aside>
          </div>
          {phase === "ready" && meta?.graph === "build" ? (
            <ResultPanel key={meta.run_id} graph={meta.graph} view={view} events={stream.events} artifacts={artifacts} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <span className="chip">
      <span className="chip-k">{label}</span>
      <span className="mono">{value}</span>
    </span>
  );
}

function Playback({
  replay,
  speed,
  reconnecting,
  onReplay,
  onSpeed,
  onRestart,
}: {
  replay: boolean;
  speed: Speed;
  reconnecting: boolean;
  onReplay: (value: boolean) => void;
  onSpeed: (value: Speed) => void;
  onRestart: () => void;
}) {
  return (
    <div className="playback" role="group" aria-label={copy.playback}>
      <button type="button" aria-pressed={!replay} onClick={() => onReplay(false)}>
        {`● ${copy.live}`}
      </button>
      <button type="button" aria-pressed={replay} onClick={() => onReplay(true)}>
        {copy.replay}
      </button>
      {replay ? (
        <>
          <span className="seg" role="group" aria-label={copy.replay}>
            {SPEEDS.map((value) => (
              <button key={value} type="button" aria-pressed={speed === value} onClick={() => onSpeed(value)}>
                {speedLabel(value)}
              </button>
            ))}
          </span>
          <button type="button" onClick={onRestart}>
            {copy.restart}
          </button>
        </>
      ) : null}
      {reconnecting ? <span className="muted">{copy.reconnecting}</span> : null}
    </div>
  );
}

function NowCard({
  topology,
  view,
  events,
  graph,
}: {
  topology: Topology | null;
  view: RunView | null;
  events: RunEvent[];
  graph: string | null | undefined;
}) {
  if (!view) return null;
  const finished = view.run.state === "finished" || view.run.state === "failed";
  const current = view.run.current_node;
  if (!finished && !current) return null;
  return (
    <section className="now-card" role="region" aria-label={copy.now.kicker}>
      <div className="now-k">{copy.now.kicker}</div>
      {finished || !current ? (
        <>
          <div className="now-title">
            {copy.now.finished}: {runLabel(view.run.state, view.run.status)}
          </div>
          <p className="now-line mono">{formatElapsed(view.run.elapsed_ms)}</p>
        </>
      ) : (
        <RunningNow topology={topology} view={view} events={events} graph={graph} nodeId={current} />
      )}
    </section>
  );
}

function RunningNow({
  topology,
  view,
  events,
  graph,
  nodeId,
}: {
  topology: Topology | null;
  view: RunView;
  events: RunEvent[];
  graph: string | null | undefined;
  nodeId: string;
}) {
  const node = view.nodes[nodeId];
  const attempt = latestAttempt(events, nodeId, node?.attempts ?? 1);
  const repairSummary = view.nodes.repair_silver?.summary ?? view.nodes.repair?.summary ?? null;
  const sentence = nowSentence(graph, nodeId, attempt, repairSummary);
  const model = nodeId === "dbt_build_silver" && attempt > 1 ? sentence.match(/of ([A-Za-z0-9_]+)\.$/)?.[1] : null;
  const [before, after] = model ? sentence.split(model) : [sentence, ""];
  return (
    <>
      <div className="now-title">
        {nodeLabel(topology, nodeId)} · {copy.now.attempt} {attempt}
      </div>
      <p className="now-line">
        {before}
        {model ? <span className="mono">{model}</span> : null}
        {after}
      </p>
    </>
  );
}

function Steps({ topology, events }: { topology: Topology | null; events: RunEvent[] }) {
  const rows = stepRows(events);
  if (rows.length === 0) return <p className="empty">{copy.noEvents}</p>;
  return (
    <ol className="timeline" aria-label={copy.tabSteps}>
      {rows.map((row) => (
        <li key={row.key}>
          <span className="timeline-time mono">{formatClock(row.ts)}</span>
          <span className={`timeline-dot dot-${row.tone}`} aria-hidden="true" />
          <span className="timeline-text">
            <span className="timeline-label">
              {nodeLabel(topology, row.nodeId)}
              {row.attempt > 1 ? <span className="count-pill">{attemptBadge(row.attempt)}</span> : null}
            </span>
            {row.summary ? <span className="timeline-summary mono">{row.summary}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

function NodeDetail({
  topology,
  view,
  selectedId,
}: {
  topology: Topology | null;
  view: RunView;
  selectedId: string | null;
}) {
  const spec = topology?.nodes.find((node) => node.id === selectedId) ?? null;
  if (!spec) return <p className="empty">{copy.selectNode}</p>;
  return <NodeFacts spec={spec} view={view} />;
}

function NodeFacts({ spec, view }: { spec: TopologyNode; view: RunView }) {
  const node = view.nodes[spec.id];
  const state = spec.planned ? "planned" : (node?.state ?? "pending");
  return (
    <dl className="detail">
      <div>
        <dt>{copy.description}</dt>
        <dd className="prose">{spec.description}</dd>
      </div>
      <div>
        <dt>{copy.state}</dt>
        <dd>{stateLabel(state)}</dd>
      </div>
      <div>
        <dt>{copy.attempts}</dt>
        <dd>{node?.attempts ?? 0}</dd>
      </div>
      <div>
        <dt>{copy.duration}</dt>
        <dd>{formatDuration(node?.duration_ms ?? 0)}</dd>
      </div>
      <div>
        <dt>{copy.summary}</dt>
        <dd>{node?.summary ?? copy.none}</dd>
      </div>
      {node?.error_code ? (
        <div>
          <dt>{copy.errorCode}</dt>
          <dd>{node.error_code}</dd>
        </div>
      ) : null}
    </dl>
  );
}
