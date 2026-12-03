import "@fontsource/silkscreen/400.css";
import "@fontsource/space-grotesk/400.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { officialLogo } from "./brand";
import "./globals.css";

export const metadata: Metadata = {
  title: "PIXBIT WORLDS",
  description: "A community-driven digital pixel universe.",
  icons: { icon: { url: officialLogo, type: "image/jpeg" } },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-black font-sans text-white">{children}</body>
    </html>
  );
}
