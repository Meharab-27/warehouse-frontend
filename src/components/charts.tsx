import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { dateLocale, t } from "@/lib/i18n";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "./ui/chart";

export type Point = { label: string; value: number };
const short = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const whole = (n: unknown) =>
  Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 });
const shortDate = (label: string) =>
  /^\d{4}-\d\d-\d\d/.test(label)
    ? new Date(label).toLocaleDateString(dateLocale(), {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : label;
/**
 * One series with a hover value on every mark. The last point can be marked as
 * the one in question, and a dashed line shows what is usual.
 */
export default function SeriesChart({
  points,
  name,
  unit = "",
  kind = "bar",
  marked = false,
  usual,
  usualName,
  height = 200,
}: {
  points: Point[];
  name: string;
  unit?: string;
  kind?: "bar" | "line";
  marked?: boolean;
  usual?: number;
  usualName?: string;
  height?: number;
}) {
  const config: ChartConfig = {
    value: { label: name, color: "var(--chart-out)" },
  };
  const shared = {
    accessibilityLayer: true,
    data: points,
    margin: { top: 12, right: 8, left: 0, bottom: 0 },
  };
  const suffix = unit === "%" ? "%" : "";
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="#e8edf5" />
      <XAxis
        dataKey="label"
        tickFormatter={(v) => {
          const text = shortDate(String(v));
          return text.length > 14 ? `${text.slice(0, 13)}…` : text;
        }}
        tickLine={false}
        axisLine={false}
        tickMargin={8}
        minTickGap={12}
      />
      <YAxis
        width={44}
        tickLine={false}
        axisLine={false}
        tickFormatter={(n) => short.format(n) + suffix}
      />
      <ChartTooltip
        cursor={kind === "bar" ? { fill: "#eef3fb" } : { stroke: "#cfd9e7" }}
        content={
          <ChartTooltipContent
            labelFormatter={(v) => shortDate(String(v))}
            formatter={(v) => (
              <span className="font-medium text-foreground tabular-nums">
                {whole(v)}
                {suffix || (unit && ` ${t(unit)}`)}
              </span>
            )}
          />
        }
      />
      {usual !== undefined && (
        <ReferenceLine
          y={usual}
          stroke="#5b6c86"
          strokeDasharray="4 4"
          label={{
            value: usualName ?? t("Usual"),
            position: "insideBottomLeft",
            fill: "#5b6c86",
            fontSize: 12,
          }}
        />
      )}
    </>
  );
  return (
    <figure>
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height }}
      >
        {kind === "line" ? (
          <LineChart {...shared}>
            {axes}
            <Line
              dataKey="value"
              stroke="var(--color-value)"
              strokeWidth={2}
              dot={
                points.length < 16
                  ? { r: 3, strokeWidth: 0, fill: "var(--color-value)" }
                  : false
              }
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        ) : (
          <BarChart {...shared} barCategoryGap="28%">
            {axes}
            <Bar
              dataKey="value"
              fill="var(--color-value)"
              radius={[4, 4, 0, 0]}
              maxBarSize={30}
              isAnimationActive={false}
            >
              {marked &&
                points.map((p, i) => (
                  <Cell
                    key={p.label}
                    fill={
                      i === points.length - 1 ? "var(--chart-4)" : "#a9bfe8"
                    }
                  />
                ))}
            </Bar>
          </BarChart>
        )}
      </ChartContainer>
      <table className="sr-only">
        <caption>{name}</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.label}>
              <th scope="row">{shortDate(p.label)}</th>
              <td>
                {whole(p.value)}
                {suffix}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
