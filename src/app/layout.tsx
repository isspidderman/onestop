import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "OneStop — One profile. Multiple universities.", template: "%s · OneStop" },
  description: "Apply to multiple Indian universities from one profile. Each university keeps its own form; OneStop fills in what you've already told us.",
};

export const viewport: Viewport = { themeColor: "#0a1733", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
