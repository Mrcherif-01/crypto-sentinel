"use client";
// Small "track record" strip on every forecast card: how the AIs did so far on this horizon,
// and whether THIS forecast is being saved for public scoring.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Target } from "lucide-react";
import type { TrackInfo } from "@/lib/track/record";
import type { TrackStats } from "@/lib/track/stats";
import { MIN_RESULTS } from "@/lib/track/stats";

type Props = { symbol: string; horizon: number; track?: TrackInfo | null; demo?: boolean };

export default function TrackBadge({ symbol, horizon, track, demo }: Props) {
  const [s, setS] = useState<(TrackStats & { storage?: string }) | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/track/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d && setS(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const g = s?.groups?.[String(horizon)];
  const ai = g?.predictors.find((p) => p.key === "combined");
  const mom = g?.predictors.find((p) => p.key === "momentum");
  const summary = !s
    ? "Loading results…"
    : g && g.n && ai && mom
      ? `On ${g.n} scored ${horizon}-month forecast${g.n > 1 ? "s" : ""} the AIs were right ${ai.ratePct}% of the time (momentum rule: ${mom.ratePct}%).${g.n < MIN_RESULTS ? " Still too few to judge." : ""}`
      : `No ${horizon}-month forecast has reached its end date yet.${s.nextDue ? ` First results expected on ${s.nextDue}.` : ""}`;

  const own = demo
    ? "Demo forecasts are never saved or scored."
    : !track
      ? "This forecast is not part of the track record."
      : track.saved
        ? `This forecast is saved as it is and will be scored in public on ${track.dueDate}.`
        : `An earlier ${horizon}-month forecast for ${symbol} (made ${track.madeOn}) is already being tracked until ${track.dueDate}. This one is shown but not counted, so no stock is counted twice.`;

  return (
    <aside className="ms-track-badge" aria-label="Track record">
      <Target size={16} aria-hidden />
      <div>
        <b>Track record{s?.demo ? " (DEMO data)" : ""}</b>
        <span>{summary}</span>
        <span>{own}</span>
      </div>
      <Link href={`/track-record?h=${horizon}`}>See every result →</Link>
    </aside>
  );
}
