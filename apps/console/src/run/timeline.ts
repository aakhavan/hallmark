import { copy, graphText } from "../copy";
import type { RunEvent } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "<Graph> · <target>", or "<Graph> · <d Mon, HH:MM>" from the first event. A dash only with no event at all. */
export function runHeading(
  graph: string | null | undefined,
  targetName: string | null | undefined,
  startedTs: string | null | undefined,
): string {
  if (graph !== "build" && graph !== "ask") return copy.emdash;
  const label = graphText(graph);
  if (targetName) return `${label} · ${targetName}`;
  if (startedTs) {
    const when = formatRunWhen(startedTs);
    if (when) return `${label} · ${when}`;
  }
  return copy.emdash;
}

function formatRunWhen(ts: string): string | null {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return null;
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${hours}:${minutes}`;
}

export interface StepRow {
  key: string;
  ts: string | null;
  nodeId: string;
  attempt: number;
  summary: string;
  tone: "ok" | "bad" | "warn";
}

function counted(event: RunEvent, seen: Map<string, number>): number {
  const nodeId = event.node;
  if (!nodeId) return 1;
  if (typeof event.attempt === "number" && event.attempt > 0) return event.attempt;
  return seen.get(nodeId) ?? 1;
}

export function stepRows(events: readonly RunEvent[]): StepRow[] {
  const seen = new Map<string, number>();
  const rows: StepRow[] = [];
  events.forEach((event, index) => {
    const nodeId = event.node;
    if (event.type === "node_started" && nodeId) {
      const next = typeof event.attempt === "number" && event.attempt > 0 ? event.attempt : (seen.get(nodeId) ?? 0) + 1;
      seen.set(nodeId, next);
      return;
    }
    if (!nodeId) return;
    const tone = event.type === "node_failed" ? "bad" : event.type === "run_paused" ? "warn" : event.type === "node_finished" ? "ok" : null;
    if (!tone) return;
    const attempt = counted(event, seen);
    seen.set(nodeId, attempt);
    rows.push({
      key: `${event.seq ?? index}`,
      ts: event.ts ?? null,
      nodeId,
      attempt,
      summary: event.summary?.trim() || event.error_code || "",
      tone,
    });
  });
  return rows;
}

const TARGET = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function targetName(events: readonly RunEvent[]): string | null {
  for (const event of events) {
    if (event.type === "run_started" && event.target_name && TARGET.test(event.target_name)) return event.target_name;
  }
  for (const event of events) {
    if (event.target_name && TARGET.test(event.target_name)) return event.target_name;
  }
  return null;
}

export function latestAttempt(events: readonly RunEvent[], nodeId: string, fallback: number): number {
  let attempt = fallback;
  for (const event of events) {
    if (event.node !== nodeId) continue;
    if (typeof event.attempt === "number" && event.attempt > 0) attempt = event.attempt;
  }
  return attempt > 0 ? attempt : 1;
}

export interface MetricFlags {
  calls: boolean;
  tokens: boolean;
  cost: boolean;
}

export function metricFlags(events: readonly RunEvent[]): MetricFlags {
  let calls = false;
  let tokens = false;
  let cost = false;
  for (const event of events) {
    const metrics = event.metrics;
    if (!metrics) continue;
    if (typeof metrics.llm_calls === "number") calls = true;
    if (typeof metrics.tokens_in === "number" || typeof metrics.tokens_out === "number") tokens = true;
    if ("cost_usd" in metrics) cost = true;
  }
  return { calls, tokens, cost };
}
