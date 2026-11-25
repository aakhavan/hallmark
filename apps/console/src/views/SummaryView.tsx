import type { Artifacts } from "../api/types";
import { copy } from "../copy";
import { metricFlags } from "../run/timeline";
import type { RunEvent, RunView } from "../run/types";
import { summaryTiles } from "./summaryStats";
import { ViewFrame } from "./ViewFrame";

export function SummaryView({
  view,
  artifacts,
  events,
}: {
  view: RunView | null;
  artifacts: Artifacts | null;
  events?: readonly RunEvent[];
}) {
  const measured = events ? { cost: metricFlags(events).cost } : { cost: true };
  const tiles = summaryTiles(view, artifacts, measured);
  return (
    <ViewFrame caption={copy.views.summaryCaption} empty={tiles ? null : copy.views.summaryEmpty}>
      <ul className="tiles">
        {tiles?.map((tile) => (
          <li className="tile" key={tile.key}>
            <span className="tile-k">{tile.label}</span>
            <span className="tile-v">{tile.value}</span>
            <span className="tile-d">{tile.detail}</span>
          </li>
        ))}
      </ul>
    </ViewFrame>
  );
}
