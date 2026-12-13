import Link from "next/link";
import RiskNotice from "./RiskNotice";

export default function SiteFooter() {
  return (
    <footer className="ms-footer">
      <RiskNotice variant="footer" />
      <div className="ms-footer-row">
        <span>CRYPTO SENTINEL © {new Date().getFullYear()}</span>
        <span>Forecast engine: concept & design by Cherif · built with Claude</span>
        <span>Market data: Yahoo Finance · Binance Spot</span>
        <Link href="/#credits">Credits & how it works</Link>
      </div>
      <div className="cs-giant" aria-hidden>SENTINEL</div>
    </footer>
  );
}
