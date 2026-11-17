"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { TrendingDown, Sparkles } from "lucide-react";

export default function WaterUsageChart({ data }) {
  const chartData = data || [
    { week: "Week 1", standardUsage: 28000, smartUsage: 19500, saved: 8500 },
    { week: "Week 2", standardUsage: 31000, smartUsage: 21000, saved: 10000 },
    { week: "Week 3", standardUsage: 26000, smartUsage: 16000, saved: 10000 },
    { week: "Week 4", standardUsage: 30000, smartUsage: 18000, saved: 12000 },
  ];

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-sm space-y-4">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center">
            <TrendingDown className="w-5 h-5 text-sky-700" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg">
              Monthly Water Conservation (Liters)
            </h3>
            <p className="text-xs text-slate-500">
              Standard practice vs E-Kisaan Predictive Irrigation
            </p>
          </div>
        </div>

        <span className="text-xs font-black px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 self-start sm:self-center">
          ~35% Overall Reduction
        </span>
      </div>

      {/* Chart Container */}
      <div className="h-72 sm:h-80 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis
              dataKey="week"
              stroke="#64748b"
              fontSize={12}
              tickLine={false}
            />
            <YAxis
              stroke="#64748b"
              fontSize={12}
              tickLine={false}
              tickFormatter={(v) => `${v / 1000}k L`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderRadius: "1rem",
                color: "#ffffff",
                border: "none",
                fontSize: "12px",
                padding: "8px 14px",
              }}
              formatter={(value, name) => [
                `${value.toLocaleString()} Liters`,
                name === "standardUsage"
                  ? "Standard Unscheduled Irrigation"
                  : name === "smartUsage"
                  ? "E-Kisaan Smart Scheduling"
                  : name === "saved"
                  ? "Groundwater Saved"
                  : name,
              ]}
            />
            <Legend
              wrapperStyle={{ paddingTop: "12px", fontSize: "12px" }}
              formatter={(value) =>
                value === "standardUsage"
                  ? "Traditional Practice"
                  : value === "smartUsage"
                  ? "E-Kisaan Predictive Schedule"
                  : value === "saved"
                  ? "Water Saved"
                  : value
              }
            />
            <Bar
              dataKey="standardUsage"
              fill="#94a3b8"
              radius={[6, 6, 0, 0]}
            />
            <Bar
              dataKey="smartUsage"
              fill="#059669"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Cumulative Stats Callout */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-bold text-emerald-950">
            Total Groundwater Saved in Last 30 Days:
          </span>
        </div>
        <span className="text-base font-black text-emerald-700 bg-white px-3 py-1 rounded-xl shadow-xs border border-emerald-200">
          40,500 Liters Saved
        </span>
      </div>
    </div>
  );
}

