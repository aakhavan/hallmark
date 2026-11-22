import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RunSummary } from "../api/types";
import { RunsPage } from "./RunsPage";

vi.mock("../api/client", () => ({
  listRuns: vi.fn(),
}));

import { listRuns } from "../api/client";

function row(patch: Pick<RunSummary, "run_id" | "graph" | "source"> & Partial<RunSummary>): RunSummary {
  return {
    started: "2026-01-01T00:00:00.000+00:00",
    last_event: "2026-01-01T00:00:02.000+00:00",
    status: "built",
    elapsed_ms: 40,
    cost_usd: 0,
    llm_calls: 1,
    ...patch,
  };
}

describe("RunsPage badges", () => {
  beforeEach(() => {
    vi.mocked(listRuns).mockResolvedValue([
      row({ run_id: "rec-1", graph: "build", source: "demo", source_kind: "recorded" }),
      row({ run_id: "gen-1", graph: "ask", source: "demo", source_kind: "generated" }),
      row({ run_id: "live-1", graph: "build", source: "live" }),
    ]);
  });

  it("shows a recorded badge next to demo", async () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/" element={<RunsPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const recorded = within(await screen.findByRole("row", { name: /rec-1/ }));
    const badges = recorded.getAllByText(/^(demo|recorded)$/);
    expect(badges.map((badge) => badge.textContent)).toEqual(["demo", "recorded"]);
    const generated = within(screen.getByRole("row", { name: /gen-1/ }));
    expect(generated.getByText("demo")).toBeInTheDocument();
    expect(generated.queryByText("recorded")).toBeNull();
    const live = within(screen.getByRole("row", { name: /live-1/ }));
    expect(live.queryByText("demo")).toBeNull();
    expect(live.queryByText("recorded")).toBeNull();
  });
});
