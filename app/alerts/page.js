"use client";

import { useState } from "react";
import {
  Bell,
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCheck,
  CheckCircle2,
  Filter,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import AlertCard from "@/components/AlertCard";

export default function AlertsPage() {
  const { alerts, markAllAlertsAsRead, t } = useApp();
  const alertT = t.alertSection;

  const [filter, setFilter] = useState("ALL"); // ALL, CRITICAL, WARNING, INFO

  const unreadCount = alerts.filter((a) => !a.isRead).length;

  const filteredAlerts = alerts.filter((a) => {
    if (filter === "ALL") return true;
    if (filter === "CRITICAL") return a.severity === "Critical";
    if (filter === "WARNING") return a.severity === "Warning";
    if (filter === "INFO") return a.severity === "Information";
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-800 flex items-center justify-center">
              <Bell className="w-5 h-5 text-rose-700" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                {alertT.title}
                {unreadCount > 0 && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500 text-white font-extrabold">
                    {unreadCount} {alertT.unread}
                  </span>
                )}
              </h1>
              <p className="text-xs text-slate-500">
                {alertT.subtitle}
              </p>
            </div>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllAlertsAsRead}
            className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs sm:text-sm border border-slate-200 transition-all flex items-center gap-2 shrink-0 self-stretch sm:self-auto justify-center"
          >
            <CheckCheck className="w-4 h-4 text-emerald-600" />
            <span>{alertT.markAllRead}</span>
          </button>
        )}
      </div>

      {/* Severity Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "ALL", label: `${alertT.allAlerts} (${alerts.length})` },
          {
            id: "CRITICAL",
            label: `${alertT.critical} (${
              alerts.filter((a) => a.severity === "Critical").length
            })`,
          },
          {
            id: "WARNING",
            label: `${alertT.warning} (${
              alerts.filter((a) => a.severity === "Warning").length
            })`,
          },
          {
            id: "INFO",
            label: `${alertT.info} (${
              alerts.filter((a) => a.severity === "Information").length
            })`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
              filter === tab.id
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Alert Cards List */}
      {filteredAlerts.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 space-y-2">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <h3 className="font-bold text-slate-900 text-base">
            No Active Alerts
          </h3>
          <p className="text-xs text-slate-500">{alertT.noAlerts}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAlerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} />
          ))}
        </div>
      )}
    </div>
  );
}

