import type { Metadata } from "next";
import SiteNav from "@/components/SiteNav";
import TrackCheck from "@/components/TrackCheck";

export const metadata: Metadata = { title: "Track record check (owner) — Crypto Sentinel", robots: { index: false, follow: false } };

export default function TrackCheckPage() {
  return (
    <main className="about-shell">
      <SiteNav />
      <div className="about-wrap">
        <section className="ms-stocks-hero">
          <div className="about-kicker"><span /> OWNER TOOLS · NOT PUBLIC DATA</div>
          <h1>Is the track record <em>working?</em></h1>
          <p>Paste the site&apos;s CRON_SECRET (from Vercel → Settings → Environment Variables). It stays in this tab only and is sent to this site, nowhere else.</p>
        </section>
        <TrackCheck />
      </div>
    </main>
  );
}
