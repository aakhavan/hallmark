import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Node,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Topology, TopologyNode } from "../api/types";
import { copy, groupText } from "../copy";
import type { RunEvent, RunView } from "../run/types";
import { useTheme } from "../theme";
import { compareEdgePaint, drawEdge, edgePaintRank, edgeRole, pairKey, edgeVisuals, type EdgeVisual, type LaneEdgeData } from "./edges";
import { MAX_ZOOM, MIN_ZOOM, canvasPanelHeight, canvasStageHeight, fittedViewport, fittedZoom, followViewport, type Rect } from "./followViewport";
import { GovernorCard, GovernorNode, type GovernorFlowNode } from "./GovernorNode";
import { LaneEdge } from "./LaneEdge";
import { CARD_H, CARD_W, laneLayout, shownOnCanvas } from "./laneLayout";
import { nodeLabel, type GovernorData } from "./nodeState";

const nodeTypes = { governor: GovernorNode, band: LaneBandNode };
const edgeTypes = { lane: LaneEdge };

type BandNode = Node<{ label: string }, "band">;

function LaneBandNode({ data }: { data: { label: string } }) {
  return (
    <div className="lane-band" aria-hidden="true">
      <div className="lane-label">{data.label}</div>
    </div>
  );
}

interface BoundaryState {
  failed: boolean;
}

class CanvasBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return <p className="empty">{copy.canvasError}</p>;
    return this.props.children;
  }
}

function strokeFor(state: EdgeVisual): string {
  if (state === "active" || state === "loop") return "var(--edge-hot)";
  if (state === "dim") return "var(--edge-dim)";
  return "var(--edge)";
}

function startMark(events: readonly RunEvent[], nodeId: string): { stamp: number | null; mark: string } {
  let stamp: number | null = null;
  let mark = "";
  for (const event of events) {
    if (event.node !== nodeId) continue;
    if (event.type === "node_started") {
      const parsed = event.ts ? Date.parse(event.ts) : Number.NaN;
      stamp = Number.isFinite(parsed) ? parsed : null;
      mark = `${nodeId}:${event.seq ?? mark}:${event.ts ?? "received"}`;
    } else if (event.type === "node_finished" || event.type === "node_failed") {
      stamp = null;
      mark = "";
    }
  }
  return { stamp, mark };
}

/** Wall clock while the current node is running. Replays scale by speed; live runs use the event timestamp. */
function useLiveElapsed(
  events: readonly RunEvent[],
  nodeId: string | null,
  running: boolean,
  replay: boolean,
  speed: number,
): number {
  const [now, setNow] = useState(() => Date.now());
  const received = useRef<{ mark: string; at: number } | null>(null);
  const active = running && nodeId != null;

  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active, nodeId]);

  if (!active || !nodeId) return 0;
  const started = startMark(events, nodeId);
  if (replay || started.stamp == null) {
    if (!received.current || received.current.mark !== started.mark) {
      received.current = { mark: started.mark, at: Date.now() };
    }
    return Math.max(0, (now - received.current.at) * (replay ? speed : 1));
  }
  return Math.max(0, now - started.stamp);
}

function CanvasEffects({
  layoutKey,
  follow,
  nodeId,
  bounds,
}: {
  layoutKey: string;
  follow: boolean;
  nodeId: string | null;
  bounds: Rect;
}) {
  const { getViewport, setViewport, getNode } = useReactFlow();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);

  useEffect(() => {
    if (width === 0 || height === 0) return;
    void setViewport(fittedViewport(bounds, { width, height }), { duration: 0 });
  }, [layoutKey, width, height, bounds, setViewport]);

  useEffect(() => {
    if (!follow || !nodeId || width === 0 || height === 0) return;
    const node = getNode(nodeId);
    if (!node) return;
    const rect = {
      x: node.position.x,
      y: node.position.y,
      width: node.width ?? CARD_W,
      height: node.height ?? CARD_H,
    };
    const current = getViewport();
    const next = followViewport(current, rect, bounds, { width, height });
    if (next.zoom > current.zoom + 1e-6) return;
    const same =
      Math.abs(next.x - current.x) < 0.5 &&
      Math.abs(next.y - current.y) < 0.5 &&
      Math.abs(next.zoom - current.zoom) < 1e-4;
    if (same) return;
    void setViewport(next, { duration: 0 });
  }, [follow, nodeId, layoutKey, width, height, bounds, getNode, getViewport, setViewport]);

  return null;
}

function LegendItem({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="legend-item">
      <span className={`legend-swatch ${swatch}`} aria-hidden="true" />
      {label}
    </span>
  );
}

export interface RunCanvasProps {
  topology: Topology;
  view: RunView;
  events: RunEvent[];
  mode: "run" | "topology";
  follow: boolean;
  onFollow: (follow: boolean) => void;
  showFollow: boolean;
  listMode: boolean;
  onListMode: (listMode: boolean) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  replay?: boolean;
  speed?: number;
  onPanelHeight?: (height: number | null) => void;
}

export function RunCanvas(props: RunCanvasProps) {
  const { theme } = useTheme();
  const ordered = useMemo(
    () => [...props.topology.nodes].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id)),
    [props.topology.nodes],
  );
  const layout = useMemo(() => laneLayout(props.topology), [props.topology]);
  const layoutKey = useMemo(
    () => layout.nodes.map((node) => `${node.id}:${node.x}:${node.y}`).join("|"),
    [layout.nodes],
  );
  const placed = useMemo(() => new Map(layout.nodes.map((node) => [node.id, node])), [layout.nodes]);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarHeight, setToolbarHeight] = useState(55);
  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return undefined;
    const measure = () => {
      const next = el.offsetHeight;
      if (next <= 0) return;
      setToolbarHeight((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return undefined;
    const measure = () => {
      const next = el.clientWidth;
      if (next <= 0) return;
      setFrameWidth((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [allPaths, setAllPaths] = useState(false);
  const zoom = fittedZoom(layout.bounds.width, frameWidth);
  const panelHeight = canvasPanelHeight(layout.bounds.height, zoom, toolbarHeight);
  const stageHeight = canvasStageHeight(layout.bounds.height, zoom, toolbarHeight);
  const onPanelHeight = props.onPanelHeight;
  useEffect(() => {
    onPanelHeight?.(props.listMode ? null : panelHeight);
  }, [onPanelHeight, panelHeight, props.listMode]);
  const currentId = props.view.run.current_node;
  const currentRunning = props.mode === "run" && currentId != null && props.view.nodes[currentId]?.state === "running";
  const elapsed = useLiveElapsed(props.events, currentId, currentRunning, props.replay ?? false, props.speed ?? 1);

  const dataFor = (spec: TopologyNode): GovernorData => {
    const node = props.view.nodes[spec.id];
    const state = spec.planned ? "planned" : (node?.state ?? "pending");
    return {
      label: spec.label,
      kind: spec.kind,
      description: spec.description,
      group: spec.group,
      state,
      attempts: node?.attempts ?? 0,
      durationMs: node?.duration_ms ?? 0,
      summary: node?.summary ?? null,
      errorCode: node?.error_code ?? null,
      pauseStatus: props.view.run.status,
      mode: props.mode,
      liveElapsedMs: spec.id === currentId ? elapsed : 0,
      nodeId: spec.id,
      graph: props.topology.graph,
    };
  };

  const flowNodes = useMemo<(GovernorFlowNode | BandNode)[]>(() => {
    const bands: BandNode[] = layout.lanes.map((lane) => ({
      id: `lane:${lane.group}`,
      type: "band",
      position: { x: lane.x, y: lane.y },
      width: lane.width,
      height: lane.height,
      style: { width: lane.width, height: lane.height },
      data: { label: groupText(lane.group) },
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
      zIndex: 0,
    }));
    const cards: GovernorFlowNode[] = ordered.filter((spec) => shownOnCanvas(spec.id)).map((spec) => {
      const at = placed.get(spec.id);
      const node = props.view.nodes[spec.id];
      const state = spec.planned ? "planned" : (node?.state ?? "pending");
      return {
        id: spec.id,
        type: "governor",
        position: { x: at?.x ?? 0, y: at?.y ?? 0 },
        width: CARD_W,
        height: CARD_H,
        // Controlled nodes are replaced on every view update, including run_finished.
        // React Flow clears handle bounds when the replacement omits `measured`, and
        // the card box does not resize, so the edges never come back.
        measured: { width: CARD_W, height: CARD_H },
        style: { width: CARD_W, height: CARD_H },
        draggable: false,
        connectable: false,
        zIndex: 1,
        selected: spec.id === props.selectedId,
        data: {
          label: spec.label,
          kind: spec.kind,
          description: spec.description,
          group: spec.group,
          state,
          attempts: node?.attempts ?? 0,
          durationMs: node?.duration_ms ?? 0,
          summary: node?.summary ?? null,
          errorCode: node?.error_code ?? null,
          pauseStatus: props.view.run.status,
          mode: props.mode,
          liveElapsedMs: spec.id === currentId ? elapsed : 0,
          nodeId: spec.id,
          graph: props.topology.graph,
        },
      };
    });
    return [...bands, ...cards];
  }, [currentId, elapsed, layout.lanes, ordered, placed, props.mode, props.selectedId, props.topology.graph, props.view]);

  const visuals = useMemo(
    () => edgeVisuals(props.events, props.view.run.current_node, layout.edges),
    [props.events, props.view.run.current_node, layout.edges],
  );

  const flowEdges = useMemo(() => {
    const drawn = layout.edges.flatMap((edge, index) => {
      if (edge.kind === "self" || edge.points.length < 2) return [];
      const state: EdgeVisual = props.mode === "topology" ? "map" : (visuals.get(pairKey(edge.source, edge.target)) ?? "dim");
      const role = edgeRole(props.topology, edge);
      if (!drawEdge(role, state, props.mode, allPaths)) return [];
      const attempts = props.view.nodes[edge.target]?.attempts ?? 0;
      const showCaption = edge.caption != null && (props.mode === "topology" || state !== "dim");
      const caption = showCaption && edge.caption
        ? {
            x: edge.caption.x,
            y: edge.caption.y,
            text: edge.kind === "pair" && attempts > 0 ? `${edge.caption.text} → repair ${attempts}` : edge.caption.text,
          }
        : null;
      const stroke = strokeFor(state);
      const data: LaneEdgeData = { state, role, target: edge.target, points: edge.points, caption };
      return [
        {
          id: `${edge.source}-${edge.target}-${index}`,
          source: edge.source,
          target: edge.target,
          type: "lane" as const,
          animated: state === "active",
          style: {
            stroke,
            strokeWidth: 2,
            strokeDasharray: state === "dim" ? "6 6" : undefined,
          },
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: stroke },
          zIndex: edgePaintRank(state),
          data,
        },
      ];
    });
    drawn.sort((left, right) => compareEdgePaint(left.data.state, right.data.state));
    return drawn;
  }, [allPaths, layout.edges, props.mode, props.topology, props.view.nodes, visuals]);

  const onNodeClick: NodeMouseHandler = (_event, node) => {
    if (node.type === "governor") props.onSelect(node.id);
  };

  return (
    <div className="canvas-frame" ref={frameRef} data-drawn-edges={flowEdges.length} style={props.listMode ? undefined : { height: panelHeight }}>
      <ReactFlowProvider>
        <CanvasToolbar
          toolbarRef={toolbarRef}
          bounds={layout.bounds}
          follow={props.follow}
          onFollow={props.onFollow}
          showFollow={props.showFollow}
          listMode={props.listMode}
          onListMode={props.onListMode}
          showAllPaths={props.mode === "run"}
          allPaths={allPaths}
          onAllPaths={setAllPaths}
        />
        {props.listMode ? (
          <ol className="node-list">
            {ordered.map((spec) => {
              const data = dataFor(spec);
              return (
                <li key={spec.id}>
                  <button type="button" className="node-list-btn" aria-label={nodeLabel(data)} onClick={() => props.onSelect(spec.id)}>
                    <GovernorCard data={data} selected={spec.id === props.selectedId} labelled={false} />
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="canvas-stage" style={{ height: stageHeight }}>
            <CanvasBoundary>
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodeClick={onNodeClick}
                minZoom={MIN_ZOOM}
                maxZoom={MAX_ZOOM}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable
                proOptions={{ hideAttribution: true }}
                colorMode={theme}
                panOnScroll
              >
                <CanvasEffects
                  layoutKey={layoutKey}
                  follow={props.follow}
                  nodeId={props.view.run.current_node}
                  bounds={layout.bounds}
                />
                <Controls showInteractive={false} position="bottom-left" orientation="horizontal" />
              </ReactFlow>
            </CanvasBoundary>
          </div>
        )}
      </ReactFlowProvider>
    </div>
  );
}

function CanvasToolbar({
  toolbarRef,
  bounds,
  follow,
  onFollow,
  showFollow,
  listMode,
  onListMode,
  showAllPaths,
  allPaths,
  onAllPaths,
}: {
  toolbarRef: RefObject<HTMLDivElement>;
  bounds: Rect;
  follow: boolean;
  onFollow: (follow: boolean) => void;
  showFollow: boolean;
  listMode: boolean;
  onListMode: (listMode: boolean) => void;
  showAllPaths: boolean;
  allPaths: boolean;
  onAllPaths: (allPaths: boolean) => void;
}) {
  const { setViewport } = useReactFlow();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const fit = useCallback(() => {
    if (width === 0 || height === 0) return;
    void setViewport(fittedViewport(bounds, { width, height }), { duration: 200 });
  }, [bounds, height, setViewport, width]);
  return (
    <div className="canvas-toolbar" ref={toolbarRef}>
      <button
        type="button"
        className="is-primary"
        onClick={() => {
          if (listMode) onListMode(false);
          else fit();
        }}
      >
        {copy.fitGraph}
      </button>
      {showAllPaths ? (
        <button type="button" aria-pressed={allPaths} onClick={() => onAllPaths(!allPaths)}>
          {copy.allPaths}
        </button>
      ) : null}
      {showFollow ? (
        <button type="button" aria-pressed={follow} onClick={() => onFollow(!follow)}>
          {follow ? `${copy.followLive} ✓` : copy.followLive}
        </button>
      ) : null}
      <button type="button" aria-pressed={listMode} onClick={() => onListMode(!listMode)}>
        {copy.stepsAsList}
      </button>
      <div className="canvas-legend">
        <LegendItem swatch="swatch-done" label={copy.legendDone} />
        <LegendItem swatch="swatch-running" label={copy.legendRunning} />
        <LegendItem swatch="swatch-waiting" label={copy.legendWaiting} />
        <LegendItem swatch="swatch-pending" label={copy.legendNotStarted} />
        <LegendItem swatch="swatch-skipped" label={copy.legendSkipped} />
      </div>
    </div>
  );
}
