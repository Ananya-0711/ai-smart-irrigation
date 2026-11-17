"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import Header from "./Header";
import MobileBottomNav from "./MobileBottomNav";
import { useApp } from "@/context/AppContext";

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isSidebarCollapsed, farmer } = useApp();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Pages that don't need the internal dashboard sidebar shell (e.g. login, register, landing)
  const isAuthOrLandingPage =
    pathname === "/" || pathname === "/login" || pathname === "/register";

  useEffect(() => {
    if (!isMounted) return;

    if (!isAuthOrLandingPage && (!farmer || !farmer.isLoggedIn)) {
      router.push("/");
    } else if (
      isAuthOrLandingPage &&
      farmer?.isLoggedIn &&
      (pathname === "/" || pathname === "/login")
    ) {
      router.push("/dashboard");
    }
  }, [isMounted, isAuthOrLandingPage, farmer?.isLoggedIn, pathname, router]);

  if (isAuthOrLandingPage) {
    return <div className="min-h-screen ek-canvas">{children}</div>;
  }

  // Prevent flash of internal pages when unauthenticated
  if (isMounted && (!farmer || !farmer.isLoggedIn)) {
    return <div className="min-h-screen ek-canvas" />;
  }

  return (
    <div className="min-h-screen ek-canvas flex flex-col">
      {/* Persistent Responsive Sidebar */}
      <Sidebar />

      {/* Main Content Container */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? "md:pl-20" : "md:pl-64"
        }`}
      >
        {/* Top Header */}
        <Header />

        {/* Dynamic Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 md:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <MobileBottomNav />
      </div>
    </div>
  );
}

