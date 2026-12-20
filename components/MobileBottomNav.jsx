"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Layers,
  Radio,
  Droplets,
  LineChart,
  Bell,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function MobileBottomNav() {
  const pathname = usePathname();
  const { t, alerts } = useApp();

  const unreadAlerts = alerts.filter((a) => !a.isRead).length;

  const items = [
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/fields", label: t.nav.fields, icon: Layers },
    { href: "/sensors", label: t.nav.sensors, icon: Radio },
    { href: "/irrigation", label: t.nav.irrigation, icon: Droplets },
    { href: "/history", label: t.nav.history || "History", icon: LineChart },
    {
      href: "/alerts",
      label: t.nav.alerts,
      icon: Bell,
      badge: unreadAlerts > 0 ? unreadAlerts : null,
    },
  ];

  return (
    <nav
      aria-label="Bottom Navigation Bar"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white/95 backdrop-blur-xl border-t border-emerald-950/10 shadow-[0_-6px_24px_rgba(15,31,23,0.08)] px-2 py-1.5 flex items-center justify-around safe-area-bottom transition-all duration-300"
    >
      {items.map((item) => {
        const isActive = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-2xl transition-all duration-150 relative min-w-[54px] min-h-[46px] ${
              isActive
                ? "bg-emerald-50 text-emerald-800 font-bold"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <div className="relative">
              <Icon
                className={`w-5 h-5 transition-transform ${
                  isActive ? "scale-110 text-emerald-600" : ""
                }`}
              />
              {item.badge && (
                <span className="absolute -top-1.5 -right-2.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white">
                  {item.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] mt-0.5 truncate max-w-[72px] text-center">
              {item.label}
            </span>
            {isActive && (
              <span className="w-1 h-1 bg-emerald-600 rounded-full mt-0.5" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
