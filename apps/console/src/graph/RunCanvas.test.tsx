import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Topology } from "../api/types";
import { fold } from "../run/fold";
import { RunCanvas } from "./RunCanvas";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const build = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/topology_build.json"), "utf8")) as Topology;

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
