export const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT"] as const;
export type MarketAsset = {
  symbol: string; baseAsset: string; price: number; change24h: number;
  high24h: number; low24h: number; volume: number; quoteVolume: number;
  trades: number; updatedAt: string;
};
export function prettySymbol(symbol: string) { return symbol.replace("USDT", "/USDT"); }
export function riskLevel(score: number) { return score >= 70 ? "High" : score >= 35 ? "Moderate" : "Lower"; }
export function formatPrice(value: number) {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {style:"currency",currency:"USD",maximumFractionDigits:value>=100?2:value>=1?3:6}).format(value);
}
export function formatCompact(value: number) {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {notation:"compact",maximumFractionDigits:2}).format(value);
}