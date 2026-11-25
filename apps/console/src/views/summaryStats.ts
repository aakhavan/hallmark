import type { Artifacts } from "../api/types";
import { copy } from "../copy";
import { formatCost, formatCount } from "../run/format";
import type { RunView } from "../run/types";

export interface SummaryTile {
  key: string;
  label: string;
  value: string;
  detail: string;
}

function countMatch(summary: string | null | undefined, pattern: RegExp): number | null {
  if (!summary) return null;
  const match = pattern.exec(summary);
  if (!match?.[1]) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function shown(value: number | null): string {
  return value == null ? copy.emdash : formatCount(value);
}

function hasRunSignal(view: RunView | null): boolean {
  if (!view) return false;
  if (view.run.elapsed_ms > 0 || view.run.llm_calls > 0) return true;
  if (view.run.cost_usd != null && view.run.cost_usd > 0) return true;
  return Object.values(view.nodes).some(
    (node) => node.attempts > 0 || node.state === "done" || node.state === "failed" || node.state === "running",
  );
}

function ofCount(done: number | null, total: number | null): string {
  if (done != null && total != null) return `${formatCount(done)} of ${formatCount(total)}`;
  return shown(done ?? total);
}

export function summaryTiles(
  view: RunView | null,
  artifacts: Artifacts | null,
  measured: { cost: boolean } = { cost: true },
): SummaryTile[] | null {
  if (!artifacts && !hasRunSignal(view)) return null;

  const profileSummary = view?.nodes.profile?.summary;
  const tables = countMatch(profileSummary, /^(\d+) tables\b/);
  const pii = countMatch(profileSummary, /(\d+) PII\b/);

  let written: number | null = null;
  let totalModels: number | null = null;
  let modelDetail: string = copy.emdash;
  if (artifacts && artifacts.models.length > 0) {
    written = artifacts.models.length;
    totalModels = artifacts.models.length;
    modelDetail = artifacts.models.some((model) => model.layer === "gold") ? copy.views.modelsAll : copy.views.modelsSoFar;
  } else if (view) {
    written = countMatch(view.nodes.write_silver?.summary, /^(\d+) models written\b/);
    totalModels = countMatch(view.nodes.propose?.summary, /(\d+) models\b/);
    if (written != null || totalModels != null) modelDetail = copy.views.modelsSoFar;
  }

  let built: number | null = null;
  let gaps: number | null = null;
  let declined = 0;
  if (artifacts) {
    built = artifacts.kpis.filter((kpi) => kpi.status === "built").length;
    gaps = artifacts.kpis.filter((kpi) => kpi.status === "gap").length;
    declined = artifacts.kpis.filter((kpi) => kpi.status === "declined").length;
  } else if (view) {
    const gold = /^(\d+) KPIs built · (\d+) gaps\b/.exec(view.nodes.write_gold?.summary ?? "");
    if (gold?.[1] && gold[2]) {
      built = Number(gold[1]);
      gaps = Number(gold[2]);
    }
  }
  const kpiTotal = built == null || gaps == null ? null : built + gaps + declined;

  const design = (view?.nodes.propose?.attempts ?? 0) > 1 ? (view?.nodes.propose?.attempts ?? 0) - 1 : 0;
  let sql = (view?.nodes.repair_silver?.attempts ?? 0) + (view?.nodes.repair?.attempts ?? 0);
  let repairs: number | null = design + sql;
  if (repairs === 0 && artifacts?.repairs != null) {
    repairs = artifacts.repairs;
    sql = artifacts.repairs - design;
  }

  let tests: number | null = artifacts?.tests_passed ?? null;
  if (tests == null && view) {
    tests =
      countMatch(view.nodes.dbt_build_gold?.summary, /^(\d+) tests passed\b/) ??
      countMatch(view.nodes.dbt_build_silver?.summary, /^(\d+) tests passed\b/);
  }
  const testNode = (view?.nodes.dbt_build_gold?.attempts ?? 0) > 0 ? view?.nodes.dbt_build_gold : view?.nodes.dbt_build_silver;
  const testDetail = testNode && testNode.attempts > 0 ? `${copy.views.attemptWord} ${testNode.attempts}` : copy.emdash;

  return [
    {
      key: "tables",
      label: copy.views.tables,
      value: shown(tables),
      detail: pii == null ? copy.emdash : `${formatCount(pii)} ${copy.views.piiColumns}`,
    },
    { key: "models", label: copy.views.models, value: ofCount(written, totalModels), detail: modelDetail },
    {
      key: "kpis",
      label: copy.views.kpis,
      value: ofCount(built, kpiTotal),
      detail: gaps == null ? copy.emdash : `${formatCount(gaps)} ${copy.views.gapsDetail}`,
    },
    {
      key: "repairs",
      label: copy.views.repairs,
      value: shown(repairs),
      detail: `${formatCount(design)} ${copy.views.designRepair} · ${formatCount(sql)} ${copy.views.sqlRepair}`,
    },
    { key: "tests", label: copy.views.tests, value: shown(tests), detail: testDetail },
    {
      key: "cost",
      label: copy.cost,
      value: view && measured.cost ? formatCost(view.run.cost_usd) : copy.emdash,
      detail: view ? (measured.cost ? `${formatCount(view.run.llm_calls)} ${copy.views.modelCalls}` : copy.costNotMeasured) : copy.emdash,
    },
  ];
}
