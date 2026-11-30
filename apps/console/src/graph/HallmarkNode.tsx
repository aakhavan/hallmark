import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { attemptBadge } from "../copy";
import { NodeIcon } from "./icons";
import { nodeClass, nodeLabel, statusLine, type HallmarkData } from "./nodeState";

export type HallmarkFlowNode = Node<HallmarkData, "hallmark">;

export function HallmarkCard({ data, selected, labelled = true }: { data: HallmarkData; selected: boolean; labelled?: boolean }) {
  const status = statusLine(data);
  const tip = status || data.description;
  return (
    <div
      className={nodeClass(data, selected)}
      title={tip}
      aria-label={labelled ? nodeLabel(data) : undefined}
      aria-hidden={labelled ? undefined : true}
    >
      <NodeIcon graph={data.graph ?? ""} nodeId={data.nodeId ?? ""} kind={data.kind} />
      <span className="node-copy">
        <span className="node-label">
          <span className="node-label-text">{data.label}</span>
          {data.attempts > 1 ? <span className="node-pill">{attemptBadge(data.attempts)}</span> : null}
        </span>
        <span className="node-status">{status}</span>
      </span>
    </div>
  );
}

export function HallmarkNode({ data, selected }: NodeProps<HallmarkFlowNode>) {
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <HallmarkCard data={data} selected={Boolean(selected)} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}
