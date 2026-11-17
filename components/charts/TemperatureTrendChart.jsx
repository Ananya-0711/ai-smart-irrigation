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
} from "recharts";
import { Thermometer, Sun } from "lucide-react";

export default function TemperatureTrendChart({ data }) {
  const chartData = data || [
    { day: "Mon", temp: 29.2, humidity: 68 },
    { day: "Tue", temp: 30.1, humidity: 65 },
    { day: "Wed", temp: 29.8, humidity: 70 },
    { day: "Thu", temp: 27.5, humidity: 82 },
    { day: "Fri", temp: 28.0, humidity: 75 },
    { day: "Sat", temp: 29.5, humidity: 69 },
    { day: "Sun (Today)", temp: 28.5, humidity: 74 },
  ];

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-sm space-y-4">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
            <Thermometer className="w-5 h-5 text-amber-700" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg">
              Temperature & Humidity History
            </h3>
            <p className="text-xs text-slate-500">
              Daily ambient weather patterns influencing crop evapotranspiration
            </p>
          </div>
        </div>

        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 self-start sm:self-center">
          Weekly Micro-Climate
        </span>
      </div>

      {/* Chart */}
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
              domain={[20, 90]}
              tickLine={false}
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
                name === "temp" ? `${value} °C` : `${value} %`,
                name === "temp" ? "Air Temperature" : "Relative Humidity",
              ]}
            />
            <Legend
              wrapperStyle={{ paddingTop: "12px", fontSize: "12px" }}
              formatter={(value) =>
                value === "temp"
                  ? "Temperature (°C)"
                  : "Air Humidity (%)"
              }
            />
            <Line
              type="monotone"
              dataKey="temp"
              stroke="#d97706"
              strokeWidth={3}
              dot={{ r: 4, fill: "#d97706" }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="humidity"
              stroke="#0284c7"
              strokeWidth={3}
              dot={{ r: 4, fill: "#0284c7" }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <Sun className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          High humidity (74%–82%) combined with moderate temperatures reduces overall water evaporation from leaf canopies.
        </p>
      </div>
    </div>
  );
}

