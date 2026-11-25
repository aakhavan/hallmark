import { BaseEdge, EdgeLabelRenderer, type Edge, type EdgeProps } from "@xyflow/react";
import type { LaneEdgeData } from "./edges";
import { orthogonalPath } from "./laneLayout";

type LaneEdgeType = Edge<LaneEdgeData, "lane">;

export function LaneEdge({ id, style, markerEnd, data }: EdgeProps<LaneEdgeType>) {
  const points = data?.points ?? [];
  const path = orthogonalPath(points, 8);
  const caption = data?.caption;
  const loop = data?.state === "loop" || data?.state === "active";
  if (!path) return null;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={style}
        markerEnd={markerEnd}
        data-edge-role={data?.role}
        data-edge-visual={data?.state}
        data-edge-target={data?.target}
      />
      {caption ? (
        <EdgeLabelRenderer>
          <div
            className={`edge-caption${loop ? " edge-caption-loop" : ""} nopan nodrag`}
            style={{ transform: `translate(${caption.x}px, ${caption.y}px)` }}
          >
            {caption.text}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
