import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JALGUARD — NRW Command Platform · NeuraHack 2026",
  description:
    "Decision-support command platform for municipal water loss & leak prioritization: multi-role intelligence fusion, honest uncertainty, and human-owned case workflow.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
