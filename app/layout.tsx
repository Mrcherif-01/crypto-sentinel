import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://crypto-sentinel.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Crypto Sentinel — Market Intelligence",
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
  description: "Cryptocurrency market monitoring, portfolio risk tracking and AI-assisted market intelligence."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        {children}
      </body>
    </html>
  );
}