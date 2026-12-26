import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TwiggyGenie — AI Food Ordering",
  description: "Order safely with TwiggyGenie powered by MCP",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
