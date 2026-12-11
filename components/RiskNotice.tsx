import { ShieldAlert } from "lucide-react";

/** The site-wide warning. Shown on every page that touches forecasts or markets. */
export default function RiskNotice({ variant = "inline" }: { variant?: "inline" | "footer" | "banner" }) {
  if (variant === "footer") {
    return (
      <p className="ms-risk-footer" role="note">
        <ShieldAlert size={13} aria-hidden /> AI forecasts are estimates, not financial advice. You make your own decisions and you are responsible for them. Never invest money you cannot afford to lose.
      </p>
    );
  }
  return (
    <aside className={"ms-risk " + (variant === "banner" ? "ms-risk-banner" : "")} role="note" aria-label="Risk warning">
      <ShieldAlert size={20} aria-hidden />
      <div>
        <b>The AI makes an estimate. The decision is yours.</b>
        <p>
          Forecasts on this site are produced automatically by AI models (Google Gemini and Groq) from public data. They can be wrong, sometimes badly.
          They are not financial advice and not a recommendation to buy, sell or hold anything. Any investment decision, and its consequences, is your own
          responsibility. Past performance does not predict future results. If you are unsure, talk to a licensed financial adviser.
        </p>
      </div>
    </aside>
  );
}
