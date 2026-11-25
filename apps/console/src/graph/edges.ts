import type { Topology } from "../api/types";
import type { RunEvent } from "../run/types";
import { mainPathIds, sidePartners, type EdgeKind, type RoutePoint } from "./laneLayout";

export type EdgeVisual = "dim" | "traversed" | "active" | "loop" | "map";
export type EdgeRole = "main" | "loop" | "branch";

const PAINT_RANK: Record<EdgeVisual, number> = {
  dim: 0,
  map: 1,
  traversed: 2,
  loop: 3,
  active: 4,
};

/** Dim edges paint first so a highlighted edge is never covered by a later dashed stroke. */
export function edgePaintRank(state: EdgeVisual): number {
  return PAINT_RANK[state];
}

export function compareEdgePaint(left: EdgeVisual, right: EdgeVisual): number {
  return edgePaintRank(left) - edgePaintRank(right);
}

export interface LaneEdgeData extends Record<string, unknown> {
  state: EdgeVisual;
  role: EdgeRole;
  target: string;
  points: RoutePoint[];
  caption: { x: number; y: number; text: string } | null;
}

/**
 * `main`: consecutive nodes on the registry path, skipping side and rarely-taken nodes.
 * `loop`: a node and its side branch (either direction), including that pair's self-edges.
 * `branch`: exits, refusals, skips, and edges into a detour such as `clarify`.
 */
export function edgeRole(
  topology: Pick<Topology, "nodes" | "edges">,
  edge: { source: string; target: string },
): EdgeRole {
  const partners = sidePartners(topology);
  if (partners.get(edge.source) === edge.target || partners.get(edge.target) === edge.source) return "loop";
  if (edge.source === edge.target) {
    if (partners.has(edge.source)) return "loop";
    for (const partner of partners.values()) {
      if (partner === edge.source) return "loop";
    }
  }
  const path = mainPathIds(topology);
  const index = path.indexOf(edge.source);
  if (index >= 0 && path[index + 1] === edge.target) return "main";
  return "branch";
}

/** Run pages draw main and loop always. A branch is drawn only when traversed or active, unless All paths is on. */
export function drawEdge(
  role: EdgeRole,
  visual: EdgeVisual,
  mode: "run" | "topology",
  allPaths: boolean,
): boolean {
  if (mode === "topology" || allPaths) return true;
  if (role === "main" || role === "loop") return true;
  return visual === "traversed" || visual === "active" || visual === "loop";
}

export function pairKey(source: string, target: string): string {
  return `${source}\0${target}`;
}

const LOOP_KINDS = new Set<EdgeKind>(["back", "pair", "self"]);

/** Traversed, loop, and active colours for one run. Missing keys are dim. */
export function edgeVisuals(
  events: readonly RunEvent[],
  currentNode: string | null,
  edges: readonly { source: string; target: string; kind: EdgeKind }[],
): Map<string, EdgeVisual> {
  const kindOf = new Map<string, EdgeKind>();
  for (const edge of edges) kindOf.set(pairKey(edge.source, edge.target), edge.kind);

  const traversed = new Set<string>();
  const into = new Map<string, string>();
  let previous = "start";
  for (const event of events) {
    if (event.type === "node_started" && event.node) {
      const key = pairKey(previous, event.node);
      traversed.add(key);
      into.set(event.node, key);
      previous = event.node;
    } else if (event.type === "run_finished" && previous) {
      traversed.add(pairKey(previous, "end"));
    }
  }

  const active = currentNode ? (into.get(currentNode) ?? null) : null;
  const visuals = new Map<string, EdgeVisual>();
  for (const edge of edges) {
    const key = pairKey(edge.source, edge.target);
    const kind = kindOf.get(key) ?? edge.kind;
    let state: EdgeVisual = "dim";
    if (traversed.has(key)) state = LOOP_KINDS.has(kind) ? "loop" : "traversed";
    if (active === key) state = "active";
    visuals.set(key, state);
  }
  return visuals;
}
