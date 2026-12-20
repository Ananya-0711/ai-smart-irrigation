"use client";

import {
  ResponsiveContainer,
  ComposedChart,
  Area,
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
import { getCropMoistureThresholds } from "@/utils/dataProcessing";

export default function MoistureChart({ data, field }) {
  const { fields, activeField, history } = useApp();
  const chartData = data !== undefined ? data : history?.moistureTrend || [];
  const targetField = field || activeField || fields[0];
  const thresholds = getCropMoistureThresholds(
    targetField?.cropType,
    targetField?.growthStage
  );

  const recordedPts = chartData.filter((d) => d.recorded !== null && d.recorded !== undefined);
  const forecastPts = chartData.filter((d) => d.forecast !== null && d.forecast !== undefined);
  const latestRecorded = recordedPts[recordedPts.length - 1]?.recorded;
  const endForecast = forecastPts[forecastPts.length - 1]?.forecast;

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
              Soil Moisture History &amp; Forecast (%)
            </h3>
            <p className="text-xs text-slate-500">
              Recorded sensor readings (solid) and weather-adjusted moisture outlook (dashed)
            </p>
          </div>
        </div>

        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-center">
          Target Band: {thresholds.optimalMin}% – {thresholds.optimalMax}%
        </span>
      </div>

      {/* Chart Container */}
      <div className="h-72 sm:h-80 w-full pt-2">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-500 text-center px-4">
            No soil moisture readings or weather forecast available yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
            >
              <defs>
                <linearGradient id="moistureFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <ReferenceArea
                y1={thresholds.optimalMin}
                y2={thresholds.optimalMax}
                fill="#10b981"
                fillOpacity={0.08}
              />
              <XAxis
                dataKey="day"
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
              />
              <YAxis
                stroke="#64748b"
                fontSize={12}
                domain={[10, 65]}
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
                  name === "recorded"
                    ? "Recorded Moisture"
                    : name === "forecast"
                    ? "Projected Moisture (Forecast)"
                    : name,
                ]}
              />
              <Legend
                wrapperStyle={{ paddingTop: "12px", fontSize: "12px" }}
                formatter={(value) =>
                  value === "recorded"
                    ? "Recorded Moisture"
                    : value === "forecast"
                    ? "Forecast Outlook"
                    : value
                }
              />
              <Area
                type="monotone"
                dataKey="recorded"
                stroke="#059669"
                strokeWidth={3}
                fill="url(#moistureFill)"
                dot={{ r: 4, fill: "#059669" }}
                activeDot={{ r: 6 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="forecast"
                stroke="#0284c7"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={{ r: 3.5, fill: "#0284c7" }}
                activeDot={{ r: 5 }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Dynamic Insight */}
      <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {latestRecorded !== undefined && endForecast !== undefined
            ? `Latest recorded moisture is ${latestRecorded}%. Based on upcoming weather and crop evapotranspiration, projected moisture trends toward ${endForecast}% over the forecast window (shaded green band = ${thresholds.optimalMin}–${thresholds.optimalMax}% target).`
            : recordedPts.length > 0
            ? `Latest recorded moisture is ${latestRecorded}%. Target range for ${targetField?.cropType || "this crop"} is ${thresholds.optimalMin}–${thresholds.optimalMax}%.`
            : "Ingest sensor readings to compare live soil moisture against the target crop band and weather outlook."}
        </p>
      </div>
    </div>
  );
}
