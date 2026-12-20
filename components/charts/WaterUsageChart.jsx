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
import { Droplets, Calendar } from "lucide-react";

export default function WaterUsageChart({ data = [] }) {
  const chartData = Array.isArray(data) ? data : [];
  const totalActual = chartData.reduce((s, d) => s + Number(d.actualLiters || 0), 0);
  const totalForecast = chartData.reduce((s, d) => s + Number(d.scheduledForecastLiters || 0), 0);

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-sm space-y-4">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center">
            <Droplets className="w-5 h-5 text-sky-700" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg">
              Water Usage &amp; Scheduled Irrigation Forecast (Liters)
            </h3>
            <p className="text-xs text-slate-500">
              Recorded irrigation executions vs ML-scheduled upcoming water plan
            </p>
          </div>
        </div>

        <span className="text-xs font-bold px-3 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 self-start sm:self-center">
          Recorded: {Math.round(totalActual).toLocaleString()} L
        </span>
      </div>

      {/* Chart Container */}
      <div className="h-72 sm:h-80 w-full pt-2">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-500 text-center px-4">
            No recorded irrigation events or scheduled forecast for this period yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 12, left: 6, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="label"
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
              />
              <YAxis
                stroke="#64748b"
                fontSize={12}
                tickLine={false}
                tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k L` : `${v} L`)}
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
                  `${Math.round(Number(value || 0)).toLocaleString()} L`,
                  name === "actualLiters"
                    ? "Recorded Water Applied"
                    : name === "scheduledForecastLiters"
                    ? "Scheduled / Forecasted Water"
                    : name,
                ]}
              />
              <Legend
                wrapperStyle={{ paddingTop: "12px", fontSize: "12px" }}
                formatter={(value) =>
                  value === "actualLiters"
                    ? "Recorded Water Applied"
                    : value === "scheduledForecastLiters"
                    ? "Scheduled Forecast"
                    : value
                }
              />
              <Bar
                dataKey="actualLiters"
                fill="#059669"
                radius={[6, 6, 0, 0]}
                maxBarSize={44}
              />
              <Bar
                dataKey="scheduledForecastLiters"
                fill="#0284c7"
                radius={[6, 6, 0, 0]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Real Summary Footer */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700 font-semibold">
          <Calendar className="w-4 h-4 text-sky-600 shrink-0" />
          <span>
            Recorded Applied: <strong>{Math.round(totalActual).toLocaleString()} L</strong> • Upcoming ML Schedule:{" "}
            <strong>{Math.round(totalForecast).toLocaleString()} L</strong>
          </span>
        </div>
        <span className="text-[11px] text-slate-500 font-medium">
          Actual usage is logged only from executed irrigation events
        </span>
      </div>
    </div>
  );
}
