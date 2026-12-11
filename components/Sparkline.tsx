export default function Sparkline({ values, up, width = 96, height = 30 }: { values: number[]; up: boolean; width?: number; height?: number }) {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length < 2) return <svg width={width} height={height} aria-hidden />;
  const lo = Math.min(...v), hi = Math.max(...v);
  const X = (i: number) => (i / (v.length - 1)) * (width - 2) + 1;
  const Y = (x: number) => height - 2 - ((x - lo) / (hi - lo || 1)) * (height - 4);
  const d = v.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`).join("");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="ms-spark">
      <path d={`${d}L${width - 1},${height}L1,${height}Z`} fill={up ? "#62e6b5" : "#ff7185"} opacity=".12" />
      <path d={d} fill="none" stroke={up ? "#62e6b5" : "#ff7185"} strokeWidth="1.6" />
    </svg>
  );
}
