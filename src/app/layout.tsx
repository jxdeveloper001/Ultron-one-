import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ULTRON ONE — The Unified AI Operating System",
  description: "One AI. One operating system. ULTRON coordinates specialized agents, workspace, files, research and automation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
