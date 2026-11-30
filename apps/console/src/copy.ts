export const copy = {
  appName: "Hallmark",
  tagline: "Watch a build or a question move through the graph.",
  skip: "Skip to content",
  navLabel: "Console",
  navRuns: "Runs",
  navBuild: "Build graph",
  navAsk: "Ask graph",
  themeToLight: "Light theme",
  themeToDark: "Dark theme",
  runsTitle: "Runs",
  runsLead: "Live logs and shipped demos, newest first.",
  refresh: "Refresh",
  loading: "Loading…",
  noRuns: "No runs yet.",
  apiDown: "The console API is not reachable.",
  runMissing: "This run is not in the log.",
  colRun: "Run",
  colGraph: "Graph",
  colStarted: "Started",
  colStatus: "Status",
  colElapsed: "Elapsed",
  colCost: "Cost",
  demo: "demo",
  recorded: "recorded",
  graphBuild: "Build",
  graphAsk: "Ask",
  unknownGraph: "Unknown graph.",
  buildLead: "Every step a build can take.",
  askLead: "Every step a question can take.",
  followLive: "Follow live",
  fitGraph: "Fit graph",
  allPaths: "All paths",
  costNotMeasured: "not measured in generated demos",
  stepsAsList: "Steps as list",
  legendDone: "Done",
  legendRunning: "Running",
  legendWaiting: "Waiting for you",
  legendNotStarted: "Not started",
  legendSkipped: "Skipped",
  live: "Live",
  replay: "Replay",
  watchLive: "Watch live",
  restart: "Restart",
  speed1: "1×",
  speed4: "4×",
  speed16: "16×",
  reconnecting: "Reconnecting…",
  tabSteps: "Steps",
  tabNode: "Node",
  runDetails: "Run details",
  playback: "Playback",
  breadcrumbBuild: "build",
  breadcrumbAsk: "ask",
  noEvents: "Events will show up here as the run moves.",
  selectNode: "Select a step to read its summary.",
  attempts: "Attempts",
  duration: "Duration",
  summary: "Summary",
  errorCode: "Error code",
  description: "What it does",
  state: "State",
  canvasError: "The canvas could not be drawn.",
  nodePending: "Not started",
  nodeRunning: "Working…",
  nodeSkipped: "Skipped",
  nodePlanned: "Coming soon",
  nodePausedApproval: "Waiting for approval",
  nodePausedAnswer: "Waiting for an answer",
  nodeFailed: "Failed",
  stateDone: "Done",
  statePaused: "Paused",
  emdash: "—",
  costUnknown: "—",
  llmCalls: "LLM calls",
  tokens: "Tokens",
  cost: "Cost",
  elapsed: "Elapsed",
  unitMs: "ms",
  unitSeconds: "s",
  unitMinutes: "m",
  utc: "UTC",
  none: "None",
  groups: {
    design: "Design",
    silver: "Silver",
    gold: "Gold",
    understand: "Understand",
    sql: "SQL",
    answer: "Answer",
  },
  statuses: {
    running: "Running",
    paused: "Paused",
    finished: "Finished",
    failed: "Failed",
    built: "Built",
    escalated: "Escalated",
    design_invalid: "Design invalid",
    up_to_date: "Up to date",
    answered: "Answered",
    refused: "Refused",
    awaiting_approval: "Awaiting approval",
    awaiting_clarification: "Awaiting an answer",
    pass: "Pass",
    gap: "Gap",
    declined: "Declined",
  },
  events: {
    run_started: "Run started",
    node_started: "Started",
    node_finished: "Finished",
    node_failed: "Failed",
    run_paused: "Paused",
    run_resumed: "Resumed",
    run_finished: "Run finished",
  },
  views: {
    tabSummary: "Summary",
    tabLineage: "Lineage",
    tabFunnel: "Build funnel",
    tabKpi: "KPI evidence",
    tabGuard: "Guard path",
    results: "Results",
    summaryCaption: "What this run has produced so far. Numbers fill in as each step finishes.",
    summaryEmpty: "Wait until this build records a step, or open a finished build run.",
    lineageCaption:
      "Each column is a layer. Lines show which table feeds which. Click a KPI to trace it back to the raw tables; the rest fades. This is how you check that a number comes from where you expect.",
    lineageEmpty: "Finish a build that writes a manifest to see the path from raw tables to KPIs.",
    funnelCaption:
      "The bars count how many KPIs were requested, computable, proposed, validated and built. The lower chart shows what the guard rails stopped.",
    funnelEmpty: "Finish a build to see how many KPIs made it through each stage.",
    funnelStopped: "What the guard rails stopped",
    funnelClear: "Nothing was stopped on this build.",
    kpiCaption:
      "The donut counts KPIs that were built, left as gaps, or declined. Each card names the models that feed that KPI and the tests that passed on the build.",
    kpiEmpty: "Finish a build to see which KPIs were built, which are gaps, and which were declined.",
    guardCaption:
      "Every query passes these checks before it touches the warehouse. A refusal sends the SQL back for one repair; nothing unchecked runs.",
    guardEmpty: "Ask a question to see which checks passed, which refused it, and whether a repair ran.",
    tables: "Tables profiled",
    piiColumns: "PII columns",
    models: "Models",
    modelsSoFar: "staging + silver so far",
    modelsAll: "staging, silver and gold",
    tests: "Tests",
    kpis: "KPIs",
    kpisBuilt: "KPIs built",
    gaps: "Gaps",
    gapsDetail: "gaps",
    repairs: "Repairs",
    designRepair: "design",
    sqlRepair: "SQL",
    modelCalls: "model calls",
    attemptWord: "attempt",
    requested: "Requested",
    computable: "Computable",
    proposed: "Proposed",
    validated: "Validated",
    built: "Built",
    layerRaw: "Raw · Postgres",
    layerStaging: "Staging",
    layerSilver: "Silver",
    layerKpi: "Gold KPIs",
    selectedKpi: "Selected KPI",
    selectedNode: "Selected",
    gapNote: "Dashed = gap: no source column yet",
    checkGuard: "Guard",
    checkValidate: "Validate",
    checkDryRun: "Dry run",
    checkExecute: "Execute",
    checkAnswer: "Answer",
    notReached: "Not reached",
    repairStep: "Repair",
    noModels: "No model feeds this KPI.",
  },
  refusal: {
    COLUMN_UNKNOWN: "COLUMN_UNKNOWN: the draft used a column that does not exist.",
    TABLE_NOT_ALLOWED: "TABLE_NOT_ALLOWED: the draft used a table this question may not read.",
    PII_COLUMN: "PII_COLUMN: the draft selected a column tagged as personal data.",
    UNSAFE_CAST: "UNSAFE_CAST: the draft cast a value in a way the guard does not allow.",
  },
  refusalFallback: "The check refused the query.",
  guardExplain: {
    repair: "The model rewrote the SQL with the refusal code as feedback.",
    pass: {
      guard: "Input screened: no prompt injection, length ok.",
      validate: "Allowed tables only · no PII columns.",
      dry_run: "EXPLAIN ran within the time limit.",
      execute: "Read-only connection.",
      answer: "Numbers filled in from the result, not written by the model.",
    },
  },
  now: {
    kicker: "Now",
    finished: "Finished",
    attempt: "attempt",
    fallback: "This step is running.",
    rerunSilver: "Re-running the silver models after the repair of {model}.",
    rerunSilverPlain: "Re-running the silver models after the repair.",
    build: {
      profile: "Reading the tables and marking sensitive columns.",
      compare: "Checking whether the sources changed since the last build.",
      propose: "Proposing the KPIs and the models that would serve them.",
      validate: "Checking the proposal against the warehouse.",
      write_report: "Writing the design report.",
      design_gate: "Waiting for a person to approve the design.",
      record_decisions: "Recording the approved design decisions.",
      write_silver: "Writing the silver models.",
      dbt_build_silver: "Building the silver models and their tests.",
      repair_silver: "Repairing the silver model that failed its tests.",
      silver_done: "Marking the silver layer done.",
      write_gold: "Writing the gold models.",
      dbt_build_gold: "Building the gold models and their tests.",
      summarise: "Summarising what this build produced.",
    },
    ask: {
      guard: "Screening the question before any SQL is written.",
      retrieve_context: "Looking up the tables and metrics this question can use.",
      plan: "Deciding whether the question can be answered.",
      clarify: "Waiting for a clearer question.",
      draft_sql: "Drafting SQL for the question.",
      validate: "Checking the SQL against the warehouse rules.",
      dry_run: "Checking the query plan without reading rows.",
      repair: "Rewriting the SQL with the refusal code as feedback.",
      execute: "Running the checked SQL on a read-only connection.",
      answer: "Wording the answer from the result.",
      record_trace: "Saving the trace of this question.",
    },
  },
} as const;

export function attemptBadge(attempts: number): string {
  return `×${attempts}`;
}

export function nodeAria(label: string, status: string): string {
  return status ? `${label}, ${status}` : label;
}

export function statusText(status: string | null | undefined): string {
  if (!status) return copy.emdash;
  const known = copy.statuses[status as keyof typeof copy.statuses];
  return known ?? status.replaceAll("_", " ");
}

export function eventText(type: string | undefined): string {
  if (!type) return copy.emdash;
  const known = copy.events[type as keyof typeof copy.events];
  return known ?? type.replaceAll("_", " ");
}

export function graphText(graph: string | null | undefined): string {
  if (graph === "build") return copy.graphBuild;
  if (graph === "ask") return copy.graphAsk;
  return copy.emdash;
}

export function groupText(group: string): string {
  const known = copy.groups[group as keyof typeof copy.groups];
  return known ?? group;
}

export function runLabel(state: string, status: string | null): string {
  if (state === "failed") return statusText("failed");
  if (status) return statusText(status);
  return statusText(state);
}

export function refusalLine(code: string | null | undefined): string {
  if (!code) return copy.refusalFallback;
  const known = copy.refusal[code as keyof typeof copy.refusal];
  return known ?? copy.refusalFallback;
}

export function guardPassLine(nodeId: string): string {
  const lines = copy.guardExplain.pass as Record<string, string>;
  return lines[nodeId] ?? copy.refusalFallback;
}

function sentenceOf(graph: string | null | undefined, nodeId: string): string | null {
  if (graph === "ask" && nodeId in copy.now.ask) return copy.now.ask[nodeId as keyof typeof copy.now.ask];
  if (nodeId in copy.now.build) return copy.now.build[nodeId as keyof typeof copy.now.build];
  return null;
}

export function modelFromSummary(summary: string | null | undefined): string | null {
  if (!summary) return null;
  const named = /\bfor\s+([A-Za-z][A-Za-z0-9_]*)/.exec(summary);
  if (named?.[1]?.includes("_")) return named[1];
  const ident = /\b([A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+)\b/.exec(summary);
  return ident?.[1] ?? null;
}

export function nowSentence(
  graph: string | null | undefined,
  nodeId: string,
  attempt: number,
  repairSummary: string | null,
): string {
  if (nodeId === "dbt_build_silver" && attempt > 1) {
    const model = modelFromSummary(repairSummary);
    if (!model) return copy.now.rerunSilverPlain;
    return copy.now.rerunSilver.replace("{model}", model);
  }
  return sentenceOf(graph, nodeId) ?? copy.now.fallback;
}
