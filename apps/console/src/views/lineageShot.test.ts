import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Artifacts } from "../api/types";
import { lineageShotSelection } from "./lineageShot";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const artifacts = JSON.parse(readFileSync(resolve(root, "tests/fixtures/console/build-full.artifacts.json"), "utf8")) as Artifacts;

describe("lineage shot selection", () => {
  it("lineage shot selection helper picks a built KPI", () => {
    expect(
      lineageShotSelection([
        { id: "raw_a", layer: "raw", status: "built" },
        { id: "gap_z", layer: "kpi", status: "gap" },
        { id: "alpha", layer: "kpi", status: "built" },
        { id: "beta", layer: "kpi", status: "built" },
      ]),
    ).toBe("alpha");
    expect(lineageShotSelection([{ id: "gap_z", layer: "kpi", status: "gap" }])).toBeNull();

    const picked = lineageShotSelection(
      artifacts.lineage.nodes.map((node) => ({
        id: node.id,
        layer: node.layer,
        status: node.status ?? "built",
      })),
    );
    expect(picked).toBe("aov");
    expect(artifacts.kpis.find((kpi) => kpi.id === picked)?.status).toBe("built");
  });
});
