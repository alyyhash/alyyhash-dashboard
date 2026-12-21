import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AlyyHash Dashboard",
  description: "Schedule and track posts across the AlyyHash Instagram network",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
