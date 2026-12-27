import { num, type Row, row, str } from "./domain";
import { t } from "./i18n";

export type Evidence =
  | {
      kind: "history";
      name: string;
      unit: string;
      usual: number;
      points: { label: string; value: number }[];
    }
  | { kind: "rate"; rate: number; usual: number };
const day = 86400000;
const measures: Record<string, [name: string, unit: string]> = {
  ADJUSTMENT_SPIKE_USER: ["Value written down in each period", "BDT"],
  ADJUSTMENT_SPIKE_PRODUCT: ["Value written down in each period", "BDT"],
  AFTER_HOURS_ACTIVITY: ["After-hours movements in each period", "movements"],
  SALES_SPIKE: ["Units ordered in each period", "units"],
};
/** The numbers behind an anomaly, ready to draw. */
export function evidence(anomaly: Row): Evidence | undefined {
  const metrics = row(anomaly.metrics);
  if (Array.isArray(metrics.history) && metrics.history.length) {
    const history = metrics.history.map(Number),
      sorted = [...history].sort((a, b) => a - b),
      half = sorted.length >> 1;
    const length =
      num(metrics, "windowDays") ||
      Math.max(
        1,
        Math.round(
          (Date.parse(str(anomaly, "windowEnd")) -
            Date.parse(str(anomaly, "windowStart"))) /
            day,
        ),
      );
    const start = Date.parse(str(anomaly, "windowStart"));
    const [name, unit] = measures[str(anomaly, "type")] ?? [
      "In each period",
      "",
    ];
    return {
      kind: "history",
      name: t(name),
      unit,
      usual:
        sorted.length % 2
          ? sorted[half]
          : (sorted[half - 1] + sorted[half]) / 2,
      points: [
        // The API lists the most recent earlier period first.
        ...history
          .map((value, i) => ({
            label: new Date(start - (i + 1) * length * day)
              .toISOString()
              .slice(0, 10),
            value,
          }))
          .reverse(),
        {
          label: new Date(start).toISOString().slice(0, 10),
          value: num(metrics, "current"),
        },
      ],
    };
  }
  if (metrics.rate !== undefined && metrics.expectedRate !== undefined)
    return {
      kind: "rate",
      rate: num(metrics, "rate") * 100,
      usual: num(metrics, "expectedRate") * 100,
    };
}
