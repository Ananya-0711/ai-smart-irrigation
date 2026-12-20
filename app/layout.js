import "./globals.css";
import { AppProvider } from "@/context/AppContext";
import AppShell from "@/components/AppShell";
import PWARegister from "@/components/PWARegister";

export const metadata = {
  title: "E-Kisaan - Smart Irrigation & Predictive Water Management",
  description:
    "AI-Powered Smart Irrigation System for Predictive Water Management and Crop Optimization. Designed for Indian farmers in Kannada, Hindi, and English.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full">
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-slate-50 text-slate-900 antialiased selection:bg-emerald-200"
      >
        <AppProvider>
          <PWARegister />
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}

