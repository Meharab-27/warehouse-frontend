import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { dateLocale, t } from "@/lib/i18n";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "./ui/chart";

export type Day = { date: string; in: number; out: number };
const short = (date: unknown) =>
  new Date(String(date)).toLocaleDateString(dateLocale(), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const count = new Intl.NumberFormat("en-US", { notation: "compact" });
export default function FlowChart({ days }: { days: Day[] }) {
  const config: ChartConfig = {
    in: { label: t("Units in"), color: "var(--chart-in)" },
    out: { label: t("Units out"), color: "var(--chart-out)" },
  };
  return (
    <ChartContainer config={config} className="aspect-auto h-[240px] w-full">
      <BarChart accessibilityLayer data={days} barGap={2} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke="#e8edf5" />
        <XAxis
          dataKey="date"
          tickFormatter={short}
          tickLine={false}
          axisLine={false}
          tickMargin={9}
          minTickGap={18}
        />
        <YAxis
          width={38}
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
          tickFormatter={(n) => count.format(n)}
        />
        <ChartTooltip
          cursor={{ fill: "#eef3fb" }}
          content={<ChartTooltipContent labelFormatter={short} />}
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="in"
          fill="var(--color-in)"
          radius={[4, 4, 0, 0]}
          maxBarSize={22}
        />
        <Bar
          dataKey="out"
          fill="var(--color-out)"
          radius={[4, 4, 0, 0]}
          maxBarSize={22}
        />
      </BarChart>
    </ChartContainer>
  );
}
