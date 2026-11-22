import { getViewportForBounds } from "@xyflow/react";

export const FIT_PADDING = 0.12;

/** Fit graph and Follow live never go below this. */
export const MIN_ZOOM = 0.85;
export const MAX_ZOOM = 1.6;

/** Graph panel is at least this tall; a shorter graph does not shrink the page. */
export const CANVAS_FLOOR = 560;

const NAV_WIDTH = 212;
const PAGE_PAD_X = 24;
const SIDE_PANEL = 320;
const COLUMN_GAP = 12;
const PANEL_BORDER = 2;

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** React Flow stage width on a run page at the given viewport width. */
export function canvasStageWidth(pageWidth: number): number {
  return pageWidth - NAV_WIDTH - PAGE_PAD_X - SIDE_PANEL - COLUMN_GAP - PANEL_BORDER;
}

/**
 * Panel height that shows the laid-out graph at zoom 1 with fit padding.
 * Never under {@link CANVAS_FLOOR}. `toolbarHeight` is the canvas toolbar, outside the flow.
 */
export function canvasPanelHeight(graphHeight: number, toolbarHeight: number): number {
  const padded = Math.ceil(graphHeight * (1 + FIT_PADDING));
  return Math.max(CANVAS_FLOOR, padded + toolbarHeight);
}

/** Flow viewport height inside the panel. */
export function canvasStageHeight(graphHeight: number, toolbarHeight: number): number {
  return canvasPanelHeight(graphHeight, toolbarHeight) - toolbarHeight;
}

/**
 * Keeps the whole graph in view. Zoom never increases, and never goes below {@link MIN_ZOOM}.
 * Pans only when the active node would sit outside the frame.
 */
export function followViewport(
  viewport: Viewport,
  node: Rect,
  graph: Rect,
  frame: { width: number; height: number },
): Viewport {
  const fitted = getViewportForBounds(graph, frame.width, frame.height, MIN_ZOOM, MAX_ZOOM, FIT_PADDING);
  const zoom = Math.max(MIN_ZOOM, Math.min(viewport.zoom, fitted.zoom));
  if (Math.abs(zoom - viewport.zoom) > 1e-4) return { x: fitted.x, y: fitted.y, zoom };

  let x = viewport.x;
  let y = viewport.y;
  const left = x + node.x * zoom;
  const top = y + node.y * zoom;
  const right = left + node.width * zoom;
  const bottom = top + node.height * zoom;
  if (left < 0) x -= left;
  else if (right > frame.width) x -= right - frame.width;
  if (top < 0) y -= top;
  else if (bottom > frame.height) y -= bottom - frame.height;

  if (graph.width * zoom <= frame.width) {
    const lo = -graph.x * zoom;
    const hi = frame.width - (graph.x + graph.width) * zoom;
    x = Math.min(Math.max(x, lo), hi);
  }
  if (graph.height * zoom <= frame.height) {
    const lo = -graph.y * zoom;
    const hi = frame.height - (graph.y + graph.height) * zoom;
    y = Math.min(Math.max(y, lo), hi);
  }
  return { x, y, zoom };
}
