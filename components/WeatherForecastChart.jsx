"use client";

import { useMemo } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
  BarController,
  LineController,
} from "chart.js";
import { Chart } from "react-chartjs-2";
import { CloudRain } from "lucide-react";
import { useApp } from "@/context/AppContext";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  BarController,
  LineController,
  Tooltip,
  Legend,
  Filler
);

export default function WeatherForecastChart({
  dailyForecast = [],
  language = "en",
  sevenDaySupported = false,
}) {
  const { t } = useApp();
  const dT = t.dashboardUI || {};
  const labels = useMemo(
    () =>
      dailyForecast.map((d) =>
        d.dateLabel ? `${d.dayLabel} (${d.dateLabel})` : d.dayLabel || d.date
      ),
    [dailyForecast]
  );

  const rainfallData = useMemo(
    () => dailyForecast.map((d) => Number(d.expectedRainfallMm ?? 0)),
    [dailyForecast]
  );

  const maxTempData = useMemo(
    () => dailyForecast.map((d) => Number(d.tempMax ?? 0)),
    [dailyForecast]
  );

  const minTempData = useMemo(
    () => dailyForecast.map((d) => Number(d.tempMin ?? 0)),
    [dailyForecast]
  );

  const copy = {
    title: dT.chartTitle || "Rainfall & Temperature Forecast",
    subtitle: `${dailyForecast.length}d • ${dT.chartSubtitle || "OpenWeatherMap weather outlook"}`,
    rainLabel: dT.expectedRainMm || "Expected Rain (mm)",
    maxTempLabel: dT.maxTempC || "Max Temp (°C)",
    minTempLabel: dT.minTempC || "Min Temp (°C)",
    empty: dT.chartEmpty || "Weather forecast chart data is currently unavailable.",
  };

  if (!dailyForecast || dailyForecast.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 text-center text-sm text-slate-500">
        {copy.empty}
      </div>
    );
  }

  const data = {
    labels,
    datasets: [
      {
        type: "bar",
        label: copy.rainLabel,
        data: rainfallData,
        backgroundColor: "rgba(59, 130, 246, 0.78)",
        hoverBackgroundColor: "rgba(37, 99, 235, 0.92)",
        borderRadius: 6,
        borderSkipped: false,
        barPercentage: 0.48,
        yAxisID: "yRain",
        order: 2,
      },
      {
        type: "line",
        label: copy.maxTempLabel,
        data: maxTempData,
        borderColor: "#d97706",
        backgroundColor: "rgba(245, 158, 11, 0.14)",
        pointBackgroundColor: "#f59e0b",
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2.5,
        tension: 0.35,
        yAxisID: "yTemp",
        order: 1,
      },
      {
        type: "line",
        label: copy.minTempLabel,
        data: minTempData,
        borderColor: "#64748b",
        borderDash: [4, 4],
        pointBackgroundColor: "#64748b",
        pointRadius: 2.5,
        borderWidth: 1.5,
        tension: 0.35,
        yAxisID: "yTemp",
        order: 1,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: "index",
      intersect: false,
    },
    plugins: {
      legend: {
        position: "top",
        align: "end",
        labels: {
          usePointStyle: true,
          boxWidth: 8,
          boxHeight: 8,
          padding: 14,
          color: "#334155",
          font: {
            size: 11,
            weight: "600",
          },
        },
      },
      tooltip: {
        backgroundColor: "#0f172a",
        titleColor: "#f8fafc",
        bodyColor: "#e2e8f0",
        padding: 10,
        cornerRadius: 10,
        callbacks: {
          label: (ctx) => {
            const val = ctx.parsed.y;
            if (ctx.dataset.yAxisID === "yRain") {
              return ` ${ctx.dataset.label}: ${val} mm`;
            }
            return ` ${ctx.dataset.label}: ${val}°C`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: {
          display: false,
        },
        ticks: {
          color: "#475569",
          font: {
            size: 11,
            weight: "600",
          },
        },
      },
      yRain: {
        type: "linear",
        position: "left",
        beginAtZero: true,
        suggestedMax: 10,
        title: {
          display: true,
          text: "Rain (mm)",
          color: "#2563eb",
          font: { size: 11, weight: "700" },
        },
        grid: {
          color: "rgba(148, 163, 184, 0.16)",
        },
        ticks: {
          color: "#2563eb",
          font: { size: 11 },
        },
      },
      yTemp: {
        type: "linear",
        position: "right",
        title: {
          display: true,
          text: "Temp (°C)",
          color: "#d97706",
          font: { size: 11, weight: "700" },
        },
        grid: {
          drawOnChartArea: false,
        },
        ticks: {
          color: "#b45309",
          font: { size: 11 },
          callback: (value) => `${value}°`,
        },
      },
    },
  };

  return (
    <section
      aria-label={`${copy.title}: ${copy.subtitle}`}
      className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
            <CloudRain className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              {copy.title}
            </h3>
            <p className="text-xs text-slate-500">{copy.subtitle}</p>
          </div>
        </div>
      </div>

      <div className="h-56 sm:h-64 w-full">
        <Chart type="bar" data={data} options={options} />
      </div>
      <p className="sr-only">
        {`Chart showing daily expected rainfall in millimeters as blue bars and daily maximum and minimum temperatures in degrees Celsius across ${dailyForecast.length} days.`}
      </p>
    </section>
  );
}
