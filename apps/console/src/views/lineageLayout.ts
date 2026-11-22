export const LAYERS = ["raw", "staging", "silver", "kpi"] as const;
export type LineageLayer = (typeof LAYERS)[number];

export interface LineageLayoutNode {
  id: string;
  layer: LineageLayer;
  status: "built" | "gap";
  model?: string;
}

export interface LineageLayoutEdge {
  source: string;
  target: string;
}

export interface PlacedNode {
  id: string;
  layer: LineageLayer;
  x: number;
  y: number;
  width: number;
  height: number;
  status: "built" | "gap";
  model?: string;
}

export interface PlacedEdge {
  source: string;
  target: string;
  /** Shared vertical trunk for a one-to-many bundle. Empty when the edge is a single line. */
  trunk: string;
  points: { x: number; y: number }[];
}

export interface PlacedBand {
  layer: LineageLayer;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LineageLayout {
  nodes: PlacedNode[];
  edges: PlacedEdge[];
  bands: PlacedBand[];
  width: number;
  height: number;
  noteY: number | null;
}

const CARD_H = 40;
const ROW = 52;
const TOP = 56;
const BAND_Y = 8;
const MARGIN = 16;
const BAND_GAP = 48;
const INSET = 16;
const BAND_W: Record<LineageLayer, number> = { raw: 280, staging: 200, silver: 200, kpi: 280 };

function kpiRank(id: string, order: Map<string, number>): number {
  if (order.has(id)) return order.get(id) ?? 0;
  if (id.startsWith("kpi_") && order.has(id.slice(4))) return order.get(id.slice(4)) ?? 0;
  return 1_000_000;
}

/** KPIs that share a silver parent stay in one block. Blocks follow the catalogue order of their first KPI. */
function groupKpis(
  kpiIds: string[],
  edges: LineageLayoutEdge[],
  silver: Set<string>,
  order: Map<string, number>,
): string[] {
  const parents = new Map<string, string[]>();
  for (const edge of edges) {
    if (!silver.has(edge.source)) continue;
    const list = parents.get(edge.target) ?? [];
    list.push(edge.source);
    parents.set(edge.target, list);
  }
  const groups = new Map<string, string[]>();
  for (const id of kpiIds) {
    const key = (parents.get(id) ?? []).slice().sort().join("|");
    const list = groups.get(key) ?? [];
    list.push(id);
    groups.set(key, list);
  }
  for (const list of groups.values()) {
    list.sort((left, right) => kpiRank(left, order) - kpiRank(right, order) || left.localeCompare(right));
  }
  const keys = [...groups.keys()].sort((left, right) => {
    if ((left === "") !== (right === "")) return left === "" ? 1 : -1;
    const leftRank = Math.min(...(groups.get(left) ?? []).map((id) => kpiRank(id, order)));
    const rightRank = Math.min(...(groups.get(right) ?? []).map((id) => kpiRank(id, order)));
    if (leftRank !== rightRank) return leftRank - rightRank;
    return left.localeCompare(right);
  });
  return keys.flatMap((key) => groups.get(key) ?? []);
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function childrenOf(id: string, edges: LineageLayoutEdge[], allowed: Set<string>): string[] {
  return edges.filter((edge) => edge.source === id && allowed.has(edge.target)).map((edge) => edge.target);
}

function place(ids: string[], desiredCenter: Map<string, number>): Map<string, number> {
  const ordered = [...ids].sort(
    (left, right) => (desiredCenter.get(left) ?? 0) - (desiredCenter.get(right) ?? 0) || left.localeCompare(right),
  );
  const tops = new Map<string, number>();
  let cursor = TOP;
  for (const id of ordered) {
    const desired = (desiredCenter.get(id) ?? cursor + CARD_H / 2) - CARD_H / 2;
    const at = Math.max(desired, cursor);
    tops.set(id, at);
    cursor = at + ROW;
  }
  return tops;
}

function route(edges: LineageLayoutEdge[], byId: Map<string, PlacedNode>): PlacedEdge[] {
  const groups = new Map<string, LineageLayoutEdge[]>();
  for (const edge of edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) continue;
    const key = `${source.layer}>${target.layer}`;
    const list = groups.get(key) ?? [];
    list.push(edge);
    groups.set(key, list);
  }
  const routed: PlacedEdge[] = [];
  for (const list of groups.values()) {
    const bySource = new Map<string, LineageLayoutEdge[]>();
    for (const edge of list) {
      const bundle = bySource.get(edge.source) ?? [];
      bundle.push(edge);
      bySource.set(edge.source, bundle);
    }
    const first = byId.get(list[0].source);
    const other = byId.get(list[0].target);
    if (!first || !other) continue;
    const forward = other.x >= first.x;
    const gapLeft = forward ? first.x + first.width : other.x + other.width;
    const gapRight = forward ? other.x : first.x;
    const span = Math.max(24, gapRight - gapLeft);
    const multi = [...bySource.entries()]
      .filter(([, bundle]) => bundle.length > 1)
      .sort((left, right) => (byId.get(left[0])?.y ?? 0) - (byId.get(right[0])?.y ?? 0));
    const trunks = new Map<string, number>();
    multi.forEach(([id], index) => {
      const step = multi.length === 1 ? span * 0.45 : 18 + (index * (span - 36)) / Math.max(multi.length - 1, 1);
      trunks.set(id, forward ? gapLeft + step : gapRight - step);
    });
    for (const [sourceId, bundle] of bySource) {
      const source = byId.get(sourceId);
      if (!source) continue;
      const sy = source.y + source.height / 2;
      const sx = forward ? source.x + source.width : source.x;
      const trunk = trunks.get(sourceId);
      for (const edge of bundle) {
        const target = byId.get(edge.target);
        if (!target) continue;
        const ty = target.y + target.height / 2;
        const tx = forward ? target.x : target.x + target.width;
        if (bundle.length === 1 && Math.abs(sy - ty) < 1.5) {
          routed.push({
            source: sourceId,
            target: target.id,
            trunk: "",
            points: [
              { x: sx, y: sy },
              { x: tx, y: sy },
            ],
          });
          continue;
        }
        const x = trunk ?? (sx + tx) / 2;
        routed.push({
          source: sourceId,
          target: target.id,
          trunk: String(Math.round(x)),
          points: [
            { x: sx, y: sy },
            { x, y: sy },
            { x, y: ty },
            { x: tx, y: ty },
          ],
        });
      }
    }
  }
  return routed;
}

export function edgePath(points: readonly { x: number; y: number }[]): string {
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${Math.round(point.x * 10) / 10} ${Math.round(point.y * 10) / 10}`)
    .join(" ");
}

export function lineageLayout(
  nodes: readonly LineageLayoutNode[],
  edges: readonly LineageLayoutEdge[],
  kpiOrder: readonly string[],
): LineageLayout {
  const known = new Map<string, LineageLayoutNode>();
  for (const node of nodes) {
    if (!(LAYERS as readonly string[]).includes(node.layer) || known.has(node.id)) continue;
    known.set(node.id, node);
  }
  const usable = edges.filter((edge) => known.has(edge.source) && known.has(edge.target) && edge.source !== edge.target);
  const byLayer = new Map<LineageLayer, string[]>(LAYERS.map((layer) => [layer, []]));
  for (const node of known.values()) byLayer.get(node.layer)?.push(node.id);

  const order = new Map(kpiOrder.map((id, index) => [id, index]));
  const silver = new Set(byLayer.get("silver"));
  const kpiSorted = groupKpis(byLayer.get("kpi") ?? [], usable, silver, order);
  const kpiCenters = new Map<string, number>();
  kpiSorted.forEach((id, index) => kpiCenters.set(id, TOP + index * ROW + CARD_H / 2));
  const tops: Record<LineageLayer, Map<string, number>> = {
    raw: new Map(),
    staging: new Map(),
    silver: new Map(),
    kpi: place(kpiSorted, kpiCenters),
  };
  const actualCenter = new Map<string, number>();
  for (const [id, top] of tops.kpi) actualCenter.set(id, top + CARD_H / 2);

  const align = (layer: LineageLayer, childLayer: LineageLayer, pick: (values: number[]) => number) => {
    const ids = byLayer.get(layer) ?? [];
    const childIds = new Set(byLayer.get(childLayer));
    const desired = new Map<string, number>();
    for (const id of ids) {
      const values = childrenOf(id, usable, childIds)
        .map((child) => actualCenter.get(child))
        .filter((value): value is number => value != null);
      desired.set(id, values.length ? pick(values) : TOP + CARD_H / 2);
    }
    const placed = place(ids, desired);
    for (const [id, top] of placed) actualCenter.set(id, top + CARD_H / 2);
    tops[layer] = placed;
  };
  align("silver", "kpi", mean);
  align("staging", "silver", median);
  align("raw", "staging", median);

  let cursor = MARGIN;
  const bands: PlacedBand[] = [];
  const cardX = new Map<LineageLayer, number>();
  const cardW = new Map<LineageLayer, number>();
  for (const layer of LAYERS) {
    const width = BAND_W[layer];
    bands.push({ layer, x: cursor, y: BAND_Y, width, height: 0 });
    cardX.set(layer, cursor + INSET);
    cardW.set(layer, width - INSET * 2);
    cursor += width + BAND_GAP;
  }
  const width = cursor - BAND_GAP + MARGIN;
  const placed: PlacedNode[] = [];
  for (const layer of LAYERS) {
    for (const id of byLayer.get(layer) ?? []) {
      const node = known.get(id);
      if (!node) continue;
      placed.push({
        id,
        layer,
        x: cardX.get(layer) ?? 0,
        y: tops[layer].get(id) ?? TOP,
        width: cardW.get(layer) ?? 160,
        height: CARD_H,
        status: node.status === "gap" ? "gap" : "built",
        model: node.model,
      });
    }
  }
  const bottom = placed.reduce((max, node) => Math.max(max, node.y + node.height), TOP + CARD_H);
  const hasGap = placed.some((node) => node.status === "gap");
  const noteY = hasGap ? bottom + 12 : null;
  const height = (noteY ?? bottom) + (hasGap ? 28 : 20);
  for (const band of bands) band.height = Math.max(height - BAND_Y - 8, ROW * 3);
  const bandBottom = bands.reduce((max, band) => Math.max(max, band.y + band.height), height);
  const byId = new Map(placed.map((node) => [node.id, node]));
  return { nodes: placed, edges: route(usable, byId), bands, width, height: bandBottom + 8, noteY };
}
