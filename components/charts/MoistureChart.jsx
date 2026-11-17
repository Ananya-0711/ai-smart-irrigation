"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceArea,
} from "recharts";
import { Droplets, Info } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { THRESHOLDS } from "@/utils/dataProcessing";

export default function MoistureChart({ data }) {
  const { fields, history } = useApp();
  const chartData = data || history?.moistureTrend || [];
  const field1Name = fields[0]?.name || "Field 1";
  const field2Name = fields[1]?.name || "Field 2";

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-950/10 shadow-[0_4px_24px_rgba(15,31,23,0.05)] space-y-4 h-full flex flex-col justify-between">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
            <Droplets className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg">
              7-Day Soil Moisture Trends (%)
            </h3>
            <p className="text-xs text-slate-500">
              Comparing root zone moisture retention across Cotton and Groundnut fields
            </p>
          </div>
        </div>

        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 self-start sm:self-center">
          Target Band: {THRESHOLDS.moisture.optimalMin}% - {THRESHOLDS.moisture.optimalMax}%
        </span>
      </div>

      {/* Chart Container */}
      <div className="h-72 sm:h-80 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis
              dataKey="day"
              stroke="#64748b"
              fontSize={12}
              tickLine={false}
            />
            <YAxis
              stroke="#64748b"
              fontSize={12}
              domain={[10, 60]}
              tickLine={false}
              unit="%"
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
                value === null || value === undefined ? "Unavailable" : `${value}%`,
                name === "field1"
                  ? field1Name
                  : name === "field2"
                  ? field2Name
                  : name,
              ]}
            />
            <Legend
              wrapperStyle={{ paddingTop: "12px", fontSize: "12px" }}
              formatter={(value) =>
                value === "field1"
                  ? field1Name
                  : value === "field2"
                  ? field2Name
                  : value
              }
            />
            <Line
              type="monotone"
              dataKey="field1"
              stroke="#059669"
              strokeWidth={3}
              dot={{ r: 4, fill: "#059669" }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="field2"
              stroke="#d97706"
              strokeWidth={3}
              strokeDasharray="4 4"
              dot={{ r: 4, fill: "#d97706" }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Insight explanation */}
      <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Key Insight:</strong> Thursday&apos;s natural rainfall (15 mm) replenished Cotton root moisture from 39% up to 46%, avoiding an unnecessary 2-hour motor pumping cycle.
        </p>
      </div>
    </div>
  );
}

