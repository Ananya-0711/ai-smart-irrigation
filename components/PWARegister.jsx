"use client";

import { useEffect } from "react";

export default function PWARegister() {
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      window.location.hostname !== "0.0.0.0"
    ) {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.warn("[E-Kisaan PWA] Service worker registration skipped:", err.message);
      });
    }
  }, []);

  return null;
}
