import type { Metadata } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/geist-mono";
import "./globals.css";
import "./market.css";
import "./theme.css";
import ScrollCoin from "@/components/ScrollCoin";
import SiteNav from "@/components/SiteNav";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://crypto-sentinel.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Crypto Sentinel — Crypto, stocks and AI forecasts",
  description: "Live cryptocurrency market monitoring, portfolio risk tracking and AI-powered market intelligence.",
  applicationName: "Crypto Sentinel",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg", apple: "/icon.svg" },
  alternates: { canonical: "/" },
  openGraph: {
    title: "Crypto Sentinel — Market Intelligence",
    description: "Monitor crypto markets, understand risk and explore evidence-based scenarios.",
    url: siteUrl,
    siteName: "Crypto Sentinel",
    type: "website"
  },
  robots: { index: true, follow: true }
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Crypto Sentinel",
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  url: siteUrl,
  description: "AI-assisted cryptocurrency market monitoring, portfolio tracking, risk analysis and market intelligence.",
  featureList: [
    "Live cryptocurrency market data and price charts",
    "Watchlists, portfolio tracking and threshold alerts",
    "Cryptocurrency market news from publisher RSS feeds",
    "AI-assisted market, news, risk and scenario analysis",
    "Optional Supabase authentication and cloud workspace synchronization"
  ]
};

const structuredDataJson = JSON.stringify(structuredData).replace(/</g, "\\u003c");

export const viewport = { themeColor: "#141110", viewportFit: "cover" as const };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredDataJson }} />
        <ScrollCoin />
        <SiteNav />
        <div className="cs-page">{children}</div>
      </body>
    </html>
  );
}