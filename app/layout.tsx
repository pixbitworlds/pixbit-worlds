import "@fontsource/silkscreen/400.css";
import "@fontsource/space-grotesk/400.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { officialLogo } from "./brand";
import { SiteHeader } from "./site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: "PIXBIT",
  description: "A community-driven digital pixel universe.",
  applicationName: "PIXBIT",
  openGraph: {
    siteName: "PIXBIT",
    title: "PIXBIT",
    description: "A community-driven digital pixel universe.",
    type: "website",
  },
  icons: {
    icon: { url: officialLogo, type: "image/jpeg", sizes: "1254x1254" },
    apple: { url: "/logo/pixbit-180.png", sizes: "180x180", type: "image/png" },
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="bg-black font-sans text-white" id="top">
        <a className="skip-link" href="#main">Skip to content</a>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
