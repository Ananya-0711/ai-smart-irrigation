"use client";

import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Thermometer, Sun } from "lucide-react";

export default function TemperatureTrendChart({ data = [] }) {
  const chartData = Array.isArray(data) ? data : [];
  const forecastPts = chartData.filter(
    (d) => d.forecastTempMax !== null && d.forecastTempMax !== undefined
  );
  const avgForecastTemp = forecastPts.length
    ? (
        forecastPts.reduce((s, d) => s + Number(d.forecastTempMax), 0) /
        forecastPts.length
      ).toFixed(1)
    : null;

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
              Temperature, Humidity &amp; Weather Forecast
            </h3>
            <p className="text-xs text-slate-500">
              Recorded sensor temp &amp; humidity (solid) + OpenWeatherMap forecast (dashed/bars)
            </p>
          </div>
        </div>

        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 self-start sm:self-center">
          History + Forecast
        </span>
      </div>

      {/* Chart */}
      <div className="h-72 sm:h-80 w-full pt-2">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-500 text-center px-4">
            No temperature &amp; humidity readings or forecast available yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="day"
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
              />
              <YAxis
                yAxisId="temp"
                orientation="left"
                stroke="#d97706"
                fontSize={12}
                domain={[10, 48]}
                tickLine={false}
                unit="°C"
              />
              <YAxis
                yAxisId="hum"
                orientation="right"
                stroke="#0284c7"
                fontSize={12}
                domain={[0, 100]}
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
                formatter={(value, name) => {
                  if (value === null || value === undefined) return ["Unavailable", name];
                  if (name === "temp") return [`${value} °C`, "Recorded Temp"];
                  if (name === "humidity") return [`${value} %`, "Recorded Humidity"];
                  if (name === "forecastTempMax") return [`${value} °C`, "Forecast Max Temp"];
                  if (name === "forecastHumidity") return [`${value} %`, "Forecast Humidity"];
                  return [value, name];
                }}
              />
              <Legend
                wrapperStyle={{ paddingTop: "12px", fontSize: "12px" }}
                formatter={(value) => {
                  if (value === "temp") return "Recorded Temp (°C)";
                  if (value === "humidity") return "Recorded Humidity (%)";
                  if (value === "forecastTempMax") return "Forecast Max Temp (°C)";
                  if (value === "forecastHumidity") return "Forecast Humidity (%)";
                  return value;
                }}
              />
              <Bar
                yAxisId="hum"
                dataKey="forecastHumidity"
                fill="#bae6fd"
                radius={[4, 4, 0, 0]}
                maxBarSize={26}
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="temp"
                stroke="#d97706"
                strokeWidth={3}
                dot={{ r: 4, fill: "#d97706" }}
                activeDot={{ r: 6 }}
                connectNulls
              />
              <Line
                yAxisId="hum"
                type="monotone"
                dataKey="humidity"
                stroke="#0284c7"
                strokeWidth={3}
                dot={{ r: 4, fill: "#0284c7" }}
                activeDot={{ r: 6 }}
                connectNulls
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="forecastTempMax"
                stroke="#f59e0b"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={{ r: 4, fill: "#f59e0b" }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <Sun className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {avgForecastTemp
            ? `Upcoming OpenWeatherMap daily highs average ${avgForecastTemp}°C. Left axis shows Temperature (°C); right axis shows Humidity (%).`
            : "Live weather forecast and recorded temperature/humidity help estimate crop evapotranspiration."}
        </p>
      </div>
    </div>
  );
}
