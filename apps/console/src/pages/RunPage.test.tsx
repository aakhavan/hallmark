import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RunSummary, Topology } from "../api/types";
import { copy } from "../copy";
import { runHeading } from "../run/timeline";
import type { RunEvent } from "../run/types";
import { canvasPanelHeight, fittedZoom } from "../graph/followViewport";
import { laneLayout } from "../graph/laneLayout";
import { RunPage } from "./RunPage";

vi.mock("../api/client", () => ({
  listRuns: vi.fn(),
  getTopology: vi.fn(),
  getRun: vi.fn(),
  getArtifacts: vi.fn(),
}));

import { getTopology, listRuns } from "../api/client";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const demo = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/demo_run.json"), "utf8")) as {
  run_id: string;
  graph: "build";
  source: "demo";
  started: string;
  last_event: string;
  status: string;
  elapsed_ms: number;
  cost_usd: number;
  llm_calls: number;
  events: RunEvent[];
};
const topology = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/topology_build.json"), "utf8")) as Topology;
const askTopology = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/topology_ask.json"), "utf8")) as Topology;
const askEvents = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/ask-repaired.events.json"), "utf8")) as RunEvent[];

let scripted: RunEvent[] = [];

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  onerror: ((event: Event) => void) | null = null;
  onopen: ((event: Event) => void) | null = null;
  private listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
    queueMicrotask(() => {
      for (const event of scripted) {
        const type = event.type ?? "message";
        const message = new MessageEvent(type, { data: JSON.stringify(event), lastEventId: String(event.seq ?? "") });
        for (const listener of this.listeners.get(type) ?? []) listener(message);
      }
    });
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  removeEventListener() {}

  close() {}
}

function summaryOf(patch: Partial<RunSummary> & Pick<RunSummary, "run_id" | "graph">): RunSummary {
  return {
    started: "2026-01-01T00:00:00+00:00",
    last_event: "2026-01-01T00:00:02+00:00",
    status: "running",
    elapsed_ms: 0,
    cost_usd: null,
    llm_calls: 0,
    source: "demo",
    ...patch,
  };
}

function renderRun(runId: string) {
  return render(
    <MemoryRouter initialEntries={[`/runs/${runId}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/runs/:runId" element={<RunPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function chip(label: string): HTMLElement {
  const node = within(screen.getByRole("banner")).getByText(label).closest(".chip");
  if (!(node instanceof HTMLElement)) throw new Error(label);
  return node;
}

describe("RunPage renders demo run", () => {
  beforeEach(() => {
    MockEventSource.instances = [];
    scripted = demo.events;
    vi.stubGlobal("EventSource", MockEventSource);
    vi.mocked(listRuns).mockResolvedValue([
      summaryOf({
        run_id: demo.run_id,
        graph: demo.graph,
        started: demo.started,
        last_event: demo.last_event,
        status: demo.status,
        elapsed_ms: demo.elapsed_ms,
        cost_usd: demo.cost_usd,
        llm_calls: demo.llm_calls,
        source: demo.source,
      }),
    ]);
    vi.mocked(getTopology).mockResolvedValue(topology);
  });

  it("shows the demo run from the fixtures", async () => {
    renderRun(demo.run_id);
    expect(await screen.findByText("2 tables · 3 columns · 1 PII")).toBeInTheDocument();
    const heading = runHeading("build", null, demo.events[0]?.ts);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(heading);
    expect(heading).not.toMatch(/·\s*—/);
    expect(screen.getByRole("link", { name: copy.navRuns })).toBeInTheDocument();
    expect(await screen.findByText("Up to date")).toBeInTheDocument();
    expect(screen.getAllByText("Profile").length).toBeGreaterThan(0);
    expect(screen.getByRole("tab", { name: "Steps" })).toHaveAttribute("aria-selected", "true");
  });

  it("header chips show dash for unknown metrics", async () => {
    vi.mocked(listRuns).mockResolvedValue([
      summaryOf({
        run_id: demo.run_id,
        graph: "build",
        status: demo.status,
        elapsed_ms: demo.elapsed_ms,
        cost_usd: null,
        llm_calls: 0,
        source: "demo",
      }),
    ]);
    renderRun(demo.run_id);
    expect(await screen.findByText(/Finished:/)).toBeInTheDocument();
    expect(chip("LLM calls")).toHaveTextContent(copy.emdash);
    expect(chip("LLM calls")).not.toHaveTextContent("0");
    expect(chip("Tokens")).toHaveTextContent(copy.emdash);
    expect(chip("Tokens")).not.toHaveTextContent("0");
    expect(chip("Cost")).toHaveTextContent(copy.emdash);
    expect(chip("Cost")).not.toHaveTextContent("$0.00");
  });

  it("now card shows the running node", async () => {
    scripted = [
      { seq: 1, type: "run_started", graph: "build", ts: "2026-01-01T17:02:04+00:00", target_name: "olist" },
      {
        seq: 2,
        type: "node_finished",
        node: "repair_silver",
        attempt: 1,
        graph: "build",
        ts: "2026-01-01T17:15:04+00:00",
        summary: "repair 1 for int_order_lines",
      },
      {
        seq: 3,
        type: "node_started",
        node: "dbt_build_silver",
        attempt: 2,
        graph: "build",
        ts: "2026-01-01T17:15:05+00:00",
      },
    ];
    vi.mocked(listRuns).mockResolvedValue([
      summaryOf({ run_id: "build-live", graph: "build", status: "running", source: "live", elapsed_ms: 0, cost_usd: null, llm_calls: 0 }),
    ]);
    renderRun("build-live");
    const card = await screen.findByRole("region", { name: "Now" });
    expect(card).toHaveTextContent("Build silver · attempt 2");
    expect(card).toHaveTextContent("Re-running the silver models after the repair of");
    expect(card).toHaveTextContent("int_order_lines");
    expect(screen.getByRole("heading", { name: "Build · olist" })).toBeInTheDocument();
  });

  it("now card shows the finished status", async () => {
    renderRun(demo.run_id);
    const card = await screen.findByRole("region", { name: "Now" });
    expect(card).toHaveTextContent("Finished: Up to date");
    expect(card).toHaveTextContent("2 s");
  });

  it("steps timeline is newest last", async () => {
    renderRun(demo.run_id);
    const list = await screen.findByRole("list", { name: "Steps" });
    const items = within(list).getAllByRole("listitem");
    const profile = items.findIndex((item) => within(item).queryByText("Profile"));
    const compare = items.findIndex((item) => within(item).queryByText("Compare"));
    expect(profile).toBeGreaterThanOrEqual(0);
    expect(compare).toBeGreaterThan(profile);
    expect(within(list).queryByText("Run started")).not.toBeInTheDocument();
    expect(within(items[profile] ?? list).getByText("2 tables · 3 columns · 1 PII")).toHaveClass("mono");
  });

  it("ask run defaults to the guard path tab", async () => {
    scripted = askEvents;
    vi.mocked(listRuns).mockResolvedValue([
      summaryOf({
        run_id: "ask-repaired",
        graph: "ask",
        status: "answered",
        source: "demo",
        elapsed_ms: 21000,
        cost_usd: 0.004,
        llm_calls: 4,
      }),
    ]);
    vi.mocked(getTopology).mockResolvedValue(askTopology);
    renderRun("ask-repaired");
    const panel = await screen.findByRole("complementary", { name: "Run details" });
    const guard = await within(panel).findByRole("tab", { name: "Guard path" });
    expect(guard).toHaveAttribute("aria-selected", "true");
    expect(within(panel).getByRole("tab", { name: "Steps" })).toHaveAttribute("aria-selected", "false");
    expect(within(panel).getByRole("tab", { name: "Node" })).toBeInTheDocument();
    expect(await within(panel).findByText(/before it touches the warehouse/)).toBeInTheDocument();
    expect(within(panel).getByText(/A refusal sends the SQL back for one repair/)).toBeInTheDocument();
  });

  it("side panel never makes the canvas taller", async () => {
    renderRun(demo.run_id);
    expect(await screen.findByText("Up to date")).toBeInTheDocument();
    await waitFor(() => {
      const frame = document.querySelector(".canvas-frame");
      const panel = document.querySelector("aside.panel");
      if (!(frame instanceof HTMLElement) || !(panel instanceof HTMLElement)) throw new Error("canvas");
      expect(frame.style.height).toMatch(/^\d+(\.\d+)?px$/);
      expect(panel.style.height).toBe(frame.style.height);
    });
    const frame = document.querySelector(".canvas-frame");
    const panel = document.querySelector("aside.panel");
    if (!(frame instanceof HTMLElement) || !(panel instanceof HTMLElement)) throw new Error("canvas");
    const laid = laneLayout(topology);
    const zoom = fittedZoom(laid.bounds.width, 0);
    expect(Number.parseFloat(frame.style.height)).toBe(canvasPanelHeight(laid.bounds.height, zoom, 55));
    expect(panel.style.height).toBe(frame.style.height);
  });

  it("run page exposes the run state", async () => {
    scripted = [
      { seq: 1, type: "run_started", graph: "build", ts: "2026-01-15T12:00:00+00:00" },
      { seq: 2, type: "node_started", node: "profile", attempt: 1, graph: "build", ts: "2026-01-15T12:00:01+00:00" },
    ];
    vi.mocked(listRuns).mockResolvedValue([
      summaryOf({ run_id: "build-live", graph: "build", status: "running", source: "live" }),
    ]);
    const running = renderRun("build-live");
    expect(await screen.findByRole("region", { name: "Now" })).toBeInTheDocument();
    expect(document.querySelector(".run-page")).toHaveAttribute("data-run-state", "running");
    running.unmount();

    scripted = demo.events;
    vi.mocked(listRuns).mockResolvedValue([
      summaryOf({
        run_id: demo.run_id,
        graph: demo.graph,
        started: demo.started,
        last_event: demo.last_event,
        status: demo.status,
        elapsed_ms: demo.elapsed_ms,
        cost_usd: demo.cost_usd,
        llm_calls: demo.llm_calls,
        source: demo.source,
      }),
    ]);
    renderRun(demo.run_id);
    expect(await screen.findByText("Finished: Up to date")).toBeInTheDocument();
    expect(document.querySelector(".run-page")).toHaveAttribute("data-run-state", "finished");
  });

  it("generated demo shows a dash for tokens and cost", async () => {
    scripted = [
      { seq: 1, type: "run_started", graph: "build", ts: "2026-01-15T12:00:00+00:00" },
      { seq: 2, type: "node_started", node: "profile", graph: "build", ts: "2026-01-15T12:00:00.250+00:00", attempt: 1 },
      {
        seq: 3,
        type: "node_finished",
        node: "profile",
        graph: "build",
        ts: "2026-01-15T12:00:00.500+00:00",
        summary: "2 tables",
        metrics: { llm_calls: 1 },
      },
      { seq: 4, type: "run_finished", graph: "build", ts: "2026-01-15T12:00:01+00:00", status: "built", metrics: { llm_calls: 1 } },
    ];
    vi.mocked(listRuns).mockResolvedValue([
      summaryOf({
        run_id: "build-full",
        graph: "build",
        status: "built",
        source: "demo",
        source_kind: "generated",
        elapsed_ms: 1000,
        cost_usd: 0,
        llm_calls: 1,
      }),
    ]);
    renderRun("build-full");
    expect(await screen.findByText("Finished: Built")).toBeInTheDocument();
    expect(chip("Tokens")).toHaveTextContent(copy.emdash);
    expect(chip("Tokens")).not.toHaveTextContent("0");
    expect(chip("Cost")).toHaveTextContent(copy.emdash);
    expect(chip("Cost")).not.toHaveTextContent("$0.00");
    expect(chip("LLM calls")).toHaveTextContent("1");
    const tile = screen
      .getAllByText(copy.cost)
      .map((node) => node.closest(".tile"))
      .find((node): node is HTMLElement => node instanceof HTMLElement);
    if (!tile) throw new Error("cost tile");
    expect(tile).toHaveTextContent(copy.emdash);
    expect(tile).toHaveTextContent(copy.costNotMeasured);
    expect(tile).not.toHaveTextContent("$0.00");
  });
});
