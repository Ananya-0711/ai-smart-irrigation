"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import Header from "./Header";
import MobileBottomNav from "./MobileBottomNav";
import FloatingSarvamAssistant from "./FloatingSarvamAssistant";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";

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

  const hasValidSession = Boolean(
    isMounted &&
      farmer?.isLoggedIn &&
      ekisaanApi.getToken() &&
      !ekisaanApi.getToken().startsWith("local_session_")
  );

  useEffect(() => {
    if (!isMounted) return;

    if (!isAuthOrLandingPage && !hasValidSession) {
      router.push("/login");
    } else if (
      isAuthOrLandingPage &&
      hasValidSession &&
      (pathname === "/login" || pathname === "/register")
    ) {
      router.push("/dashboard");
    }
  }, [isMounted, isAuthOrLandingPage, hasValidSession, pathname, router]);

  if (isAuthOrLandingPage) {
    return <div className="min-h-screen ek-canvas">{children}</div>;
  }

  // Prevent flash of internal pages when unauthenticated
  if (isMounted && !hasValidSession) {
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
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 md:pb-8">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <MobileBottomNav />

        {/* Global Floating AI Assistant (Authenticated Farmer Pages Only) */}
        <FloatingSarvamAssistant />
      </div>
    </div>
  );
}

