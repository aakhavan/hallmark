import { useMemo } from "react";
import { attemptBadge, copy, guardPassLine, refusalLine, statusText } from "../copy";
import type { RunEvent, RunView } from "../run/types";
import { guardRows, type CheckId } from "./guardPath";
import { ViewFrame } from "./ViewFrame";

function checkLabel(id: CheckId): string {
  if (id === "guard") return copy.views.checkGuard;
  if (id === "validate") return copy.views.checkValidate;
  if (id === "dry_run") return copy.views.checkDryRun;
  if (id === "execute") return copy.views.checkExecute;
  return copy.views.checkAnswer;
}

export function GuardPathView({ view, events }: { view: RunView | null; events: RunEvent[] }) {
  const rows = useMemo(() => guardRows(events, view), [events, view]);
  return (
    <ViewFrame caption={copy.views.guardCaption} empty={rows ? null : copy.views.guardEmpty}>
      <ol className="waterfall">
        {rows?.map((row, index) => {
          if (row.kind === "repair") {
            return (
              <li key={`repair-${index}`} className="waterfall-step outcome-repair">
                <span className="step-name">{copy.views.repairStep}</span>
                <span className="chip chip-live">{copy.views.repairStep}</span>
                {row.text ? <span className="mono">{row.text}</span> : null}
                <p className="step-explain">{copy.guardExplain.repair}</p>
              </li>
            );
          }
          if (row.kind === "pending") {
            return (
              <li key={`pending-${row.id}`} className="waterfall-step outcome-pending">
                <span className="step-name">{checkLabel(row.id)}</span>
                <span className="muted">{copy.views.notReached}</span>
              </li>
            );
          }
          const refused = row.outcome === "refused";
          return (
            <li key={`${row.id}-${index}`} className={`waterfall-step outcome-${row.outcome}`}>
              <span className="step-name">{checkLabel(row.id)}</span>
              {row.attempt > 1 ? <span className="count-pill">{attemptBadge(row.attempt)}</span> : null}
              <span className={`chip chip-${refused ? "bad" : "ok"}`}>{statusText(refused ? "refused" : "pass")}</span>
              {row.code ? <span className="mono step-code">{row.code}</span> : null}
              <p className="step-explain">{refused ? refusalLine(row.code) : guardPassLine(row.id)}</p>
            </li>
          );
        })}
      </ol>
    </ViewFrame>
  );
}
