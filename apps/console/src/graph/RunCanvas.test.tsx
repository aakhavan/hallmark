import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Position } from "@xyflow/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Topology } from "../api/types";
import { copy } from "../copy";
import { fold } from "../run/fold";
import { drawEdge, edgeRole, pairKey, edgeVisuals } from "./edges";
import { laneLayout } from "./laneLayout";
import { LaneEdge } from "./LaneEdge";
import { RunCanvas } from "./RunCanvas";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const build = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/topology_build.json"), "utf8")) as Topology;
const ask = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/topology_ask.json"), "utf8")) as Topology;

afterEach(() => {
  vi.useRealTimers();
});

function renderProfile(options: { mode: "run" | "topology"; replay?: boolean; speed?: number; ts: string }) {
  const events = [{ type: "node_started", node: "profile", ts: options.ts, graph: "build" }];
  return render(
    <RunCanvas
      topology={build}
      view={fold(events)}
      events={events}
      mode={options.mode}
      follow={false}
      onFollow={() => {}}
      showFollow={false}
      listMode
      onListMode={() => {}}
      selectedId={null}
      onSelect={() => {}}
      replay={options.replay}
      speed={options.speed}
    />,
  );
}

describe("RunCanvas live elapsed", () => {
  it("running status line advances from Working… to Working… 2 s", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-21T18:00:00.000Z"));
    renderProfile({ mode: "run", ts: "2026-11-21T18:00:00.000Z" });
    expect(screen.getByText("Working…")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.getByText("Working… 2 s")).toBeInTheDocument();
  });

  it("scales replay elapsed by the replay speed", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-21T18:00:00.000Z"));
    renderProfile({ mode: "run", replay: true, speed: 4, ts: "2020-01-01T00:00:00.000Z" });
    expect(screen.getByText("Working…")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.getByText("Working… 8 s")).toBeInTheDocument();
  });

  it("keeps the live clock off in topology mode", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-21T18:00:00.000Z"));
    const spy = vi.spyOn(window, "setInterval");
    renderProfile({ mode: "topology", ts: "2026-11-21T18:00:00.000Z" });
    expect(screen.queryByText("Working…")).not.toBeInTheDocument();
    expect(spy.mock.calls.some((call) => call[1] === 1000)).toBe(false);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByText("Working… 2 s")).not.toBeInTheDocument();
    spy.mockRestore();
  });
});

function canvasProps(mode: "run" | "topology", events: { type: string; node?: string }[]) {
  return {
    topology: ask,
    view: fold(events),
    events,
    mode,
    follow: false,
    onFollow: () => {},
    showFollow: false,
    listMode: false,
    onListMode: () => {},
    selectedId: null,
    onSelect: () => {},
  };
}

function drawnEdges(
  topology: Topology,
  mode: "run" | "topology",
  allPaths: boolean,
  events: { type: string; node?: string }[],
) {
  const laid = laneLayout(topology);
  const visuals = edgeVisuals(events, null, laid.edges);
  return laid.edges.filter((edge) => {
    if (edge.kind === "self" || edge.points.length < 2) return false;
    const state = mode === "topology" ? "map" : (visuals.get(pairKey(edge.source, edge.target)) ?? "dim");
    return drawEdge(edgeRole(topology, edge), state, mode, allPaths);
  });
}

describe("run canvas edges", () => {
  it("untaken branch edges are hidden on run pages", () => {
    const quiet = drawnEdges(ask, "run", false, []);
    expect(quiet.length).toBeGreaterThan(0);
    expect(quiet.some((edge) => edgeRole(ask, edge) === "branch")).toBe(false);
    expect(quiet.some((edge) => edgeRole(ask, edge) === "main")).toBe(true);
    const walked = [
      { type: "node_started", node: "guard" },
      { type: "node_finished", node: "guard" },
      { type: "node_started", node: "record_trace" },
    ];
    const taken = drawnEdges(ask, "run", false, walked);
    expect(taken.some((edge) => edge.source === "guard" && edge.target === "record_trace")).toBe(true);

    render(<RunCanvas {...canvasProps("run", [])} />);
    expect(screen.getByRole("button", { name: copy.allPaths })).toHaveAttribute("aria-pressed", "false");
    expect(document.querySelector(".canvas-frame")).toHaveAttribute("data-drawn-edges", String(quiet.length));
  });

  it("all paths shows every edge", () => {
    const quiet = drawnEdges(ask, "run", false, []);
    const every = drawnEdges(ask, "run", true, []);
    expect(every.length).toBeGreaterThan(quiet.length);
    expect(every.some((edge) => edgeRole(ask, edge) === "branch")).toBe(true);
    render(<RunCanvas {...canvasProps("run", [])} />);
    const toggle = screen.getByRole("button", { name: copy.allPaths });
    const frame = document.querySelector(".canvas-frame");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(frame).toHaveAttribute("data-drawn-edges", String(quiet.length));
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(frame).toHaveAttribute("data-drawn-edges", String(every.length));
  });

  it("graph pages draw branch edges without the toggle", () => {
    render(<RunCanvas {...canvasProps("topology", [])} />);
    expect(screen.queryByRole("button", { name: copy.allPaths })).not.toBeInTheDocument();
    const every = drawnEdges(ask, "topology", false, []);
    expect(every.some((edge) => edgeRole(ask, edge) === "branch")).toBe(true);
    expect(document.querySelector(".canvas-frame")).toHaveAttribute("data-drawn-edges", String(every.length));
  });
});

describe("LaneEdge marks", () => {
  it("rendered edges carry role visual and target", () => {
    const { container } = render(
      <svg>
        <LaneEdge
          id="guard-record_trace"
          source="guard"
          target="record_trace"
          sourceX={0}
          sourceY={0}
          targetX={40}
          targetY={0}
          sourcePosition={Position.Right}
          targetPosition={Position.Left}
          data={{
            state: "dim",
            role: "branch",
            target: "record_trace",
            points: [
              { x: 0, y: 0 },
              { x: 40, y: 0 },
            ],
            caption: null,
          }}
        />
      </svg>,
    );
    const marked = container.querySelector("[data-edge-role]");
    expect(marked).toHaveAttribute("data-edge-role", "branch");
    expect(marked).toHaveAttribute("data-edge-visual", "dim");
    expect(marked).toHaveAttribute("data-edge-target", "record_trace");
  });
});
