import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NodeProps } from "@xyflow/react";
import "../styles.css";
import type { Kind, Topology } from "../api/types";
import { HallmarkCard, HallmarkNode, type HallmarkFlowNode } from "./HallmarkNode";
import type { HallmarkData } from "./nodeState";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const buildTopology = JSON.parse(readFileSync(resolve(repoRoot, "tests/fixtures/console/topology_build.json"), "utf8")) as Topology;
const askTopology = JSON.parse(readFileSync(resolve(repoRoot, "tests/fixtures/console/topology_ask.json"), "utf8")) as Topology;

vi.mock("@xyflow/react", () => ({
  Handle: () => null,
  Position: { Left: "left", Right: "right", Top: "top", Bottom: "bottom" },
}));

function data(overrides: Partial<HallmarkData>): HallmarkData {
  return {
    label: "Profile",
    kind: "io",
    description: "Reads the raw schema: table, column and PII counts.",
    group: "design",
    state: "pending",
    attempts: 1,
    durationMs: 0,
    summary: null,
    errorCode: null,
    pauseStatus: null,
    mode: "run",
    nodeId: "profile",
    graph: "build",
    ...overrides,
  };
}

function svgMarkup(graph: string, nodeId: string, kind: Kind | string) {
  const { container, unmount } = render(
    <HallmarkCard data={data({ graph, nodeId, kind: kind as Kind, label: nodeId })} selected={false} />,
  );
  const html = container.querySelector("svg")?.innerHTML ?? "";
  unmount();
  return html;
}

function renderNode(overrides: Partial<HallmarkData>) {
  const props = { data: data(overrides) } as NodeProps<HallmarkFlowNode>;
  return render(<HallmarkNode {...props} />);
}

describe("HallmarkNode states", () => {
  it("renders pending", () => {
    const { container } = renderNode({ state: "pending", attempts: 0 });
    expect(container.querySelector(".node-pending")).toBeTruthy();
    expect(screen.getByText("Not started")).toBeInTheDocument();
  });

  it("renders running", () => {
    const { container } = renderNode({ state: "running" });
    expect(container.querySelector(".node-running")).toBeTruthy();
    expect(screen.getByText("Working…")).toBeInTheDocument();
  });

  it("renders done", () => {
    const { container } = renderNode({ state: "done", summary: "2 tables", durationMs: 40 });
    expect(container.querySelector(".node-done")).toBeTruthy();
    expect(screen.getByText("2 tables · 40 ms")).toBeInTheDocument();
  });

  it("renders failed", () => {
    const { container } = renderNode({ state: "failed", errorCode: "ValueError" });
    expect(container.querySelector(".node-failed")).toBeTruthy();
    expect(screen.getByText("ValueError")).toBeInTheDocument();
  });

  it("renders paused for approval", () => {
    const { container } = renderNode({ state: "paused", pauseStatus: "awaiting_approval" });
    expect(container.querySelector(".node-paused")).toBeTruthy();
    expect(screen.getByText("Waiting for approval")).toBeInTheDocument();
  });

  it("renders paused for an answer", () => {
    const { container } = renderNode({ state: "paused", pauseStatus: "awaiting_clarification" });
    expect(container.querySelector(".node-paused")).toBeTruthy();
    expect(screen.getByText("Waiting for an answer")).toBeInTheDocument();
  });

  it("renders skipped", () => {
    const { container } = renderNode({ state: "skipped", attempts: 0 });
    expect(container.querySelector(".node-skipped")).toBeTruthy();
    expect(screen.getByText("Skipped")).toBeInTheDocument();
  });

  it("renders planned", () => {
    const { container } = renderNode({ state: "planned", mode: "topology", attempts: 0 });
    expect(container.querySelector(".node-planned")).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
  });

  it("renders the attempt badge", () => {
    renderNode({ state: "done", attempts: 2, summary: "repair 2" });
    expect(screen.getByText("×2")).toBeInTheDocument();
  });

  it("node card truncates long status", () => {
    const summary = "int_order_lines repaired after a long failure that cannot fit on the card";
    const { container } = renderNode({ state: "done", summary, durationMs: 84000 });
    const status = container.querySelector(".node-status");
    expect(status).toBeTruthy();
    expect(status?.textContent).toContain(summary);
    expect(status?.textContent).toContain("·");
    expect(container.querySelector(".node")?.getAttribute("title")).toContain(summary);
    expect(getComputedStyle(status as Element).overflow).toBe("hidden");
  });

  it("card height is 80", () => {
    const { container } = renderNode({});
    const card = container.querySelector(".node");
    expect(card).toBeTruthy();
    expect(getComputedStyle(card as Element).height).toBe("80px");
    expect(getComputedStyle(card as Element).width).toBe("184px");
  });

  it("status line wraps to two lines", () => {
    const summary = "int_order_lines repaired after a long failure that cannot fit on the card";
    const { container } = renderNode({ state: "done", summary, durationMs: 84000 });
    const status = container.querySelector(".node-status") as HTMLElement | null;
    const label = container.querySelector(".node-label-text") as HTMLElement | null;
    expect(status).toBeTruthy();
    expect(label).toBeTruthy();
    expect(status?.textContent).toContain(summary);
    expect(status?.textContent).toMatch(/·\s+\d/);
    expect(container.querySelector(".node")?.getAttribute("title")).toBe(status?.textContent);
    const statusStyle = getComputedStyle(status as Element);
    expect(statusStyle.fontSize).toBe("11.5px");
    expect(statusStyle.lineHeight).toBe("15px");
    const mono = getComputedStyle(document.documentElement).getPropertyValue("--mono");
    expect(mono).toContain("JetBrains Mono");
    expect(statusStyle.fontFamily === "var(--mono)" || statusStyle.fontFamily.includes("JetBrains Mono")).toBe(true);
    expect(statusStyle.whiteSpace).not.toBe("nowrap");
    expect(statusStyle.webkitLineClamp || statusStyle.getPropertyValue("-webkit-line-clamp") || statusStyle.getPropertyValue("line-clamp")).toBe("2");
    const labelStyle = getComputedStyle(label as Element);
    expect(labelStyle.whiteSpace).toBe("nowrap");
    expect(labelStyle.textOverflow).toBe("ellipsis");
  });

  it("node icons differ by role", () => {
    const distinct = (graph: "build" | "ask", topology: Topology) => {
      const marks = new Set<string>();
      for (const node of topology.nodes) {
        if (node.id === "start" || node.id === "end") continue;
        const mark = svgMarkup(graph, node.id, node.kind);
        expect(mark.length, node.id).toBeGreaterThan(0);
        marks.add(mark);
      }
      return marks.size;
    };
    expect(distinct("build", buildTopology)).toBeGreaterThanOrEqual(7);
    expect(distinct("ask", askTopology)).toBeGreaterThanOrEqual(5);
  });

  it("unknown node falls back to its kind icon", () => {
    const report = svgMarkup("build", "write_report", "io");
    const profile = svgMarkup("build", "profile", "io");
    const unknownIo = svgMarkup("build", "not_a_node", "io");
    expect(profile).not.toBe(report);
    expect(unknownIo).toBe(report);
    expect(unknownIo).not.toBe(profile);
    expect(svgMarkup("build", "not_a_node", "llm")).toBe(svgMarkup("build", "propose", "llm"));
    expect(svgMarkup("ask", "not_a_node", "guard")).toBe(svgMarkup("ask", "guard", "guard"));
    expect(svgMarkup("build", "not_a_node", "nope")).toBe(report);
  });
});
