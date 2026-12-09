import { XMLParser } from "fast-xml-parser";

export type NewsItem = {
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  description: string;
};

const FEEDS = [
  { name: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { name: "Cointelegraph", url: "https://cointelegraph.com/rss" },
  { name: "Bitcoin Magazine", url: "https://bitcoinmagazine.com/.rss/full/" }
];

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  trimValues: true
});

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

async function fetchFeed(feed: { name: string; url: string }): Promise<NewsItem[]> {
  try {
    const response = await fetch(feed.url, {
      headers: { "User-Agent": "CryptoSentinel/1.0 (market news reader)", "Accept": "application/rss+xml, application/xml, text/xml" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 600 }
    });
    if (!response.ok) return [];
    const xml = await response.text();
    const parsed = parser.parse(xml);
    const channel = parsed?.rss?.channel ?? parsed?.feed ?? {};
    const entries = asArray(channel.item ?? channel.entry);
    return entries.slice(0, 12).map((entry: any) => {
      const linkValue = entry.link;
      const link = typeof linkValue === "string" ? linkValue :
        (Array.isArray(linkValue) ? linkValue[0]?.["@_href"] : linkValue?.["@_href"]) ?? "";
      const date = entry.pubDate ?? entry.published ?? entry.updated ?? null;
      const dateValue = date ? new Date(String(date)) : null;
      return {
        title: cleanText(entry.title?.["#text"] ?? entry.title),
        link: String(link),
        source: feed.name,
        publishedAt: dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue.toISOString() : null,
        description: cleanText(entry.description ?? entry.summary ?? entry.content?.["#text"] ?? entry.content).slice(0, 320)
      };
    }).filter((item: NewsItem) => item.title && item.link);
  } catch {
    return [];
  }
}

export async function fetchCryptoNews(limit = 20): Promise<NewsItem[]> {
  const feeds = await Promise.all(FEEDS.map(fetchFeed));
  const unique = new Map<string, NewsItem>();
  for (const item of feeds.flat()) {
    if (!unique.has(item.link)) unique.set(item.link, item);
  }
  return [...unique.values()]
    .sort((a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0))
    .slice(0, limit);
}
