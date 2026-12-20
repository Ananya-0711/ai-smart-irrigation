"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sprout,
  LayoutDashboard,
  Tractor,
  Layers,
  Radio,
  Droplets,
  Bell,
  LineChart,
  User,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
  Volume2,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    t,
    farmer,
    logout,
    alerts,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    isMobileMenuOpen,
    setIsMobileMenuOpen,
  } = useApp();

  const unreadAlertsCount = alerts.filter((a) => !a.isRead).length;

  const navItems = [
    {
      label: t.nav.dashboard,
      href: "/dashboard",
      icon: LayoutDashboard,
    },
    {
      label: t.nav.farms,
      href: "/farms",
      icon: Tractor,
    },
    {
      label: t.nav.fields,
      href: "/fields",
      icon: Layers,
    },
    {
      label: t.nav.sensors,
      href: "/sensors",
      icon: Radio,
    },
    {
      label: t.nav.irrigation,
      href: "/irrigation",
      icon: Droplets,
    },
    {
      label: t.nav.advisor || "Sarvam AI Advisor",
      href: "/advisor",
      icon: Sparkles,
      badge: "AI",
      badgeColor: "bg-emerald-600 text-white font-bold",
    },
    {
      label: t.nav.alerts,
      href: "/alerts",
      icon: Bell,
      badge: unreadAlertsCount > 0 ? unreadAlertsCount : null,
      badgeColor: "bg-rose-500 text-white",
    },
    {
      label: t.nav.history,
      href: "/history",
      icon: LineChart,
    },
    {
      label: t.nav.profile,
      href: "/profile",
      icon: User,
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0b1d15] text-slate-100 border-r border-emerald-950/80 select-none shadow-xl">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-emerald-900/50">
        <Link
          href="/dashboard"
          className="flex items-center gap-3 min-w-0 flex-1 group"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 via-emerald-500 to-lime-400 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/25 shrink-0 group-hover:scale-105 transition-transform">
            <Sprout className="w-6 h-6 stroke-[2.4]" />
          </div>
          {!isSidebarCollapsed && (
            <div className="flex flex-col min-w-0 flex-1 leading-tight">
              <span className="text-xl font-black tracking-tight text-white flex items-center gap-1.5">
                E-Kisaan
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-400/15 text-emerald-300 border border-emerald-400/25">
                  AI
                </span>
              </span>
              <span className="text-[11px] font-medium text-emerald-300/75 leading-snug break-words mt-0.5">
                {t.tagline}
              </span>
            </div>
          )}
        </Link>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(false)}
          className="md:hidden shrink-0 p-2 text-emerald-200/70 hover:text-white rounded-xl hover:bg-emerald-900/50"
          aria-label={t.closeMenu}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Desktop collapse toggle */}
        <button
          type="button"
          onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          className="hidden md:flex shrink-0 p-1.5 text-emerald-200/60 hover:text-white rounded-xl hover:bg-emerald-900/50 transition-colors"
          title={isSidebarCollapsed ? t.sidebarExpand : t.sidebarCollapse}
        >
          {isSidebarCollapsed ? (
            <ChevronRight className="w-5 h-5" />
          ) : (
            <ChevronLeft className="w-5 h-5" />
          )}
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setIsMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-semibold text-sm transition-all duration-150 relative group ${
                isActive
                  ? "bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-950/50 ring-1 ring-emerald-400/30"
                  : "text-emerald-100/75 hover:bg-emerald-900/40 hover:text-white"
              } ${isSidebarCollapsed ? "justify-center px-2" : ""}`}
              title={isSidebarCollapsed ? item.label : undefined}
            >
              <Icon
                className={`w-5 h-5 shrink-0 transition-transform duration-150 ${
                  isActive
                    ? "text-white"
                    : "text-emerald-400/80 group-hover:text-emerald-300 group-hover:scale-105"
                }`}
              />

              {!isSidebarCollapsed && (
                <span className="flex-1 truncate">{item.label}</span>
              )}

              {item.badge && !isSidebarCollapsed && (
                <span
                  className={`px-2 py-0.5 text-[11px] font-black rounded-full ${item.badgeColor}`}
                >
                  {item.badge}
                </span>
              )}

              {item.badge && isSidebarCollapsed && (
                <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-[#0b1d15]" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Farmer Profile Footer */}
      <div className="p-3 border-t border-emerald-900/50">
        <div
          className={`flex items-center gap-3 p-2.5 rounded-2xl bg-emerald-950/70 border border-emerald-800/50 ${
            isSidebarCollapsed ? "justify-center" : ""
          }`}
        >
          <div className="relative w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 font-black flex items-center justify-center shrink-0 border border-emerald-400/30">
            {farmer.name ? farmer.name.charAt(0) : "K"}
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0b1d15]" />
          </div>

          {!isSidebarCollapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {farmer.name || t.farmerDefault}
              </p>
              <p className="text-[11px] text-emerald-300/80 truncate">
                {farmer.village ? `${farmer.village}, ${farmer.district}` : t.locationDefault}
              </p>
            </div>
          )}

          {!isSidebarCollapsed && (
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push("/");
              }}
              className="p-1.5 text-emerald-200/60 hover:text-rose-400 rounded-xl hover:bg-emerald-900/50 transition-colors"
              title={t.nav.logout}
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop / Tablet Persistent Sidebar */}
      <aside
        className={`hidden md:block fixed top-0 bottom-0 left-0 z-30 transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? "w-20" : "w-64"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (with Backdrop) */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          {/* Drawer Content */}
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-slate-900 shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}

