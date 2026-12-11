// Default stocks shown on the Stocks page and the landing page. Any other listed stock
// in the world can be found with the search bar (Yahoo Finance symbols).
export interface DefaultStock {
  symbol: string;
  name: string;
  region: "United States" | "Europe" | "Asia & rest of world";
}

export const DEFAULT_STOCKS: DefaultStock[] = [
  { symbol: "AAPL", name: "Apple", region: "United States" },
  { symbol: "MSFT", name: "Microsoft", region: "United States" },
  { symbol: "NVDA", name: "NVIDIA", region: "United States" },
  { symbol: "AMZN", name: "Amazon", region: "United States" },
  { symbol: "GOOGL", name: "Alphabet (Google)", region: "United States" },
  { symbol: "META", name: "Meta Platforms", region: "United States" },
  { symbol: "TSLA", name: "Tesla", region: "United States" },
  { symbol: "JPM", name: "JPMorgan Chase", region: "United States" },
  { symbol: "MC.PA", name: "LVMH", region: "Europe" },
  { symbol: "ASML.AS", name: "ASML", region: "Europe" },
  { symbol: "SAP.DE", name: "SAP", region: "Europe" },
  { symbol: "AIR.PA", name: "Airbus", region: "Europe" },
  { symbol: "TTE.PA", name: "TotalEnergies", region: "Europe" },
  { symbol: "NESN.SW", name: "Nestlé", region: "Europe" },
  { symbol: "SHEL.L", name: "Shell", region: "Europe" },
  { symbol: "NOVO-B.CO", name: "Novo Nordisk", region: "Europe" },
  { symbol: "7203.T", name: "Toyota", region: "Asia & rest of world" },
  { symbol: "0700.HK", name: "Tencent", region: "Asia & rest of world" },
  { symbol: "TSM", name: "TSMC", region: "Asia & rest of world" },
  { symbol: "005930.KS", name: "Samsung Electronics", region: "Asia & rest of world" },
  { symbol: "RELIANCE.NS", name: "Reliance Industries", region: "Asia & rest of world" },
  { symbol: "SHOP.TO", name: "Shopify", region: "Asia & rest of world" },
  { symbol: "PETR4.SA", name: "Petrobras", region: "Asia & rest of world" },
  { symbol: "BHP.AX", name: "BHP", region: "Asia & rest of world" },
];

export const REGIONS = ["United States", "Europe", "Asia & rest of world"] as const;

export const SYMBOL_HELP =
  "Tickers use Yahoo Finance suffixes: none for US, .PA Paris, .DE Xetra, .AS Amsterdam, .L London, .SW Swiss, .MI Milan, .T Tokyo, .HK Hong Kong, .NS India, .KS Korea, .TO Toronto, .SA Brazil, .AX Australia.";

export function normalizeSymbol(raw: string): string {
  return decodeURIComponent(raw).trim().toUpperCase();
}

export function formatMoney(n: number, currency = "USD"): string {
  if (!Number.isFinite(n)) return "—";
  const digits = n >= 1000 ? 0 : n >= 100 ? 2 : n >= 1 ? 2 : 4;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD", maximumFractionDigits: digits, minimumFractionDigits: Math.min(2, digits) }).format(n);
  } catch {
    return n.toFixed(digits) + " " + currency;
  }
}
