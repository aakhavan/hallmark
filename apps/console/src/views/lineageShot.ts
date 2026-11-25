export interface LineageShotNode {
  id: string;
  layer: string;
  status: string;
}

/** First KPI in node order whose status is not gap. The lineage shot selects this card. */
export function lineageShotSelection(nodes: readonly LineageShotNode[]): string | null {
  for (const node of nodes) {
    if (node.layer !== "kpi" || node.status === "gap") continue;
    return node.id;
  }
  return null;
}
