import type { TrackRecord } from "./record";

/** Spreadsheet-safe cell: quoted, and never starting with = + - @ (formula injection). */
export function cell(x: unknown): string {
  let s = String(x ?? "");
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

const COLS = ["id", "symbol", "name", "made_at", "price_date", "price", "currency", "horizon_months", "due_date", "stable_band_pct", "ai_verdict", "ai_confidence", "consensus", "each_ai", "momentum_rule", "start_date", "start_close_adj", "end_date", "end_close_adj", "move_pct", "actual", "ai_right", "momentum_right", "void_reason", "source"];

function row(r: TrackRecord): string {
  const o = r.outcome;
  return [
    r.id, r.symbol, r.name, r.madeAt, r.asOf, r.price, r.currency, r.horizonMonths, r.dueDate, r.stableBandPct, r.direction, r.confidence, r.consensus,
    r.models.map((m) => `${m.provider}=${m.direction}`).join(" "), r.baselines.momentum,
    o?.startDate, o?.startClose, o?.endDate, o?.endClose, o?.movePct, o?.actual,
    o ? o.actual === r.direction : "", o ? o.actual === r.baselines.momentum : "", r.void?.reason, r.source ?? "visitor",
  ].map(cell).join(",");
}

export const toCsv = (recs: TrackRecord[]) => COLS.join(",") + "\n" + recs.map(row).join("\n") + "\n";
