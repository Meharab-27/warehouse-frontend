import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { type ReportChart as ChartData, chartPoints } from "@/lib/apiClient";
import { dateLocale, t } from "@/lib/i18n";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "./ui/chart";

const palette = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
];
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const isoDate = /^\d{4}-\d{2}-\d{2}/;
function formatLabel(value: unknown) {
  const text = String(value ?? "");
  if (!isoDate.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleDateString(dateLocale(), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
function tickLabel(value: unknown) {
  const text = formatLabel(value);
  return text.length > 16 ? `${text.slice(0, 15)}…` : text;
}
export default function ReportChart({
  chart,
  title,
}: {
  chart: ChartData;
  title?: string;
}) {
  const points = chartPoints(chart);
  const series = Array.isArray(chart.series) ? chart.series : [];
  const config: ChartConfig = {};
  series.forEach((entry, index) => {
    config[`s${index}`] = {
      label: t(entry.name || "Value"),
      color: palette[index % palette.length],
    };
  });
  const axis = (
    <>
      <CartesianGrid vertical={false} stroke="var(--edge)" />
      <XAxis
        dataKey="label"
        tickFormatter={tickLabel}
        tickLine={false}
        axisLine={false}
        tickMargin={9}
        minTickGap={18}
      />
      <YAxis
        width={44}
        tickLine={false}
        axisLine={false}
        allowDecimals={false}
        tickFormatter={(n: number) => compact.format(n)}
      />
      <ChartTooltip
        cursor={{ fill: "var(--accent)" }}
        content={<ChartTooltipContent labelFormatter={formatLabel} />}
      />
      <ChartLegend content={<ChartLegendContent />} />
    </>
  );
  return (
    <div className="reportChart">
      {title && <h2>{title}</h2>}
      {!points.length || !series.length ? (
        <p>{t("No data to chart for these filters.")}</p>
      ) : (
        <ChartContainer
          config={config}
          className="aspect-auto h-[260px] w-full"
        >
          {chart.type === "bar" ? (
            <BarChart
              accessibilityLayer
              data={points}
              barGap={2}
              barCategoryGap="24%"
            >
              {axis}
              {series.map((_entry, index) => {
                const key = `s${index}`;
                return (
                  <Bar
                    key={key}
                    dataKey={key}
                    fill={`var(--color-${key})`}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                );
              })}
            </BarChart>
          ) : (
            <LineChart
              accessibilityLayer
              data={points}
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
            >
              {axis}
              {series.map((_entry, index) => {
                const key = `s${index}`;
                return (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={`var(--color-${key})`}
                    strokeWidth={2.2}
                    dot={points.length <= 14}
                    activeDot={{ r: 4 }}
                  />
                );
              })}
            </LineChart>
          )}
        </ChartContainer>
      )}
      {chart.type === "bar" && !!points.length && (
        <p className="sr-only">
          {t("Bar chart: {name}", { name: title || t("Report") })}
        </p>
      )}
      {chart.type === "line" && !!points.length && (
        <p className="sr-only">
          {t("Line chart: {name}", { name: title || t("Report") })}
        </p>
      )}
    </div>
  );
}
