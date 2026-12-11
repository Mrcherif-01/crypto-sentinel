// Animated background for the landing page: trade arrows and candles rising and falling.
// Pure CSS animation (no JavaScript), switched off for people who prefer reduced motion.
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

export default function MarketBackdrop() {
  const r = rng(20261211);
  const arrows = Array.from({ length: 34 }, (_, i) => {
    const up = r() > 0.42;
    return {
      up,
      left: `${(i / 34) * 100 + r() * 2.5}%`,
      size: 10 + Math.round(r() * 26),
      dur: `${9 + r() * 12}s`,
      delay: `${-r() * 20}s`,
      opacity: 0.15 + r() * 0.45,
    };
  });
  const candles = Array.from({ length: 64 }, () => {
    const up = r() > 0.45;
    return { up, h: 18 + Math.round(r() * 70), wick: 10 + Math.round(r() * 30), dur: `${2.4 + r() * 3}s`, delay: `${-r() * 4}s` };
  });
  return (
    <div className="ms-backdrop" aria-hidden>
      <div className="ms-grid-glow" />
      {arrows.map((a, i) => (
        <span
          key={i}
          className={"ms-arrow " + (a.up ? "up" : "down")}
          style={{ left: a.left, fontSize: a.size, animationDuration: a.dur, animationDelay: a.delay, opacity: a.opacity }}
        >
          {a.up ? "▲" : "▼"}
        </span>
      ))}
      <div className="ms-candles">
        {candles.map((c, i) => (
          <span key={i} className={"ms-candle " + (c.up ? "up" : "down")} style={{ height: c.h, animationDuration: c.dur, animationDelay: c.delay, ["--wick" as string]: `${c.wick}px` }} />
        ))}
      </div>
    </div>
  );
}
