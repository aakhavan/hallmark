import { describe, expect, it } from "vitest";
import { runHeading } from "./timeline";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

describe("run heading", () => {
  it("run heading never shows a lone dash", () => {
    expect(runHeading("ask", null, null)).toBe("—");
    expect(runHeading(null, null, null)).toBe("—");
    expect(runHeading("build", "olist", "2026-11-22T14:05:00Z")).toBe("Build · olist");
    expect(runHeading("ask", "olist", null)).toBe("Ask · olist");

    const ts = "2026-11-22T14:05:00Z";
    const date = new Date(ts);
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const heading = runHeading("ask", null, ts);
    expect(heading).toBe(`Ask · ${date.getDate()} ${MONTHS[date.getMonth()]}, ${hours}:${minutes}`);
    expect(heading).not.toContain("—");
    expect(heading).not.toBe("Ask · —");
    expect(runHeading("ask", null, "not-a-timestamp")).toBe("—");
  });
});
