import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { attemptBadge } from "../copy";
import { NodeIcon } from "./icons";
import { nodeClass, nodeLabel, statusLine, type GovernorData } from "./nodeState";

export type GovernorFlowNode = Node<GovernorData, "governor">;

export function GovernorCard({ data, selected, labelled = true }: { data: GovernorData; selected: boolean; labelled?: boolean }) {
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

export function GovernorNode({ data, selected }: NodeProps<GovernorFlowNode>) {
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <GovernorCard data={data} selected={Boolean(selected)} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}
