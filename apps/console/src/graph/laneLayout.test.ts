import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getViewportForBounds } from "@xyflow/react";
import { describe, expect, it } from "vitest";
import type { Topology } from "../api/types";
import { compareEdgePaint, edgeRole, pairKey, edgeVisuals, type EdgeVisual } from "./edges";
import { CANVAS_FLOOR, CANVAS_PAD, FIT_PADDING, MAX_ZOOM, MIN_ZOOM, canvasPanelHeight, canvasStageHeight, canvasStageWidth, fittedViewport, fittedZoom, followViewport } from "./followViewport";
import { CARD_H, CARD_W, EDGE_BELOW_CARD, LANE_GAP, SIDE_GAP, V_GAP, laneLayout, mainPathIds, sidePartners, type PlacedNode, type RoutePoint } from "./laneLayout";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const build = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/topology_build.json"), "utf8")) as Topology;
const ask = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/topology_ask.json"), "utf8")) as Topology;

function overlaps(left: PlacedNode, right: PlacedNode): boolean {
  return left.x < right.x + right.width && left.x + left.width > right.x && left.y < right.y + right.height && left.y + left.height > right.y;
}

function collinearOverlap(a0: RoutePoint, a1: RoutePoint, b0: RoutePoint, b1: RoutePoint): number {
  const eps = 0.5;
  const aVert = Math.abs(a0.x - a1.x) < eps;
  const bVert = Math.abs(b0.x - b1.x) < eps;
  const aHorz = Math.abs(a0.y - a1.y) < eps;
  const bHorz = Math.abs(b0.y - b1.y) < eps;
  if (aVert && bVert && Math.abs(a0.x - b0.x) < eps) {
    return Math.min(Math.max(a0.y, a1.y), Math.max(b0.y, b1.y)) - Math.max(Math.min(a0.y, a1.y), Math.min(b0.y, b1.y));
  }
  if (aHorz && bHorz && Math.abs(a0.y - b0.y) < eps) {
    return Math.min(Math.max(a0.x, a1.x), Math.max(b0.x, b1.x)) - Math.max(Math.min(a0.x, a1.x), Math.min(b0.x, b1.x));
  }
  return 0;
}

function segmentHits(start: RoutePoint, end: RoutePoint, card: PlacedNode): boolean {
  const inset = 1;
  if (start.x === end.x) {
    if (start.x <= card.x + inset || start.x >= card.x + card.width - inset) return false;
    const y1 = Math.min(start.y, end.y);
    const y2 = Math.max(start.y, end.y);
    return Math.min(y2, card.y + card.height) - Math.max(y1, card.y) > inset;
  }
  if (start.y === end.y) {
    if (start.y <= card.y + inset || start.y >= card.y + card.height - inset) return false;
    const x1 = Math.min(start.x, end.x);
    const x2 = Math.max(start.x, end.x);
    return Math.min(x2, card.x + card.width) - Math.max(x1, card.x) > inset;
  }
  return false;
}

describe("lane layout", () => {
  it("lane layout groups nodes by registry group", () => {
    const laid = laneLayout(build);
    expect(laid.lanes.map((lane) => lane.group)).toEqual(["design", "silver", "gold"]);
    for (let index = 1; index < laid.lanes.length; index += 1) {
      const previous = laid.lanes[index - 1];
      expect(laid.lanes[index].x).toBeGreaterThan(previous.x + previous.width);
    }
    for (const lane of laid.lanes) {
      const members = laid.nodes.filter((node) => node.group === lane.group);
      expect(members.length).toBeGreaterThan(0);
      for (const node of members) {
        expect(node.x).toBeGreaterThanOrEqual(lane.cardsLeft);
        expect(node.x + node.width).toBeLessThanOrEqual(lane.x + lane.width);
      }
    }
    const profile = laid.nodes.find((node) => node.id === "profile");
    const compare = laid.nodes.find((node) => node.id === "compare");
    expect(profile && compare).toBeTruthy();
    expect(compare!.x).toBe(profile!.x);
    expect(compare!.y - (profile!.y + profile!.height)).toBe(V_GAP);
    const design = laid.nodes.filter((node) => node.group === "design").sort((left, right) => left.y - right.y || left.x - right.x);
    const gold = laid.nodes.filter((node) => node.group === "gold").sort((left, right) => left.y - right.y || left.x - right.x);
    expect(design[0]?.id).toBe("profile");
    expect(gold[gold.length - 1]?.id).toBe("summarise");
    expect(laid.nodes.some((node) => node.id === "start" || node.id === "end")).toBe(false);
    expect(laid.edges.some((edge) => edge.source === "start" || edge.target === "start" || edge.source === "end" || edge.target === "end")).toBe(false);

    const asked = laneLayout(ask);
    expect(asked.lanes.map((lane) => lane.group)).toEqual(["understand", "sql", "answer"]);
    const understand = asked.nodes.filter((node) => node.group === "understand").sort((left, right) => left.y - right.y || left.x - right.x);
    const answer = asked.nodes.filter((node) => node.group === "answer").sort((left, right) => left.y - right.y || left.x - right.x);
    expect(understand[0]?.id).toBe("guard");
    expect(answer[answer.length - 1]?.id).toBe("record_trace");
    expect(asked.nodes.some((node) => node.id === "start" || node.id === "end")).toBe(false);
  });

  it("lane layout places side branches beside their loop partner", () => {
    const laid = laneLayout(build);
    const dbt = laid.nodes.find((node) => node.id === "dbt_build_silver");
    const repair = laid.nodes.find((node) => node.id === "repair_silver");
    expect(dbt && repair).toBeTruthy();
    expect(repair!.y).toBe(dbt!.y);
    expect(repair!.x - (dbt!.x + dbt!.width)).toBe(SIDE_GAP);
    expect(repair!.role).toBe("side");

    const asked = laneLayout(ask);
    const validate = asked.nodes.find((node) => node.id === "validate");
    const sqlRepair = asked.nodes.find((node) => node.id === "repair");
    const plan = asked.nodes.find((node) => node.id === "plan");
    const clarify = asked.nodes.find((node) => node.id === "clarify");
    expect(validate && sqlRepair && plan && clarify).toBeTruthy();
    expect(sqlRepair!.y).toBe(validate!.y);
    expect(sqlRepair!.x).toBeGreaterThan(validate!.x + validate!.width);
    expect(clarify!.x).toBe(plan!.x);
    expect(clarify!.y - (plan!.y + CARD_H)).toBe(V_GAP);
    expect(clarify!.role).toBe("main");
  });

  it("card height is 80", () => {
    expect(CARD_H).toBe(80);
    expect(CARD_W).toBe(184);
    expect(V_GAP).toBe(36);
    expect(LANE_GAP).toBe(56);
    expect(SIDE_GAP).toBe(40);
    for (const topology of [build, ask]) {
      for (const node of laneLayout(topology).nodes) {
        expect(node.height).toBe(80);
        expect(node.width).toBe(184);
      }
    }
  });

  it("lane layout has no overlapping cards", () => {
    for (const topology of [build, ask]) {
      const laid = laneLayout(topology);
      const drawn = topology.nodes.filter((node) => node.id !== "start" && node.id !== "end");
      expect(laid.nodes.length).toBe(drawn.length);
      for (const node of laid.nodes) {
        expect(node.width).toBe(CARD_W);
        expect(node.height).toBe(CARD_H);
      }
      for (let left = 0; left < laid.nodes.length; left += 1) {
        for (let right = left + 1; right < laid.nodes.length; right += 1) {
          expect(overlaps(laid.nodes[left], laid.nodes[right])).toBe(false);
        }
      }
    }
  });

  it("back edges route outside the lane", () => {
    const laid = laneLayout(build);
    const back = laid.edges.find((edge) => edge.source === "validate" && edge.target === "propose");
    const lane = laid.lanes.find((item) => item.group === "design");
    expect(back && lane).toBeTruthy();
    expect(back!.kind).toBe("back");
    expect(back!.points.some((point) => point.x < lane!.cardsLeft)).toBe(true);
    for (const edge of laid.edges) {
      for (let index = 0; index < edge.points.length - 1; index += 1) {
        for (const card of laid.nodes) {
          expect(segmentHits(edge.points[index], edge.points[index + 1], card), `${edge.source}->${edge.target}`).toBe(false);
        }
      }
    }
    const asked = laneLayout(ask);
    for (const edge of asked.edges) {
      for (let index = 0; index < edge.points.length - 1; index += 1) {
        for (const card of asked.nodes) {
          expect(segmentHits(edge.points[index], edge.points[index + 1], card), `${edge.source}->${edge.target}`).toBe(false);
        }
      }
    }
  });

  it("no two edges of different states share a collinear overlapping segment", () => {
    const walk = (nodes: string[], running: string) => {
      const events: { type: string; node: string }[] = [];
      for (const node of nodes) {
        events.push({ type: "node_started", node });
        if (node !== running) events.push({ type: "node_finished", node });
      }
      return events;
    };
    const snapshots: { topology: Topology; events: { type: string; node: string }[]; current: string }[] = [
      { topology: ask, current: "draft_sql", events: walk(["guard", "retrieve_context", "plan", "draft_sql"], "draft_sql") },
      { topology: ask, current: "record_trace", events: walk(["guard", "record_trace"], "record_trace") },
      {
        topology: ask,
        current: "record_trace",
        events: walk(["guard", "retrieve_context", "plan", "draft_sql", "validate", "dry_run", "execute", "answer", "record_trace"], "record_trace"),
      },
      {
        topology: build,
        current: "validate",
        events: walk(["profile", "compare", "propose", "validate", "propose", "validate"], "validate"),
      },
      { topology: build, current: "write_silver", events: walk(["profile", "compare", "propose", "validate", "write_report", "design_gate", "record_decisions", "write_silver"], "write_silver") },
    ];
    for (const snapshot of snapshots) {
      const laid = laneLayout(snapshot.topology);
      const visuals = edgeVisuals(snapshot.events, snapshot.current, laid.edges);
      for (let left = 0; left < laid.edges.length; left += 1) {
        for (let right = left + 1; right < laid.edges.length; right += 1) {
          const a = laid.edges[left];
          const b = laid.edges[right];
          const stateA = visuals.get(pairKey(a.source, a.target)) ?? "dim";
          const stateB = visuals.get(pairKey(b.source, b.target)) ?? "dim";
          if (stateA === stateB) continue;
          for (let ia = 0; ia < a.points.length - 1; ia += 1) {
            for (let ib = 0; ib < b.points.length - 1; ib += 1) {
              const overlap = collinearOverlap(a.points[ia], a.points[ia + 1], b.points[ib], b.points[ib + 1]);
              expect(overlap, `${snapshot.current} ${a.source}->${a.target} (${stateA}) overlaps ${b.source}->${b.target} (${stateB})`).toBeLessThanOrEqual(0.5);
            }
          }
        }
      }
    }
  });

  it("edge states follow the run", () => {
    const laid = laneLayout(build);
    const events = [
      { type: "node_started", node: "profile" },
      { type: "node_finished", node: "profile" },
      { type: "node_started", node: "compare" },
      { type: "node_finished", node: "compare" },
      { type: "node_started", node: "propose" },
      { type: "node_finished", node: "propose" },
      { type: "node_started", node: "validate" },
      { type: "node_finished", node: "validate" },
      { type: "node_started", node: "propose" },
      { type: "node_finished", node: "propose" },
      { type: "node_started", node: "validate" },
    ];
    const visuals = edgeVisuals(events, "validate", laid.edges);
    expect(visuals.get(pairKey("profile", "compare"))).toBe("traversed");
    expect(visuals.get(pairKey("validate", "propose"))).toBe("loop");
    expect(visuals.get(pairKey("propose", "validate"))).toBe("active");
    expect(visuals.get(pairKey("write_gold", "dbt_build_gold"))).toBe("dim");
    const states: EdgeVisual[] = ["active", "dim", "loop", "traversed"];
    expect([...states].sort(compareEdgePaint)).toEqual(["dim", "traversed", "loop", "active"]);
  });

  it("follow live never zooms in", () => {
    const graph = { x: 0, y: 0, width: 900, height: 700 };
    const frame = { width: 400, height: 300 };
    const node = { x: 700, y: 560, width: CARD_W, height: CARD_H };
    const zoomedIn = { x: -200, y: -80, zoom: 1.4 };
    const next = followViewport(zoomedIn, node, graph, frame);
    expect(next.zoom).toBeLessThan(zoomedIn.zoom);
    const fitted = getViewportForBounds(graph, frame.width, frame.height, MIN_ZOOM, MAX_ZOOM, FIT_PADDING);
    expect(next.zoom).toBeCloseTo(fitted.zoom);
    expect(next.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    const held = followViewport(fitted, node, graph, frame);
    expect(held.zoom).toBeLessThanOrEqual(fitted.zoom);
    expect(held.zoom).toBeCloseTo(fitted.zoom);
  });

  it("record decisions sits in the silver lane", () => {
    const laid = laneLayout(build);
    const record = laid.nodes.find((node) => node.id === "record_decisions");
    const silver = laid.lanes.find((lane) => lane.group === "silver");
    const design = laid.nodes.filter((node) => node.group === "design");
    expect(record?.group).toBe("silver");
    expect(silver).toBeTruthy();
    expect(record!.x).toBeGreaterThanOrEqual(silver!.x);
    expect(record!.x + record!.width).toBeLessThanOrEqual(silver!.x + silver!.width);
    expect(design).toHaveLength(6);
    expect(design.some((node) => node.id === "record_decisions")).toBe(false);
    expect(design[0]?.id).toBe("profile");
    const silverNodes = laid.nodes.filter((node) => node.group === "silver").sort((left, right) => left.y - right.y || left.x - right.x);
    expect(silverNodes[0]?.id).toBe("record_decisions");
  });

  it("canvas height follows the graph and the zoom", () => {
    expect(CANVAS_FLOOR).toBe(420);
    expect(canvasPanelHeight(100, 1, 40)).toBe(CANVAS_FLOOR);
    expect(canvasPanelHeight(800, 1, 40)).toBe(Math.ceil(800) + CANVAS_PAD * 2 + 40);
    expect(canvasPanelHeight(800, 0.85, 40)).toBe(Math.ceil(800 * 0.85) + CANVAS_PAD * 2 + 40);
    const toolbar = 55;
    for (const topology of [build, ask]) {
      const laid = laneLayout(topology);
      const width = canvasStageWidth(1440);
      const zoom = fittedZoom(laid.bounds.width, width);
      expect(zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
      expect(zoom).toBeLessThanOrEqual(1);
      const height = canvasPanelHeight(laid.bounds.height, zoom, toolbar);
      expect(height).toBe(Math.max(CANVAS_FLOOR, Math.ceil(laid.bounds.height * zoom) + CANVAS_PAD * 2 + toolbar));
      expect(canvasStageHeight(laid.bounds.height, zoom, toolbar)).toBe(height - toolbar);
      const fitted = fittedViewport(laid.bounds, { width, height: height - toolbar });
      expect(fitted.y).toBeCloseTo(CANVAS_PAD - laid.bounds.y * fitted.zoom);
      const centred = (width - laid.bounds.width * fitted.zoom) / 2 - laid.bounds.x * fitted.zoom;
      expect(fitted.x).toBeCloseTo(centred);
    }
  });

  it("fit view never goes below 0.85", () => {
    expect(MIN_ZOOM).toBe(0.85);
    const cramped = followViewport(
      { x: 0, y: 0, zoom: 1.2 },
      { x: 10, y: 10, width: CARD_W, height: CARD_H },
      { x: 0, y: 0, width: 5000, height: 5000 },
      { width: 320, height: 240 },
    );
    expect(cramped.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    expect(cramped.zoom).toBeLessThan(1.2);

    const width = canvasStageWidth(1440);
    for (const [name, topology] of [["build", build], ["ask", ask]] as const) {
      const laid = laneLayout(topology);
      const zoom = fittedZoom(laid.bounds.width, width);
      const stage = canvasStageHeight(laid.bounds.height, zoom, 55);
      const fitted = fittedViewport(laid.bounds, { width, height: stage });
      expect(fitted.zoom, name).toBeGreaterThanOrEqual(MIN_ZOOM);
      expect(fitted.y, name).toBeCloseTo(CANVAS_PAD);
    }
  });

  it("edge roles split main loop and branch", () => {
    expect(mainPathIds(build)).toEqual([
      "profile",
      "compare",
      "propose",
      "validate",
      "write_report",
      "design_gate",
      "record_decisions",
      "write_silver",
      "dbt_build_silver",
      "silver_done",
      "write_gold",
      "dbt_build_gold",
      "summarise",
    ]);
    expect(mainPathIds(ask)).toEqual([
      "guard",
      "retrieve_context",
      "plan",
      "draft_sql",
      "validate",
      "dry_run",
      "execute",
      "answer",
      "record_trace",
    ]);
    for (const topology of [build, ask]) {
      const laid = laneLayout(topology);
      const partners = sidePartners(topology);
      for (const node of laid.nodes) {
        expect(partners.has(node.id), node.id).toBe(node.role === "side");
      }
      const lowest = laid.nodes.reduce((max, node) => Math.max(max, node.y + node.height), 0);
      const seen = new Set<string>();
      for (const edge of topology.edges) {
        const role = edgeRole(topology, edge);
        expect(["main", "loop", "branch"]).toContain(role);
        seen.add(role);
      }
      expect(seen).toEqual(new Set(["main", "loop", "branch"]));
      for (const edge of laid.edges) {
        for (const point of edge.points) {
          expect(point.y, `${edge.source}->${edge.target}`).toBeLessThanOrEqual(lowest + EDGE_BELOW_CARD);
        }
      }
    }
    expect(edgeRole(build, { source: "profile", target: "compare" })).toBe("main");
    expect(edgeRole(build, { source: "dbt_build_silver", target: "repair_silver" })).toBe("loop");
    expect(edgeRole(build, { source: "repair_silver", target: "dbt_build_silver" })).toBe("loop");
    expect(edgeRole(build, { source: "validate", target: "propose" })).toBe("branch");
    expect(edgeRole(build, { source: "write_silver", target: "silver_done" })).toBe("branch");
    expect(edgeRole(ask, { source: "plan", target: "draft_sql" })).toBe("main");
    expect(edgeRole(ask, { source: "validate", target: "repair" })).toBe("loop");
    expect(edgeRole(ask, { source: "plan", target: "clarify" })).toBe("branch");
    expect(edgeRole(ask, { source: "guard", target: "record_trace" })).toBe("branch");
    expect(edgeRole(ask, { source: "clarify", target: "plan" })).toBe("branch");
  });
});
