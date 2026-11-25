import type { ReactNode } from "react";
import type { Kind } from "../api/types";

const ink = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export type GlyphName =
  | "magnifier"
  | "shield"
  | "spark"
  | "document"
  | "person"
  | "cylinder"
  | "check"
  | "lines";

function Magnifier() {
  return (
    <>
      <circle {...ink} cx="6.4" cy="6.4" r="3.15" />
      <path {...ink} d="M8.8 8.8 13.2 13.2" />
    </>
  );
}

function Shield() {
  return <path {...ink} d="M8 1.8 13.4 4.1v4.3c0 2.8-2.3 4.8-5.4 5.9-3.1-1.1-5.4-3.1-5.4-5.9V4.1Z" />;
}

function Spark() {
  return <path {...ink} d="M8 1.7 9.1 6.2 13.5 7.3 9.1 8.5 8 13 6.9 8.5 2.5 7.3 6.9 6.2Z" />;
}

function Document() {
  return (
    <>
      <path {...ink} d="M4.1 2.3h5.4l3.1 3.1v8.3H4.1Z" />
      <path {...ink} d="M9.5 2.3v3.1h3.1" />
      <path {...ink} d="M6.2 8.3h4.4M6.2 10.7H9" />
    </>
  );
}

function Person() {
  return (
    <>
      <circle {...ink} cx="8" cy="5.1" r="2.15" />
      <path {...ink} d="M3.4 13.7c.5-3.1 2.2-4.7 4.6-4.7s4.1 1.6 4.6 4.7" />
    </>
  );
}

function Cylinder() {
  return (
    <>
      <ellipse {...ink} cx="8" cy="4.4" rx="4.5" ry="1.8" />
      <path {...ink} d="M3.5 4.4v7c0 1.1 2 2 4.5 2s4.5-.9 4.5-2v-7" />
      <path {...ink} d="M3.5 8c0 1.1 2 2 4.5 2s4.5-.9 4.5-2" />
    </>
  );
}

function Check() {
  return (
    <>
      <circle {...ink} cx="8" cy="8" r="5.05" />
      <path {...ink} d="M5.3 8.2 7.1 10l3.6-3.7" />
    </>
  );
}

function Lines() {
  return <path {...ink} d="M3.2 4.5h9.6M3.2 8H10.4M3.2 11.5H7.3" />;
}

const GLYPHS: Record<GlyphName, () => ReactNode> = {
  magnifier: Magnifier,
  shield: Shield,
  spark: Spark,
  document: Document,
  person: Person,
  cylinder: Cylinder,
  check: Check,
  lines: Lines,
};

/** Node id wins. Kind is the fallback. An unknown kind is a document. */
const BUILD_GLYPH: Record<string, GlyphName> = {
  profile: "magnifier",
  compare: "shield",
  validate: "shield",
  propose: "spark",
  write_silver: "spark",
  repair_silver: "spark",
  write_report: "document",
  record_decisions: "document",
  write_gold: "document",
  design_gate: "person",
  dbt_build_silver: "cylinder",
  dbt_build_gold: "cylinder",
  silver_done: "check",
  summarise: "lines",
};

const ASK_GLYPH: Record<string, GlyphName> = {
  retrieve_context: "magnifier",
  guard: "shield",
  validate: "shield",
  dry_run: "shield",
  plan: "spark",
  draft_sql: "spark",
  repair: "spark",
  answer: "spark",
  record_trace: "document",
  clarify: "person",
  execute: "cylinder",
};

const KIND_GLYPH: Record<string, GlyphName> = {
  guard: "shield",
  llm: "spark",
  check: "shield",
  dbt: "cylinder",
  gate: "person",
  io: "document",
  summary: "lines",
};

export function nodeIcon(graph: string, nodeId: string, kind: string): GlyphName {
  const table = graph === "ask" ? ASK_GLYPH : graph === "build" ? BUILD_GLYPH : null;
  return (table && table[nodeId]) || KIND_GLYPH[kind] || "document";
}

export function NodeIcon({ graph, nodeId, kind }: { graph: string; nodeId: string; kind: Kind | string }) {
  const Glyph = GLYPHS[nodeIcon(graph, nodeId, kind)];
  return (
    <svg className="kind-icon" viewBox="0 0 16 16" aria-hidden="true">
      <Glyph />
    </svg>
  );
}

export function Mark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="11" cy="16" r="2" fill="currentColor" />
      <circle cx="21" cy="11" r="2" fill="currentColor" />
      <circle cx="21" cy="21" r="2" fill="currentColor" />
      <path d="M13 16 H19 M21 13 V19" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function DoneMark() {
  return (
    <svg className="done-mark" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2 6.2 4.7 8.8 10 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
