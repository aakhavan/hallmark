/* global HTMLElement, console, document, getComputedStyle, process, URL, window */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const WIDTH = 1440;
const HEIGHT = 900;
const LIVE_NODES = 14;
const LINEAGE_EDGES = 19;
const MIN_LABEL_PX = 12;
const MIN_STATUS_PX = 10.5;
const MARK = "\u00d72";
const PREFERRED_LABEL = "Build silver";
const FALLBACK_BUILD = "build-full";
const FALLBACK_ASK = "ask-repaired";

// Replay events stay queued until the frame we want is on screen: Build silver
// on its second try when that moment exists, otherwise the last running step
// that still shows a ×2 badge. A 4× replay only keeps a node running for one
// gap, so the next event waits until the screenshot is taken.
const HOLD_SOURCE = `
(() => {
  const flag = "__governorHoldLive";
  const ready = "__governorLiveFrame";
  const mark = ${JSON.stringify(MARK)};
  const preferredLabel = ${JSON.stringify(PREFERRED_LABEL)};
  let current = window.EventSource;
  const text = (el) => (el && el.textContent ? el.textContent : "").trim();
  const runningEl = () => document.querySelector(".canvas-wrap .node-running");
  const marked = () => Array.from(document.querySelectorAll(".canvas-wrap .node-pill"))
    .some((el) => text(el).includes(mark));
  const nowFilled = () => {
    const title = text(document.querySelector(".now-card .now-title"));
    const line = text(document.querySelector(".now-card .now-line"));
    return Boolean(title && line);
  };
  const valid = () => Boolean(runningEl()) && marked() && nowFilled();
  const preferred = () => {
    const running = runningEl();
    if (!running || !nowFilled()) return false;
    const label = text(running.querySelector(".node-label-text"));
    const own = text(running.querySelector(".node-pill")).includes(mark);
    return label === preferredLabel && own;
  };
  const finishing = (type) => type === "run_finished" || type === "end";
  const wrap = (Native) => {
    function Held(url, init) {
      const inner = new Native(url, init);
      if (!globalThis[flag]) return inner;
      const queue = [];
      const wrapped = new Map();
      let pumping = false;
      let held = false;
      const origAdd = inner.addEventListener.bind(inner);
      const origRemove = inner.removeEventListener.bind(inner);
      const hold = () => {
        held = true;
        globalThis[ready] = true;
      };
      const miss = () => {
        globalThis[ready] = "miss";
      };
      const pump = () => {
        if (pumping || held || queue.length === 0) return;
        const nextJob = queue[0];
        if (valid() && finishing(nextJob.type)) {
          hold();
          return;
        }
        queue.shift();
        pumping = true;
        nextJob.fire();
        setTimeout(() => {
          requestAnimationFrame(() => {
            pumping = false;
            if (held) return;
            if (preferred()) {
              hold();
              return;
            }
            const upcoming = queue[0];
            if (valid() && upcoming && finishing(upcoming.type)) {
              hold();
              return;
            }
            if (queue.length === 0 && finishing(nextJob.type)) {
              miss();
              return;
            }
            pump();
          });
        }, 40);
      };
      inner.addEventListener = (type, listener, options) => {
        const next = (event) => {
          queue.push({ type, fire: () => listener.call(inner, event) });
          pump();
        };
        wrapped.set(listener, next);
        origAdd(type, next, options);
      };
      inner.removeEventListener = (type, listener, options) => {
        origRemove(type, wrapped.get(listener) || listener, options);
      };
      return inner;
    }
    return Held;
  };
  Object.defineProperty(window, "EventSource", {
    configurable: true,
    get() { return current; },
    set(next) { current = wrap(next); },
  });
})();
`;

function arg(flag) {
  const index = process.argv.indexOf(flag);
  const value = index === -1 ? "" : process.argv[index + 1] || "";
  if (!value || value.startsWith("--")) {
    console.error(`missing ${flag}`);
    process.exit(1);
  }
  return value;
}

function pageUrl(base, pathname) {
  return new URL(pathname, base.endsWith("/") ? base : `${base}/`).href;
}

function runPath(runId) {
  return `/runs/${encodeURIComponent(runId)}`;
}

function watch(page) {
  const errors = [];
  page.on("pageerror", (error) => {
    errors.push(String(error));
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    const url = message.location().url || "";
    if (text.includes("favicon") || url.includes("favicon")) return;
    if (text.includes("ERR_ABORTED")) return;
    errors.push(text);
  });
  return errors;
}

async function assertPage(page, errors) {
  if (errors.length > 0) throw new Error(`console error: ${errors[0]}`);
  const box = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  if (box.scroll > box.width + 1) {
    throw new Error(`horizontal overflow ${box.scroll} > ${box.width}`);
  }
}

async function layoutReport(page, options) {
  return page.evaluate((options) => {
    const scope = document.querySelector(options.root);
    if (!scope) return { error: `missing ${options.root}` };
    const cards = [...scope.querySelectorAll(options.cards)];
    if (options.minNodes && cards.length < options.minNodes) {
      return { error: `canvas nodes ${cards.length}` };
    }
    const labels = [...scope.querySelectorAll(options.labels)];
    if (cards.length > 0 && labels.length === 0) return { error: "node label missing" };
    const viewport = scope.querySelector(".react-flow__viewport");
    let zoom = 1;
    if (viewport) {
      const transform = getComputedStyle(viewport).transform;
      const parts = transform && transform.startsWith("matrix(") ? transform.slice(7, -1).split(",") : null;
      const parsed = parts ? Number.parseFloat(parts[0]) : Number.NaN;
      if (Number.isFinite(parsed) && parsed > 0) zoom = parsed;
    }
    const rendered = (el) => Number.parseFloat(getComputedStyle(el).fontSize) * zoom;
    for (const label of labels) {
      const size = rendered(label);
      if (!(size >= options.minLabel)) return { error: `node label font ${size}px` };
    }
    for (const status of scope.querySelectorAll(".node-status")) {
      const size = rendered(status);
      if (!(size >= options.minStatus)) return { error: `node status font ${size}px` };
    }
    if (options.inside) {
      const canvas = scope.querySelector(".canvas-stage");
      if (!canvas) return { error: "missing canvas" };
      const view = canvas.getBoundingClientRect();
      let worst = 0;
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        if (box.width < 1 || box.height < 1) return { error: "node box empty" };
        const dx = Math.max(view.x - box.x, box.x + box.width - (view.x + view.width), 0);
        const dy = Math.max(view.y - box.y, box.y + box.height - (view.y + view.height), 0);
        worst = Math.max(worst, dx, dy);
      }
      if (worst > 1) return { error: `node outside canvas by ${Math.round(worst)}px` };
    }
    const boxes = cards.map((card) => {
      const box = card.getBoundingClientRect();
      return { x: box.x, y: box.y, w: box.width, h: box.height };
    });
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const overlapW = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapH = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (overlapW > 1 && overlapH > 1) return { error: "overlapping node boxes" };
      }
    }
    return { ok: true, nodes: cards.length };
  }, { ...options, minLabel: MIN_LABEL_PX, minStatus: MIN_STATUS_PX });
}

async function assertLayout(page, options) {
  const deadline = Date.now() + (options.settle || 0);
  let report = await layoutReport(page, options);
  while (report.error && Date.now() < deadline) {
    await page.waitForTimeout(100);
    report = await layoutReport(page, options);
  }
  if (report.error) throw new Error(report.error);
  return report;
}

// Section 50, measured on the rendered page. `canvas` is the live-build and ask-run set.
// The function runs in the browser, so every constant it needs lives inside it.
function measureBatch6(options) {
  const EDGE_BELOW_CARD = 24;
  const CANVAS_FLOOR = 420;
  const CANVAS_PAD = 24;
  const TOP_GAP_MAX = 40;
  const BOTTOM_GAP_MAX = 56;
  const MIN_ZOOM = 0.85;
  const ZOOM_BUTTON = 22;
  const ASK_WHEN = /^Ask · \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec), \d{2}:\d{2}$/;
  const DASH = "\u2014";
  const shot = options.shot;
  const readZoom = (viewport) => {
    if (!viewport) return 1;
    const transform = getComputedStyle(viewport).transform;
    const parts = transform && transform.startsWith("matrix(") ? transform.slice(7, -1).split(",") : null;
    const parsed = parts ? Number.parseFloat(parts[0]) : Number.NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  };
  const boxesOverlap = (a, b) => {
    const overlapW = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const overlapH = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return overlapW > 0.5 && overlapH > 0.5;
  };
  const chipValue = (label) => {
    for (const chip of document.querySelectorAll(".run-head .chip")) {
      const key = chip.querySelector(".chip-k");
      if (!key || (key.textContent || "").trim() !== label) continue;
      return (chip.querySelector(".mono")?.textContent || "").trim();
    }
    return null;
  };
  const problems = [];
  const say = (element, message) => problems.push(`${shot}: ${element}: ${message}`);
  const heading = document.querySelector(".run-page h1");
  const title = (heading?.textContent || "").replace(/\s+/g, " ").trim();
  if (!heading) say("h1", "missing");
  else if (title.endsWith(DASH) || title.endsWith("-")) say("h1", `ends with a dash (${title})`);
  else if (options.askDate && !ASK_WHEN.test(title)) say("h1", `expected Ask · d Mon, HH:MM, saw ${title}`);

  // Every run-page shot, including lineage and guard where the other canvas checks are off.
  // A path with no box is React Flow before handle measurement, not a drawn arrow.
  const drawnMain = [...document.querySelectorAll('.canvas-wrap [data-edge-role="main"]')].filter((edge) => {
    const box = edge.getBoundingClientRect();
    return box.width > 0.5 || box.height > 0.5;
  });
  if (drawnMain.length === 0) say('[data-edge-role="main"]', "edges not drawn");

  if (!options.canvas) return problems;

  const frame = document.querySelector(".canvas-frame");
  const panel = document.querySelector("aside.panel");
  const stage = document.querySelector(".canvas-stage");
  const toolbar = document.querySelector(".canvas-toolbar");
  const viewport = document.querySelector(".canvas-wrap .react-flow__viewport");
  const bands = [...document.querySelectorAll(".canvas-stage .lane-band")];
  const cards = [...document.querySelectorAll(".canvas-wrap .react-flow__node-governor .node")];
  if (!(frame instanceof HTMLElement)) say(".canvas-frame", "missing");
  if (!(panel instanceof HTMLElement)) say("aside.panel", "missing");
  if (!(stage instanceof HTMLElement) || !(toolbar instanceof HTMLElement)) say(".canvas-stage", "missing");
  if (bands.length === 0) say(".lane-band", "missing");
  if (cards.length === 0) say(".node", "missing");

  for (const status of document.querySelectorAll(".canvas-wrap .node-status")) {
    const heightClipped = status.scrollHeight > status.clientHeight + 1;
    const widthClipped = status.scrollWidth > status.clientWidth + 1;
    if (!heightClipped && !widthClipped) continue;
    const parts = [];
    if (heightClipped) parts.push(`scrollHeight ${status.scrollHeight} > clientHeight ${status.clientHeight}`);
    if (widthClipped) parts.push(`scrollWidth ${status.scrollWidth} > clientWidth ${status.clientWidth}`);
    say(".node-status", `clipped ${parts.join(", ")}`);
    break;
  }

  if (frame instanceof HTMLElement && panel instanceof HTMLElement) {
    const frameH = Number.parseFloat(frame.style.height);
    if (!(frameH >= CANVAS_FLOOR)) say(".canvas-frame", `inline height ${frame.style.height || "unset"} is under ${CANVAS_FLOOR}`);
    if (frame.style.height !== panel.style.height) {
      say("aside.panel", `inline height ${panel.style.height || "unset"} != .canvas-frame ${frame.style.height || "unset"}`);
    }
    const frameBox = frame.getBoundingClientRect();
    const panelBox = panel.getBoundingClientRect();
    if (panelBox.bottom > frameBox.bottom + 1) {
      say("aside.panel", `bottom is ${Math.round(panelBox.bottom - frameBox.bottom)}px below .canvas-frame`);
    }
    if (stage instanceof HTMLElement && toolbar instanceof HTMLElement && bands.length > 0) {
      const zoom = readZoom(viewport);
      let layoutH = 0;
      for (const band of bands) layoutH = Math.max(layoutH, band.getBoundingClientRect().height / zoom);
      const expected = Math.max(CANVAS_FLOOR, Math.ceil(layoutH * zoom) + CANVAS_PAD + CANVAS_PAD + toolbar.offsetHeight);
      if (Math.abs(frameH - expected) > 2) {
        say(".canvas-frame", `height ${frameH}px does not follow the graph (expected ${expected}px at zoom ${zoom.toFixed(3)})`);
      }
    }
  }

  if (stage instanceof HTMLElement && bands.length > 0) {
    const stageBox = stage.getBoundingClientRect();
    let top = Infinity;
    let bottom = -Infinity;
    for (const band of bands) {
      const box = band.getBoundingClientRect();
      top = Math.min(top, box.top);
      bottom = Math.max(bottom, box.bottom);
    }
    const topGap = top - stageBox.top;
    const bottomGap = stageBox.bottom - bottom;
    if (topGap > TOP_GAP_MAX) say(".lane-band", `top gap ${Math.round(topGap)}px`);
    if (bottomGap > BOTTOM_GAP_MAX) say(".lane-band", `bottom gap ${Math.round(bottomGap)}px`);
  }

  const roleCount = document.querySelectorAll(".canvas-wrap [data-edge-role]").length;
  const mainCount = document.querySelectorAll('.canvas-wrap [data-edge-role="main"]').length;
  if (roleCount === 0 || mainCount === 0) say("[data-edge-role]", "missing");

  const allPaths = [...document.querySelectorAll(".canvas-toolbar button")].find((button) => (button.textContent || "").trim() === "All paths");
  const pressed = allPaths?.getAttribute("aria-pressed") === "true";
  if (!pressed) {
    for (const edge of document.querySelectorAll('.canvas-wrap [data-edge-role="branch"][data-edge-visual="dim"]')) {
      const target = edge.getAttribute("data-edge-target") || "edge";
      say(`[data-edge-role=branch][data-edge-target=${target}]`, "data-edge-visual=dim while All paths is off");
      break;
    }
  }

  if (cards.length > 0) {
    let lowest = -Infinity;
    for (const card of cards) lowest = Math.max(lowest, card.getBoundingClientRect().bottom);
    for (const edge of document.querySelectorAll(".canvas-wrap [data-edge-role]")) {
      const box = edge.getBoundingClientRect();
      if (box.width < 0.5 && box.height < 0.5) continue;
      const below = box.bottom - lowest;
      if (below > EDGE_BELOW_CARD + 0.5) {
        const role = edge.getAttribute("data-edge-role") || "edge";
        const target = edge.getAttribute("data-edge-target") || "edge";
        say(`[data-edge-role=${role}][data-edge-target=${target}]`, `extends ${Math.round(below)}px below the lowest card`);
        break;
      }
    }
  }

  const controls = document.querySelector(".canvas-stage .react-flow__controls");
  if (!(controls instanceof HTMLElement)) {
    say(".react-flow__controls", "missing");
  } else {
    const style = getComputedStyle(controls);
    const zoom = readZoom(viewport);
    if (style.flexDirection !== "row") say(".react-flow__controls", `flex-direction ${style.flexDirection}`);
    if (style.bottom !== "1px") say(".react-flow__controls", `bottom ${style.bottom}`);
    if (zoom < MIN_ZOOM - 0.001) say(".react-flow__viewport", `zoom ${zoom.toFixed(3)} is under ${MIN_ZOOM}`);
    const buttons = [...controls.querySelectorAll("button")];
    if (buttons.length < 2) say(".react-flow__controls-button", "missing");
    buttons.forEach((button, index) => {
      const box = getComputedStyle(button);
      const width = Number.parseFloat(box.width);
      const height = Number.parseFloat(box.height);
      if (Math.abs(width - ZOOM_BUTTON) > 0.6 || Math.abs(height - ZOOM_BUTTON) > 0.6) {
        say(".react-flow__controls-button", `button ${index + 1} is ${width}x${height}`);
      }
    });
    if (stage instanceof HTMLElement) {
      const stageBox = stage.getBoundingClientRect();
      const box = controls.getBoundingClientRect();
      if (stageBox.bottom - box.top > CANVAS_PAD + 1.5) {
        say(".react-flow__controls", `extends ${Math.round(stageBox.bottom - box.top)}px into the canvas, past the ${CANVAS_PAD}px pad`);
      }
    }
    const box = controls.getBoundingClientRect();
    for (const card of cards) {
      if (!boxesOverlap(box, card.getBoundingClientRect())) continue;
      say(".react-flow__controls", "overlaps a card");
      break;
    }
  }

  const marks = new Set();
  for (const icon of document.querySelectorAll(".canvas-wrap .kind-icon")) {
    marks.add((icon.innerHTML || "").replace(/\s+/g, ""));
  }
  if (marks.size < options.minIcons) say(".kind-icon", `${marks.size} distinct icon markups, need ${options.minIcons}`);

  if (options.generated) {
    const tokens = chipValue("Tokens");
    const cost = chipValue("Cost");
    if (tokens !== DASH) say(".run-head Tokens", `expected ${DASH} on a generated demo, saw ${tokens ?? "missing"}`);
    if (cost !== DASH) say(".run-head Cost", `expected ${DASH} on a generated demo, saw ${cost ?? "missing"}`);
  }
  return problems;
}

async function assertBatch6(page, shot, options) {
  const viewport = page.viewportSize();
  if (!viewport || viewport.width !== WIDTH) {
    throw new Error(`${shot}: viewport: width ${viewport ? viewport.width : "unset"}`);
  }
  const deadline = Date.now() + (options.settle || 0);
  const args = { shot, canvas: options.canvas, minIcons: options.minIcons, generated: options.generated, askDate: options.askDate };
  let problems = await page.evaluate(measureBatch6, args);
  while (problems.length > 0 && Date.now() < deadline) {
    await page.waitForTimeout(100);
    problems = await page.evaluate(measureBatch6, args);
  }
  if (problems.length > 0) throw new Error(problems.join("\n"));
}

async function waitEdgesDrawn(page, shot) {
  try {
    await page.waitForFunction(
      () => [...document.querySelectorAll('.canvas-wrap [data-edge-role="main"]')].some((edge) => {
        const box = edge.getBoundingClientRect();
        return box.width > 0.5 || box.height > 0.5;
      }),
      null,
      { timeout: 15000 },
    );
  } catch {
    const count = await page.evaluate(() => document.querySelectorAll('.canvas-wrap [data-edge-role="main"]').length);
    throw new Error(`${shot}: [data-edge-role="main"]: edges not drawn (${count} in the DOM)`);
  }
}

async function waitRunState(page, state) {
  try {
    await page.waitForFunction(
      (expected) => document.querySelector(".run-page")?.getAttribute("data-run-state") === expected,
      state,
      { timeout: 45000 },
    );
  } catch {
    const actual = await page.evaluate(() => document.querySelector(".run-page")?.getAttribute("data-run-state") || "missing");
    throw new Error(`data-run-state ${actual}, expected ${state}`);
  }
}

async function save(page, file) {
  await page.screenshot({ path: file, type: "png", fullPage: true });
}

async function recordedIds(page) {
  return page.evaluate(() => {
    const pick = (graph) => {
      for (const row of document.querySelectorAll("table.runs tbody tr")) {
        const badges = [...row.querySelectorAll(".badge")].map((el) => (el.textContent || "").trim());
        const cells = row.querySelectorAll("td");
        if (badges.includes("recorded") && (cells[1]?.textContent || "").trim() === graph) {
          return (cells[0]?.querySelector(".mono")?.textContent || "").trim();
        }
      }
      return "";
    };
    return { build: pick("Build"), ask: pick("Ask") };
  });
}

async function runsShot(page, base) {
  await page.goto(pageUrl(base, "/"), { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Runs" }).waitFor();
  await page.getByText("build-full").waitFor();
  await page.getByText("ask-repaired").waitFor();
  return recordedIds(page);
}

async function liveShot(page, base, runId) {
  const replay = page.waitForRequest(
    (request) => {
      const url = request.url();
      return url.includes(`/runs/${encodeURIComponent(runId)}/events`)
        && url.includes("replay=1")
        && url.includes("speed=4");
    },
    { timeout: 20000 },
  );
  try {
    await page.goto(pageUrl(base, runPath(runId)), { waitUntil: "domcontentloaded" });
    await replay;
  } catch {
    return false;
  }
  const speed = page.getByRole("button", { name: `4${MARK[0]}` });
  try {
    await speed.waitFor({ timeout: 15000 });
  } catch {
    return false;
  }
  if ((await speed.getAttribute("aria-pressed")) !== "true") await speed.click();
  try {
    await page.waitForFunction(
      () => globalThis.__governorLiveFrame === true || globalThis.__governorLiveFrame === "miss",
      null,
      { timeout: 120000 },
    );
  } catch {
    return false;
  }
  const flag = await page.evaluate(() => globalThis.__governorLiveFrame);
  if (flag !== true) return false;
  const frame = await page.evaluate((mark) => {
    const running = document.querySelector(".canvas-wrap .node-running");
    const retry = Array.from(document.querySelectorAll(".canvas-wrap .node-pill"))
      .some((el) => (el.textContent || "").includes(mark));
    const title = (document.querySelector(".now-card .now-title")?.textContent || "").trim();
    const line = (document.querySelector(".now-card .now-line")?.textContent || "").trim();
    const nodes = document.querySelectorAll(".canvas-wrap .react-flow__node-governor").length;
    return { running: Boolean(running), retry, title, line, nodes };
  }, MARK);
  if (!frame.running || !frame.retry || !frame.title || !frame.line) {
    throw new Error(`live frame missing running=${frame.running} retry=${frame.retry} now=${Boolean(frame.title && frame.line)} nodes=${frame.nodes}`);
  }
  await page.locator(".canvas-wrap .react-flow__node-governor").nth(LIVE_NODES - 1).waitFor();
  await page.getByRole("button", { name: "Fit graph" }).click();
  await page.evaluate(() => {
    document.querySelector(".run-page")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  });
  return true;
}

async function openLive(context) {
  const live = await context.newPage();
  await live.addInitScript(() => {
    globalThis.__governorHoldLive = true;
  });
  return live;
}

async function captureLive(context, base, runId) {
  const live = await openLive(context);
  const errors = watch(live);
  const ok = await liveShot(live, base, runId);
  if (!ok) {
    await live.close();
    return null;
  }
  await assertPage(live, errors);
  await assertLayout(live, {
    root: ".canvas-wrap",
    cards: ".react-flow__node-governor .node",
    labels: ".node-label",
    minNodes: LIVE_NODES,
    inside: true,
    settle: 3000,
  });
  return live;
}

async function toggleTheme(page) {
  await page.getByRole("button", { name: "Light theme" }).click();
  try {
    await page.waitForFunction(() => document.documentElement.dataset.theme === "light", null, { timeout: 5000 });
  } catch {
    const theme = await page.evaluate(() => document.documentElement.dataset.theme || "");
    throw new Error(`theme stayed ${theme || "unset"}`);
  }
  await page.locator(".lineage-canvas button.lineage-node").first().waitFor();
  await page.getByRole("button", { name: "Dark theme" }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark", null, { timeout: 5000 });
}

async function selectBuiltKpi(page) {
  // Same rule as lineageShotSelection: the first KPI node, in order, whose status is not gap.
  const id = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll(".lineage-canvas button.lineage-node")];
    const kpi = nodes.find((node) => node.getAttribute("data-layer") === "kpi" && !node.classList.contains("is-gap"));
    if (!(kpi instanceof HTMLElement)) return "";
    kpi.click();
    return (kpi.querySelector(".lineage-id")?.textContent || "").trim();
  });
  if (!id) throw new Error("lineage: button.lineage-node: no built KPI");
  try {
    await page.waitForFunction(
      (name) => [...document.querySelectorAll(".lineage-canvas button.lineage-node")].some((node) => {
        return node.getAttribute("aria-pressed") === "true" && (node.querySelector(".lineage-id")?.textContent || "").trim() === name;
      }),
      id,
      { timeout: 5000 },
    );
  } catch {
    throw new Error(`lineage: button.lineage-node: ${id} stayed unselected`);
  }
}

async function lineageShot(page, base, runId) {
  await page.goto(pageUrl(base, runPath(runId)), { waitUntil: "domcontentloaded" });
  await page.locator(".canvas-wrap .react-flow__node-governor").nth(LIVE_NODES - 1).waitFor();
  await waitRunState(page, "finished");
  await waitEdgesDrawn(page, "lineage");
  await page.getByRole("tab", { name: "Lineage" }).click();
  try {
    await page.waitForFunction(
      (min) => document.querySelectorAll(".lineage-canvas .lineage-edge").length >= min,
      LINEAGE_EDGES,
      { timeout: 15000 },
    );
  } catch {
    const count = await page.locator(".lineage-canvas .lineage-edge").count();
    throw new Error(`lineage edges ${count}`);
  }
  await toggleTheme(page);
  await selectBuiltKpi(page);
  const board = page.locator(".lineage-canvas");
  await page.evaluate(() => {
    const scroller = document.querySelector(".run-page");
    const panel = document.querySelector(".result-views");
    if (!scroller || !panel) return;
    const top = panel.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    scroller.scrollTop = top;
  });
  await board.evaluate((el) => {
    el.scrollTop = 0;
    el.scrollLeft = 0;
  });
}

async function guardShot(page, base) {
  await page.goto(pageUrl(base, runPath(FALLBACK_ASK)), { waitUntil: "domcontentloaded" });
  await page.locator(".canvas-wrap .react-flow__node-governor").nth(9).waitFor();
  await waitRunState(page, "finished");
  await waitEdgesDrawn(page, "guard path");
  await page.waitForFunction(() => {
    const steps = Array.from(document.querySelectorAll(".waterfall-step"));
    const repair = steps.some((el) => el.classList.contains("outcome-repair"));
    const answer = steps.find((el) => el.querySelector(".step-name")?.textContent === "Answer");
    return repair && answer != null && answer.classList.contains("outcome-pass");
  }, null, { timeout: 20000 });
  await page.locator(".waterfall").scrollIntoViewIfNeeded();
}

async function askRunShot(page, base, runId) {
  await page.goto(pageUrl(base, runPath(runId)), { waitUntil: "domcontentloaded" });
  await page.locator(".canvas-wrap .react-flow__node-governor").first().waitFor();
  await page.getByRole("tab", { name: "Guard path" }).click();
  await waitRunState(page, "finished");
  await page.getByRole("button", { name: "Fit graph" }).click();
  await page.evaluate(() => {
    document.querySelector(".run-page")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
}

const NODE_LAYOUT = {
  root: ".canvas-wrap",
  cards: ".react-flow__node-governor .node",
  labels: ".node-label",
  minNodes: 0,
  inside: false,
  settle: 0,
};

async function main() {
  const base = arg("--url");
  const out = path.resolve(arg("--out"));
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(HOLD_SOURCE);
  const page = await context.newPage();
  const errors = watch(page);
  try {
    const recorded = await runsShot(page, base);
    await assertPage(page, errors);
    await save(page, path.join(out, "console-runs.png"));
    errors.length = 0;

    const buildChoice = recorded.build || FALLBACK_BUILD;
    let live = await captureLive(context, base, buildChoice);
    let buildId = buildChoice;
    if (!live && recorded.build) {
      live = await captureLive(context, base, FALLBACK_BUILD);
      buildId = FALLBACK_BUILD;
    }
    if (!live) throw new Error("live frame missing");
    await assertBatch6(live, "live build", {
      canvas: true,
      minIcons: 7,
      generated: buildId !== recorded.build,
      askDate: false,
      settle: 1000,
    });
    await save(live, path.join(out, "console-build-live.png"));
    await live.close();

    await lineageShot(page, base, buildId);
    await assertPage(page, errors);
    await assertBatch6(page, "lineage", { canvas: false, minIcons: 0, generated: false, askDate: false, settle: 0 });
    const edges = await page.locator(".lineage-canvas .lineage-edge").count();
    if (edges < LINEAGE_EDGES) throw new Error(`lineage edges ${edges}`);
    await assertLayout(page, {
      root: ".lineage-canvas",
      cards: "button.lineage-node",
      labels: ".lineage-id",
      minNodes: 1,
      inside: false,
      settle: 0,
    });
    await save(page, path.join(out, "console-build-lineage.png"));
    errors.length = 0;

    await guardShot(page, base);
    await assertPage(page, errors);
    await assertLayout(page, NODE_LAYOUT);
    await assertBatch6(page, "guard path", { canvas: false, minIcons: 0, generated: true, askDate: true, settle: 0 });
    await save(page, path.join(out, "console-ask-guard.png"));
    errors.length = 0;

    const askChoice = recorded.ask || FALLBACK_ASK;
    let askId = askChoice;
    try {
      await askRunShot(page, base, askChoice);
    } catch (error) {
      if (!recorded.ask) throw error;
      askId = FALLBACK_ASK;
      await askRunShot(page, base, FALLBACK_ASK);
    }
    await assertPage(page, errors);
    await assertLayout(page, NODE_LAYOUT);
    await assertBatch6(page, "ask run", {
      canvas: true,
      minIcons: 5,
      generated: askId !== recorded.ask,
      askDate: true,
      settle: 1500,
    });
    await save(page, path.join(out, "console-ask-run.png"));
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
