import type { Topology, TopologyEdge, TopologyNode } from "../api/types";

export const CARD_W = 184;
export const CARD_H = 80;
export const V_GAP = 36;
export const LANE_GAP = 56;
export const SIDE_GAP = 40;

const PAD_X = 0;
const PAD_TOP = 44;
const PAD_BOTTOM = 48;
/* Left room for back-edge gutters. No matching right inset: the lane gaps hold those routes. */
const LEFT = 16;

/** Registry sentinels. They stay in the topology and the step list; the canvas does not draw them. */
export function shownOnCanvas(id: string): boolean {
  return id !== "start" && id !== "end";
}

export interface PlacedNode {
  id: string;
  group: string;
  x: number;
  y: number;
  width: number;
  height: number;
  role: "main" | "side";
  partner: string | null;
}

export interface LaneBand {
  group: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Left edge of the card column. Back-edge routes stay to the left of this. */
  cardsLeft: number;
}

export interface RoutePoint {
  x: number;
  y: number;
}

export type EdgeKind = "forward" | "back" | "pair" | "lane" | "skip" | "across" | "self";

export interface RoutedEdge {
  source: string;
  target: string;
  label: string;
  kind: EdgeKind;
  points: RoutePoint[];
  caption: { x: number; y: number; text: string } | null;
}

export interface LaneLayoutResult {
  nodes: PlacedNode[];
  lanes: LaneBand[];
  edges: RoutedEdge[];
  bounds: { x: number; y: number; width: number; height: number };
}

interface LaneDraft {
  group: string;
  x: number;
  width: number;
  cardsLeft: number;
  hasSide: boolean;
}

export function laneLayout(topology: Pick<Topology, "nodes" | "edges">): LaneLayoutResult {
  const nodes = topology.nodes
    .filter((node) => shownOnCanvas(node.id))
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  const visibleEdges = topology.edges.filter((edge) => shownOnCanvas(edge.source) && shownOnCanvas(edge.target));
  const orderOf = new Map(nodes.map((node) => [node.id, node.order]));
  const groups: string[] = [];
  for (const node of nodes) {
    if (!groups.includes(node.group)) groups.push(node.group);
  }
  const partners = sidePartners(topology);

  const placed: PlacedNode[] = [];
  const drafts: LaneDraft[] = [];
  let cursor = LEFT;
  for (const group of groups) {
    const members = nodes.filter((node) => node.group === group);
    const mains = members.filter((node) => !partners.has(node.id));
    const hasSide = members.some((node) => partners.has(node.id));
    const width = PAD_X + CARD_W + (hasSide ? SIDE_GAP + CARD_W : 0) + PAD_X;
    const cardsLeft = cursor + PAD_X;
    mains.forEach((node, index) => {
      placed.push({
        id: node.id,
        group,
        x: cardsLeft,
        y: PAD_TOP + index * (CARD_H + V_GAP),
        width: CARD_W,
        height: CARD_H,
        role: "main",
        partner: null,
      });
    });
    for (const node of members) {
      const partnerId = partners.get(node.id);
      if (!partnerId) continue;
      const partner = placed.find((item) => item.id === partnerId);
      if (!partner) continue;
      placed.push({
        id: node.id,
        group,
        x: cardsLeft + CARD_W + SIDE_GAP,
        y: partner.y,
        width: CARD_W,
        height: CARD_H,
        role: "side",
        partner: partnerId,
      });
    }
    drafts.push({ group, x: cursor, width, cardsLeft, hasSide });
    cursor += width + LANE_GAP;
  }

  const contentBottom = placed.reduce((max, node) => Math.max(max, node.y + node.height), PAD_TOP);
  const height = contentBottom + PAD_BOTTOM;
  const width = drafts.length === 0 ? LEFT : cursor - LANE_GAP;
  const lanes: LaneBand[] = drafts.map((draft) => ({
    group: draft.group,
    x: draft.x,
    y: 0,
    width: draft.width,
    height,
    cardsLeft: draft.cardsLeft,
  }));

  const byId = new Map(placed.map((node) => [node.id, node]));
  const laneByGroup = new Map(lanes.map((lane) => [lane.group, lane]));
  const gutterUse = new Map<string, number>();
  const slots = slotBook();
  const edges = visibleEdges.flatMap((edge) => {
    const routed = routeEdge(edge, byId, laneByGroup, lanes, partners, orderOf, gutterUse, placed, height, slots);
    return routed ? [routed] : [];
  });

  return {
    nodes: placed,
    lanes,
    edges,
    bounds: { x: 0, y: 0, width, height },
  };
}

/** Later node → the earlier node it sits beside. Lane placement and edge roles share this. */
export function sidePartners(topology: Pick<Topology, "nodes" | "edges">): Map<string, string> {
  const nodes = topology.nodes.filter((node) => shownOnCanvas(node.id));
  const edges = topology.edges.filter((edge) => shownOnCanvas(edge.source) && shownOnCanvas(edge.target));
  const groupOf = new Map(nodes.map((node) => [node.id, node.group]));
  return sidePartnerMap(nodes, edges, groupOf);
}

function sidePartnerMap(
  nodes: readonly TopologyNode[],
  edges: readonly TopologyEdge[],
  groupOf: Map<string, string>,
): Map<string, string> {
  const partners = new Map<string, string>();
  const outgoing = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.source === edge.target) continue;
    if (groupOf.get(edge.source) !== groupOf.get(edge.target)) continue;
    const list = outgoing.get(edge.source) ?? [];
    if (!list.includes(edge.target)) list.push(edge.target);
    outgoing.set(edge.source, list);
  }
  const order = new Map(nodes.map((node) => [node.id, node.order]));
  for (const [source, targets] of outgoing) {
    for (const target of targets) {
      const back = outgoing.get(target) ?? [];
      if (!back.includes(source)) continue;
      const sourceOrder = order.get(source) ?? 0;
      const targetOrder = order.get(target) ?? 0;
      const earlier = sourceOrder <= targetOrder ? source : target;
      const later = earlier === source ? target : source;
      if (partners.has(later)) continue;
      const others = (outgoing.get(earlier) ?? []).filter((id) => id !== later);
      if (others.length > 0) partners.set(later, earlier);
    }
  }
  return partners;
}

/**
 * Registry order, skipping side branches and detours that return while the path continues
 * (build `repair_silver`; ask `repair` and `clarify`).
 */
export function mainPathIds(topology: Pick<Topology, "nodes" | "edges">): string[] {
  const nodes = topology.nodes
    .filter((node) => shownOnCanvas(node.id))
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  const order = new Map(nodes.map((node) => [node.id, node.order]));
  const off = new Set(sidePartners(topology).keys());
  const outgoing = new Map<string, string[]>();
  for (const edge of topology.edges) {
    if (edge.source === edge.target) continue;
    if (!order.has(edge.source) || !order.has(edge.target)) continue;
    const list = outgoing.get(edge.source) ?? [];
    if (!list.includes(edge.target)) list.push(edge.target);
    outgoing.set(edge.source, list);
  }
  for (const edge of topology.edges) {
    const sourceOrder = order.get(edge.source);
    const targetOrder = order.get(edge.target);
    if (sourceOrder == null || targetOrder == null || sourceOrder <= targetOrder) continue;
    const continues = (outgoing.get(edge.target) ?? []).some((id) => {
      const next = order.get(id);
      return next != null && next > sourceOrder && id !== edge.source;
    });
    if (continues) off.add(edge.source);
  }
  return nodes.filter((node) => !off.has(node.id)).map((node) => node.id);
}

interface SlotBook {
  gaps: Map<string, Set<number>>;
  ports: Map<string, Set<number>>;
  buses: Map<string, Set<number>>;
}

function slotBook(): SlotBook {
  return { gaps: new Map(), ports: new Map(), buses: new Map() };
}

function cloneBook(slots: SlotBook): SlotBook {
  const copy = (map: Map<string, Set<number>>) => new Map([...map].map(([key, value]) => [key, new Set(value)]));
  return { gaps: copy(slots.gaps), ports: copy(slots.ports), buses: copy(slots.buses) };
}

function adoptBook(slots: SlotBook, trial: SlotBook): void {
  slots.gaps = trial.gaps;
  slots.ports = trial.ports;
  slots.buses = trial.buses;
}

function claimSlot(map: Map<string, Set<number>>, key: string, preferred: number): number {
  const used = map.get(key) ?? new Set<number>();
  map.set(key, used);
  let slot = preferred;
  while (used.has(slot)) slot += 1;
  used.add(slot);
  return slot;
}

const SPREAD = 8;

/** A drawn edge stays at most this far below the lowest card. */
export const EDGE_BELOW_CARD = 24;

function slotOffset(slot: number): number {
  if (slot === 0) return 0;
  return SPREAD * Math.ceil(slot / 2) * (slot % 2 === 1 ? 1 : -1);
}

/** Side port on a card. Slot 0 is the centre; later slots step off it so two edges never share a stub. */
function portY(node: PlacedNode, side: "left" | "right", preferred: number, slots: SlotBook): number {
  const slot = claimSlot(slots.ports, `${node.id}:${side}`, preferred);
  const y = midY(node) + slotOffset(slot);
  return Math.min(node.y + node.height - 6, Math.max(node.y + 6, y));
}

/** Vertical in a lane gap. Slot 0 stays on the trunk; every other edge steps off it. */
function shiftedGap(trunk: number, preferred: number, slots: SlotBook): number {
  const slot = claimSlot(slots.gaps, String(trunk), preferred);
  return trunk + slotOffset(slot);
}

function busY(height: number, slots: SlotBook): number {
  const cardBottom = height - PAD_BOTTOM;
  const slot = claimSlot(slots.buses, "bottom", 0);
  const step = 4;
  const room = Math.floor(EDGE_BELOW_CARD / step);
  const used = Math.min(slot, room);
  return cardBottom + EDGE_BELOW_CARD - used * step;
}

function isSpine(source: PlacedNode, target: PlacedNode, placed: PlacedNode[], lanes: LaneBand[]): boolean {
  if (source.group === target.group || source.role !== "main" || target.role !== "main") return false;
  const sourceLane = lanes.find((lane) => lane.group === source.group);
  const targetLane = lanes.find((lane) => lane.group === target.group);
  if (!sourceLane || !targetLane || !lanesAdjacent(sourceLane, targetLane, lanes)) return false;
  const first = placed
    .filter((node) => node.group === target.group && node.role === "main")
    .reduce((best, node) => (node.y < best.y ? node : best));
  return target.id === first.id;
}

function routeEdge(
  edge: TopologyEdge,
  byId: Map<string, PlacedNode>,
  laneByGroup: Map<string, LaneBand>,
  lanes: LaneBand[],
  partners: Map<string, string>,
  orderOf: Map<string, number>,
  gutterUse: Map<string, number>,
  placed: PlacedNode[],
  height: number,
  slots: SlotBook,
): RoutedEdge | null {
  const source = byId.get(edge.source);
  const target = byId.get(edge.target);
  if (!source || !target) return null;
  const sourceLane = laneByGroup.get(source.group);
  const targetLane = laneByGroup.get(target.group);
  if (!sourceLane || !targetLane) return null;
  const kind = edgeKind(source, target, partners, orderOf, placed);
  const preferred = isSpine(source, target, placed, lanes) ? 0 : 1;
  const trial = cloneBook(slots);
  let points = pointsFor(kind, source, target, sourceLane, targetLane, lanes, gutterUse, height, trial, preferred);
  if (!hitsAny(points, placed)) {
    adoptBook(slots, trial);
  } else {
    const channeled = cloneBook(slots);
    const channelPoints = channelRoute(source, target, sourceLane, targetLane, height, channeled);
    if (!hitsAny(channelPoints, placed)) {
      points = channelPoints;
      adoptBook(slots, channeled);
    } else {
      const outer = cloneBook(slots);
      points = outsideChannel(source, target, sourceLane, targetLane, height, outer, gutterUse);
      adoptBook(slots, outer);
    }
  }
  const caption = captionFor(kind, edge, source, target);
  return {
    source: edge.source,
    target: edge.target,
    label: edge.label,
    kind,
    points,
    caption,
  };
}

function edgeKind(
  source: PlacedNode,
  target: PlacedNode,
  partners: Map<string, string>,
  orderOf: Map<string, number>,
  placed: PlacedNode[],
): EdgeKind {
  if (source.id === target.id) return "self";
  if (source.group !== target.group) return "lane";
  const paired =
    partners.get(source.id) === target.id || partners.get(target.id) === source.id;
  if (paired) return "pair";
  if (source.x === target.x && blocked(source, target, placed)) {
    return (orderOf.get(target.id) ?? 0) < (orderOf.get(source.id) ?? 0) ? "back" : "skip";
  }
  if (source.x === target.x && target.y < source.y) return "back";
  if (source.x === target.x) return "forward";
  return "across";
}

function blocked(source: PlacedNode, target: PlacedNode, placed: PlacedNode[]): boolean {
  if (source.x !== target.x) return false;
  const upper = source.y <= target.y ? source : target;
  const lower = upper.id === source.id ? target : source;
  return placed.some(
    (node) =>
      node.id !== source.id &&
      node.id !== target.id &&
      node.x === source.x &&
      node.y >= upper.y + upper.height &&
      node.y < lower.y,
  );
}

function pointsFor(
  kind: EdgeKind,
  source: PlacedNode,
  target: PlacedNode,
  sourceLane: LaneBand,
  targetLane: LaneBand,
  lanes: LaneBand[],
  gutterUse: Map<string, number>,
  height: number,
  slots: SlotBook,
  preferred: number,
): RoutePoint[] {
  if (kind === "self") return selfLoop(source);
  if (kind === "pair") return pairPoints(source, target);
  if (kind === "forward") return [bottomCenter(source), topCenter(target)];
  if (kind === "back" || kind === "skip") return gutterRoute(source, target, sourceLane, gutterUse, slots);
  if (kind === "across") return columnGap(source, target, slots);
  if (lanesAdjacent(sourceLane, targetLane, lanes)) return laneGap(source, target, sourceLane, targetLane, slots, preferred);
  return channelRoute(source, target, sourceLane, targetLane, height, slots);
}

function lanesAdjacent(source: LaneBand, target: LaneBand, lanes: LaneBand[]): boolean {
  const ordered = [...lanes].sort((left, right) => left.x - right.x);
  const sourceIndex = ordered.findIndex((lane) => lane.group === source.group);
  const targetIndex = ordered.findIndex((lane) => lane.group === target.group);
  return Math.abs(sourceIndex - targetIndex) === 1;
}

function selfLoop(node: PlacedNode): RoutePoint[] {
  const right = node.role === "side";
  const edgeX = right ? node.x + node.width : node.x;
  const gutter = right ? edgeX + 16 : edgeX - 16;
  const upper = node.y + Math.round(CARD_H / 3);
  const lower = node.y + Math.round((CARD_H * 2) / 3);
  return [
    { x: edgeX, y: upper },
    { x: gutter, y: upper },
    { x: gutter, y: lower },
    { x: edgeX, y: lower },
  ];
}

function pairPoints(source: PlacedNode, target: PlacedNode): RoutePoint[] {
  const left = source.x <= target.x ? source : target;
  const right = left.id === source.id ? target : source;
  const forward = source.id === left.id;
  const y = source.y + (forward ? Math.round(CARD_H / 3) : Math.round((CARD_H * 2) / 3));
  if (forward) {
    return [
      { x: left.x + left.width, y },
      { x: right.x, y },
    ];
  }
  return [
    { x: right.x, y },
    { x: left.x + left.width, y },
  ];
}

function gutterRoute(
  source: PlacedNode,
  target: PlacedNode,
  lane: LaneBand,
  gutterUse: Map<string, number>,
  slots: SlotBook,
): RoutePoint[] {
  const used = gutterUse.get(lane.group) ?? 0;
  gutterUse.set(lane.group, used + 1);
  const gutter = lane.cardsLeft - 8 - used * 4;
  const sourceY = portY(source, "left", 0, slots);
  const targetY = portY(target, "left", 0, slots);
  return [
    { x: source.x, y: sourceY },
    { x: gutter, y: sourceY },
    { x: gutter, y: targetY },
    { x: target.x, y: targetY },
  ];
}

function columnGap(source: PlacedNode, target: PlacedNode, slots: SlotBook): RoutePoint[] {
  const left = source.x <= target.x ? source : target;
  const trunk = left.x + left.width + SIDE_GAP / 2;
  const x = shiftedGap(trunk, 1, slots);
  const sourceSide = source.x <= target.x ? "right" : "left";
  const targetSide = source.x <= target.x ? "left" : "right";
  const sourceY = portY(source, sourceSide, 1, slots);
  const targetY = portY(target, targetSide, 1, slots);
  const sourceExit = source.x <= target.x ? source.x + source.width : source.x;
  const targetEnter = source.x <= target.x ? target.x : target.x + target.width;
  return [
    { x: sourceExit, y: sourceY },
    { x, y: sourceY },
    { x, y: targetY },
    { x: targetEnter, y: targetY },
  ];
}

function laneGap(
  source: PlacedNode,
  target: PlacedNode,
  sourceLane: LaneBand,
  targetLane: LaneBand,
  slots: SlotBook,
  preferred: number,
): RoutePoint[] {
  const forward = targetLane.x > sourceLane.x;
  const trunk = forward ? sourceLane.x + sourceLane.width + LANE_GAP / 2 : sourceLane.x - LANE_GAP / 2;
  const x = shiftedGap(trunk, preferred, slots);
  const sourceSide = forward ? "right" : "left";
  const targetSide = forward ? "left" : "right";
  const sourceY = portY(source, sourceSide, preferred, slots);
  const targetY = portY(target, targetSide, preferred, slots);
  const sourceExit = forward ? source.x + source.width : source.x;
  const targetEnter = forward ? target.x : target.x + target.width;
  return [
    { x: sourceExit, y: sourceY },
    { x, y: sourceY },
    { x, y: targetY },
    { x: targetEnter, y: targetY },
  ];
}

function outsideChannel(
  source: PlacedNode,
  target: PlacedNode,
  sourceLane: LaneBand,
  targetLane: LaneBand,
  height: number,
  slots: SlotBook,
  gutterUse: Map<string, number>,
): RoutePoint[] {
  const forward = targetLane.x >= sourceLane.x;
  const used = gutterUse.get(sourceLane.group) ?? 0;
  gutterUse.set(sourceLane.group, used + 1);
  const gutter = sourceLane.cardsLeft - 8 - used * 4;
  const trunk = forward ? targetLane.x - LANE_GAP / 2 : targetLane.x + targetLane.width + LANE_GAP / 2;
  const x = shiftedGap(trunk, 1, slots);
  const channelY = busY(height, slots);
  const sourceY = portY(source, "left", 1, slots);
  const targetSide = forward ? "left" : "right";
  const targetY = portY(target, targetSide, 1, slots);
  const targetEnter = forward ? target.x : target.x + target.width;
  return [
    { x: source.x, y: sourceY },
    { x: gutter, y: sourceY },
    { x: gutter, y: channelY },
    { x, y: channelY },
    { x, y: targetY },
    { x: targetEnter, y: targetY },
  ];
}

function hitsAny(points: RoutePoint[], cards: readonly PlacedNode[]): boolean {
  for (let index = 0; index < points.length - 1; index += 1) {
    for (const card of cards) {
      if (segmentHitsCard(points[index], points[index + 1], card)) return true;
    }
  }
  return false;
}

function segmentHitsCard(start: RoutePoint, end: RoutePoint, card: PlacedNode): boolean {
  const inset = 1;
  if (start.x === end.x) {
    const x = start.x;
    if (x <= card.x + inset || x >= card.x + card.width - inset) return false;
    const y1 = Math.min(start.y, end.y);
    const y2 = Math.max(start.y, end.y);
    return Math.min(y2, card.y + card.height) - Math.max(y1, card.y) > inset;
  }
  if (start.y === end.y) {
    const y = start.y;
    if (y <= card.y + inset || y >= card.y + card.height - inset) return false;
    const x1 = Math.min(start.x, end.x);
    const x2 = Math.max(start.x, end.x);
    return Math.min(x2, card.x + card.width) - Math.max(x1, card.x) > inset;
  }
  return false;
}

function channelRoute(
  source: PlacedNode,
  target: PlacedNode,
  sourceLane: LaneBand,
  targetLane: LaneBand,
  height: number,
  slots: SlotBook,
): RoutePoint[] {
  const forward = targetLane.x >= sourceLane.x;
  const trunkA = forward ? sourceLane.x + sourceLane.width + LANE_GAP / 2 : sourceLane.x - LANE_GAP / 2;
  const trunkB = forward ? targetLane.x - LANE_GAP / 2 : targetLane.x + targetLane.width + LANE_GAP / 2;
  const gapA = shiftedGap(trunkA, 1, slots);
  const gapB = shiftedGap(trunkB, 1, slots);
  const channelY = busY(height, slots);
  const sourceSide = forward ? "right" : "left";
  const targetSide = forward ? "left" : "right";
  const sourceY = portY(source, sourceSide, 1, slots);
  const targetY = portY(target, targetSide, 1, slots);
  const sourceExit = forward ? source.x + source.width : source.x;
  const targetEnter = forward ? target.x : target.x + target.width;
  return [
    { x: sourceExit, y: sourceY },
    { x: gapA, y: sourceY },
    { x: gapA, y: channelY },
    { x: gapB, y: channelY },
    { x: gapB, y: targetY },
    { x: targetEnter, y: targetY },
  ];
}

function captionFor(
  kind: EdgeKind,
  edge: TopologyEdge,
  source: PlacedNode,
  target: PlacedNode,
): { x: number; y: number; text: string } | null {
  if (!edge.label) return null;
  if (kind === "pair" && source.role === "main" && target.role === "side") {
    return { x: target.x, y: target.y + target.height + 8, text: edge.label };
  }
  if (kind === "forward" && edge.label.length <= 10) {
    return {
      x: source.x + source.width / 2 + 16,
      y: source.y + source.height + V_GAP / 2,
      text: edge.label,
    };
  }
  return null;
}

function midY(node: PlacedNode): number {
  return node.y + node.height / 2;
}

function bottomCenter(node: PlacedNode): RoutePoint {
  return { x: node.x + node.width / 2, y: node.y + node.height };
}

function topCenter(node: PlacedNode): RoutePoint {
  return { x: node.x + node.width / 2, y: node.y };
}

/** Orthogonal path with a small corner radius, in flow coordinates. */
export function orthogonalPath(points: readonly RoutePoint[], radius = 8): string {
  if (points.length < 2) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const prev = points[index - 1];
    const current = points[index];
    const next = points[index + 1];
    const dx1 = Math.sign(current.x - prev.x);
    const dy1 = Math.sign(current.y - prev.y);
    const dx2 = Math.sign(next.x - current.x);
    const dy2 = Math.sign(next.y - current.y);
    const len1 = Math.abs(current.x - prev.x) + Math.abs(current.y - prev.y);
    const len2 = Math.abs(next.x - current.x) + Math.abs(next.y - current.y);
    const rad = Math.min(radius, len1 / 2, len2 / 2);
    const x1 = current.x - dx1 * rad;
    const y1 = current.y - dy1 * rad;
    const x2 = current.x + dx2 * rad;
    const y2 = current.y + dy2 * rad;
    path += ` L ${x1} ${y1} Q ${current.x} ${current.y} ${x2} ${y2}`;
  }
  const last = points[points.length - 1];
  path += ` L ${last.x} ${last.y}`;
  return path;
}
