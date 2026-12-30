import * as echarts from "echarts/core";
import { LineChart, BarChart, PieChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import ReactEChartsCore from "echarts-for-react/lib/core";
import type { SalesReport } from "@/lib/analytics/postgres";

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  SVGRenderer,
]);
const palette = ["#515e3e", "#99aa7e", "#efaa64", "#a79bcc"];
const opts = { renderer: "svg" } as const;
export default function Charts({
  report,
  kind,
  orders = false,
  onSegment,
}: {
  report: SalesReport & { logins?: number[] | null };
  kind: "sales" | "rfm" | "security" | "logins";
  orders?: boolean;
  onSegment?: (name: string) => void;
}) {
  const { timeline, segments } = report;

  const security = kind === "security";
  const axis = {
    type: "value",
    axisLabel: { color: "#687778" },
    splitLine: { lineStyle: { type: "dashed", color: "#e3e9e6" } },
  };
  const cartesian = {
    grid: {
      left: 5,
      right: 12,
      top: security ? 44 : 18,
      bottom: 6,
      containLabel: true,
    },
    tooltip: { trigger: "axis", confine: true },
    xAxis: {
      type: "category",
      boundaryGap: security || kind === "logins",
      data: timeline.map((p) => p.day.slice(5).split("-").reverse().join("/")),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: "#687778", hideOverlap: true, margin: 14 },
    },
    yAxis:
      kind === "logins"
        ? { ...axis, minInterval: 1 }
        : security
          ? [
              { ...axis, minInterval: 1 },
              {
                ...axis,
                max: 100,
                axisLabel: { formatter: "{value}%" },
                splitLine: { show: false },
              },
            ]
          : {
              ...axis,
              axisLabel: {
                color: "#687778",
                formatter: (v: number) => (orders || !v ? v : v / 1e6 + " tr"),
              },
            },
    legend: { show: security, top: 0 },
    series:
      kind === "logins"
        ? [
            {
              name: "Đăng nhập thất bại",
              type: "bar",
              data: report.logins,
              barMaxWidth: 20,
            },
          ]
        : security
          ? [
              {
                name: "Giao dịch thất bại",
                type: "bar",
                data: timeline.map((p) => p.attempts - p.paid),
                itemStyle: { color: "#8fc7b9" },
                barMaxWidth: 16,
              },
              {
                name: "Thanh toán lỗi",
                type: "line",
                yAxisIndex: 1,
                connectNulls: false,
                itemStyle: { color: "#ce682a" },
                tooltip: { valueFormatter: (n: number) => n + "%" },
                data: timeline.map((p) =>
                  p.attempts
                    ? Math.round(1000 * (1 - p.paid / p.attempts)) / 10
                    : null,
                ),
              },
            ]
          : [
              {
                name: orders ? "Đơn đã thanh toán" : "Doanh thu",
                type: "line",
                smooth: 0.22,
                showSymbol: timeline.length === 1,
                lineStyle: { width: 2.5 },
                tooltip: {
                  valueFormatter: (n: number) =>
                    n.toLocaleString("vi-VN") + (orders ? " đơn" : " ₫"),
                },
                areaStyle: {
                  color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: "#9ba678a6" },
                    { offset: 1, color: "#9ba67806" },
                  ]),
                },
                data: timeline.map((p) => (orders ? p.paid : p.revenue)),
              },
            ],
  };
  const donut = {
    tooltip: {
      trigger: "item",
      formatter: "{b} · {c} khách ({d}%)",
      confine: true,
    },
    series: [
      {
        type: "pie",
        radius: ["69%", "91%"],
        itemStyle: { borderWidth: 3, borderColor: "#fff", borderRadius: 5 },
        label: { show: false },
        stillShowZeroSum: false,
        data: segments,
      },
    ],
  };
  return (
    <ReactEChartsCore
      echarts={echarts}
      opts={opts}
      onEvents={
        onSegment
          ? { click: ({ name }: { name: string }) => onSegment(name) }
          : undefined
      }
      notMerge
      style={{ height: kind === "rfm" ? 175 : 230 }}
      option={{
        color: palette,
        animationDuration: 350,
        ...(kind === "rfm" ? donut : cartesian),
      }}
    />
  );
}
