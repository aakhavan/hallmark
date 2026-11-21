import { useMemo, useState, type ReactNode } from "react";
import type { Artifacts } from "../api/types";
import { copy } from "../copy";
import { ViewFrame } from "./ViewFrame";
import {
  LAYERS,
  edgePath,
  lineageLayout,
  type LineageLayer,
  type LineageLayoutNode,
  type PlacedEdge,
  type PlacedNode,
} from "./lineageLayout";

function isLayer(value: string): value is LineageLayer {
  return (LAYERS as readonly string[]).includes(value);
}

function matchesKpi(nodeId: string, kpiId: string): boolean {
  return nodeId === kpiId || nodeId === `kpi_${kpiId}`;
}

function lineageNodes(artifacts: Artifacts): LineageLayoutNode[] {
  const nodes: LineageLayoutNode[] = [];
  const seen = new Set<string>();
  for (const node of artifacts.lineage.nodes) {
    if (!isLayer(node.layer) || seen.has(node.id)) continue;
    seen.add(node.id);
    const gap =
      node.status === "gap" ||
      artifacts.kpis.some((kpi) => kpi.status === "gap" && matchesKpi(node.id, kpi.id));
    nodes.push({ id: node.id, layer: node.layer, status: gap ? "gap" : "built", model: node.model });
  }
  for (const kpi of artifacts.kpis) {
    if (kpi.status !== "gap") continue;
    if ([...seen].some((id) => matchesKpi(id, kpi.id))) continue;
    nodes.push({ id: kpi.id, layer: "kpi", status: "gap" });
  }
  return nodes;
}

function connected(id: string, edges: { source: string; target: string }[]): Set<string> {
  const upstream = new Map<string, string[]>();
  const downstream = new Map<string, string[]>();
  for (const edge of edges) {
    downstream.set(edge.source, [...(downstream.get(edge.source) ?? []), edge.target]);
    upstream.set(edge.target, [...(upstream.get(edge.target) ?? []), edge.source]);
  }
  const seen = new Set<string>([id]);
  const walk = (start: string, graph: Map<string, string[]>) => {
    const stack = [start];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) continue;
      for (const next of graph.get(current) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        stack.push(next);
      }
    }
  };
  walk(id, upstream);
  walk(id, downstream);
  return seen;
}

function layerLabel(layer: LineageLayer): string {
  if (layer === "raw") return copy.views.layerRaw;
  if (layer === "staging") return copy.views.layerStaging;
  if (layer === "silver") return copy.views.layerSilver;
  return copy.views.layerKpi;
}

function LayerIcon({ layer }: { layer: LineageLayer }) {
  if (layer === "raw") {
    return (
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
        <ellipse cx="12" cy="6" rx="7" ry="3" />
        <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
        <path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
      </svg>
    );
  }
  if (layer === "kpi") {
    return (
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
        <path d="M5 6h14M5 12h14M5 18h9" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4" />
      <path d="M10 12h5M10 16h5" />
    </svg>
  );
}

function NameList({ names }: { names: string[] }) {
  return names.map((name, index) => (
    <span key={name}>
      {index > 0 ? (index === names.length - 1 ? " and " : ", ") : null}
      <span className="mono">{name}</span>
    </span>
  ));
}

function byY(nodes: Map<string, PlacedNode>, names: string[]): string[] {
  return [...names].sort((left, right) => (nodes.get(left)?.y ?? 0) - (nodes.get(right)?.y ?? 0) || left.localeCompare(right));
}

function SelectedCard({
  node,
  nodes,
  edges,
}: {
  node: PlacedNode;
  nodes: PlacedNode[];
  edges: PlacedEdge[];
}) {
  const byId = new Map(nodes.map((item) => [item.id, item]));
  const incoming = (id: string) => edges.filter((edge) => edge.target === id).map((edge) => edge.source);
  const outgoing = (id: string) => edges.filter((edge) => edge.source === id).map((edge) => edge.target);
  const parents = byY(byId, incoming(node.id));
  const children = byY(byId, outgoing(node.id));
  const kpi = node.layer === "kpi";
  let sentence: ReactNode;
  if (kpi && (node.status === "gap" || parents.length === 0)) {
    sentence = (
      <>
        <span className="mono">{node.id}</span> has no source column yet.
      </>
    );
  } else if (kpi) {
    const model = node.model ?? node.id;
    if (parents.length === 1) {
      const joins = byY(byId, incoming(parents[0]));
      sentence =
        joins.length >= 2 ? (
          <>
            Built as <span className="mono">{model}</span> from <span className="mono">{parents[0]}</span>, which joins{" "}
            <NameList names={joins} />.
          </>
        ) : joins.length === 1 ? (
          <>
            Built as <span className="mono">{model}</span> from <span className="mono">{parents[0]}</span>, which is fed
            by <span className="mono">{joins[0]}</span>.
          </>
        ) : (
          <>
            Built as <span className="mono">{model}</span> from <span className="mono">{parents[0]}</span>.
          </>
        );
    } else {
      sentence = (
        <>
          Built as <span className="mono">{model}</span> from <NameList names={parents} />.
        </>
      );
    }
  } else if (parents.length > 0 && children.length > 0) {
    sentence = (
      <>
        <span className="mono">{node.id}</span> is fed by <NameList names={parents} /> and feeds <NameList names={children} />.
      </>
    );
  } else if (parents.length > 0) {
    sentence = (
      <>
        <span className="mono">{node.id}</span> is fed by <NameList names={parents} />.
      </>
    );
  } else if (children.length > 0) {
    sentence = (
      <>
        <span className="mono">{node.id}</span> feeds <NameList names={children} />.
      </>
    );
  } else {
    sentence = (
      <>
        <span className="mono">{node.id}</span> has no connections.
      </>
    );
  }
  return (
    <aside className="lineage-selected" aria-label={kpi ? copy.views.selectedKpi : copy.views.selectedNode}>
      <div className="lineage-selected-k">{kpi ? copy.views.selectedKpi : copy.views.selectedNode}</div>
      <div className="lineage-selected-name">{node.id}</div>
      <p>{sentence}</p>
    </aside>
  );
}

function markerId(tone: "edge" | "hot" | "dim"): string {
  return `lineage-arrow-${tone}`;
}

export function LineageView({ artifacts }: { artifacts: Artifacts | null }) {
  const [selected, setSelected] = useState<string | null>(null);
  const model = useMemo(() => (artifacts ? lineageNodes(artifacts) : []), [artifacts]);
  const edges = useMemo(() => artifacts?.lineage.edges ?? [], [artifacts]);
  const kpiOrder = useMemo(() => artifacts?.kpis.map((kpi) => kpi.id) ?? [], [artifacts]);
  const layout = useMemo(() => lineageLayout(model, edges, kpiOrder), [edges, kpiOrder, model]);
  const hot = useMemo(() => (selected ? connected(selected, layout.edges) : null), [layout.edges, selected]);
  const selectedNode = layout.nodes.find((node) => node.id === selected) ?? null;
  const showNote = layout.nodes.some((node) => node.status === "gap");

  if (model.length === 0) {
    return <ViewFrame caption={copy.views.lineageCaption} empty={copy.views.lineageEmpty} />;
  }

  const paint = [...layout.edges].sort((left, right) => {
    const leftOn = hot != null && hot.has(left.source) && hot.has(left.target);
    const rightOn = hot != null && hot.has(right.source) && hot.has(right.target);
    return Number(leftOn) - Number(rightOn);
  });

  return (
    <div className="view">
      <div className="lineage-head">
        <p className="view-caption">{copy.views.lineageCaption}</p>
        {selectedNode ? <SelectedCard node={selectedNode} nodes={layout.nodes} edges={layout.edges} /> : null}
      </div>
      <div className="lineage-canvas">
        <div
          className="lineage-board"
          data-testid="lineage-board"
          style={{ width: layout.width, height: layout.height }}
          onClick={() => setSelected(null)}
        >
          {layout.bands.map((band) => (
            <div
              key={band.layer}
              className="lineage-band"
              style={{ left: band.x, top: band.y, width: band.width, height: band.height }}
            >
              <div className="lane-label">{layerLabel(band.layer)}</div>
            </div>
          ))}
          <svg className="lineage-defs" width="0" height="0" aria-hidden="true">
            <defs>
              {(["edge", "hot", "dim"] as const).map((tone) => (
                <marker
                  key={tone}
                  id={markerId(tone)}
                  viewBox="0 0 8 8"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0 0 L8 4 L0 8 Z" className={`lineage-arrow lineage-arrow-${tone}`} />
                </marker>
              ))}
            </defs>
          </svg>
          {paint.map((edge) => {
            const on = hot != null && hot.has(edge.source) && hot.has(edge.target);
            const dim = hot != null && !on;
            const tone = on ? "hot" : dim ? "dim" : "edge";
            return (
              <svg
                key={`${edge.source}-${edge.target}`}
                role="img"
                aria-label={`From ${edge.source} to ${edge.target}`}
                data-trunk={edge.trunk}
                className="lineage-edges"
                width={layout.width}
                height={layout.height}
              >
                <path
                  d={edgePath(edge.points)}
                  className={["lineage-edge", on ? "is-hot" : "", dim ? "is-dim" : ""].filter(Boolean).join(" ")}
                  markerEnd={`url(#${markerId(tone)})`}
                />
              </svg>
            );
          })}
          {layout.nodes.map((node) => {
            const on = hot?.has(node.id) ?? false;
            const className = [
              "lineage-node",
              `layer-${node.layer}`,
              node.status === "gap" ? "is-gap" : "",
              on ? "is-hot" : "",
              hot != null && !on ? "is-dim" : "",
              node.id === selected ? "is-selected" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button
                key={node.id}
                type="button"
                className={className}
                data-y={node.y}
                data-layer={node.layer}
                aria-pressed={node.id === selected}
                style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelected(node.id);
                }}
              >
                <LayerIcon layer={node.layer} />
                <span className="lineage-id">{node.id}</span>
              </button>
            );
          })}
          {showNote && layout.noteY != null ? (
            <p className="lineage-gap-note" style={{ left: (layout.bands[3]?.x ?? 0) + 16, top: layout.noteY }}>
              {copy.views.gapNote}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
