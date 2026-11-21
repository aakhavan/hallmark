import { getViewportForBounds } from "@xyflow/react";

export const FIT_PADDING = 0.12;

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 1.6;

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

/**
 * Keeps the whole graph in view. Zoom never increases.
 * Pans only when the active node would sit outside the frame.
 */
export function followViewport(
  viewport: Viewport,
  node: Rect,
  graph: Rect,
  frame: { width: number; height: number },
): Viewport {
  const fitted = getViewportForBounds(graph, frame.width, frame.height, MIN_ZOOM, MAX_ZOOM, FIT_PADDING);
  const zoom = Math.min(viewport.zoom, fitted.zoom);
  if (zoom < viewport.zoom) return { x: fitted.x, y: fitted.y, zoom };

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
