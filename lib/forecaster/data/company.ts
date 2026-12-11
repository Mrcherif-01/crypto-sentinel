import "server-only";
// Company story "from day one": the full Wikipedia article (any language edition),
// plus recent headlines for announced plans ("next steps"). Both free, no key.
// Guess: Wikipedia is the best free worldwide source of long-run company history.
// Official filings (SEC EDGAR for US, ESEF/annual reports for EU) are better for recent
// facts and are on the roadmap in PLAN.md.

const UA = { "user-agent": "CryptoSentinel/1.0 (stock research website)" };

export interface CompanyText {
  source: string;
  title: string;
  text: string;
  image?: string | null; // Wikipedia's main picture for the article
  wikidata?: string | null; // e.g. Q312 for Apple, used to find the logo and website
}

/** Full plain-text Wikipedia article for a company name. */
export async function fetchWikipedia(name: string, lang = "en"): Promise<CompanyText | null> {
  const base = `https://${lang}.wikipedia.org/w/api.php`;
  // 1) find the article
  const s = new URL(base);
  s.search = new URLSearchParams({ action: "query", list: "search", srsearch: `${name} company`, srlimit: "1", format: "json" }).toString();
  const sr = (await (await fetch(s, { headers: UA, signal: AbortSignal.timeout(10000) })).json()) as any;
  const title: string | undefined = sr?.query?.search?.[0]?.title;
  if (!title) return null;
  // 2) whole article as plain text
  const e = new URL(base);
  e.search = new URLSearchParams({
    action: "query",
    prop: "extracts|pageimages|pageprops",
    explaintext: "1",
    piprop: "thumbnail",
    pithumbsize: "256",
    ppprop: "wikibase_item",
    titles: title,
    format: "json",
    redirects: "1",
  }).toString();
  const er = (await (await fetch(e, { headers: UA, signal: AbortSignal.timeout(10000) })).json()) as any;
  const page: any = Object.values(er?.query?.pages ?? {})[0];
  if (!page?.extract) return null;
  return {
    source: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    title,
    text: page.extract,
    image: page.thumbnail?.source ?? null,
    wikidata: page.pageprops?.wikibase_item ?? null,
  };
}

/**
 * Company logo, best free source first:
 *  1. logo.dev by ticker, if LOGO_DEV_TOKEN is set (free key, sharp logos),
 *  2. Wikidata "logo image" (P154) from Wikimedia Commons,
 *  3. the company website's icon (Wikidata P856 -> Google's favicon service),
 *  4. Wikipedia's main picture of the article.
 */
export async function findLogo(symbol: string, story: CompanyText | null): Promise<string | null> {
  const token = process.env.LOGO_DEV_TOKEN?.trim();
  if (token) return `https://img.logo.dev/ticker/${encodeURIComponent(symbol.split(".")[0])}?token=${encodeURIComponent(token)}&size=128&format=png`;
  if (story?.wikidata && /^Q\d+$/.test(story.wikidata)) {
    try {
      const res = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${story.wikidata}.json`, { headers: UA, signal: AbortSignal.timeout(10000) });
      const ent: any = Object.values(((await res.json()) as any)?.entities ?? {})[0];
      const logoFile = ent?.claims?.P154?.[0]?.mainsnak?.datavalue?.value;
      if (logoFile) return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(logoFile)}?width=128`;
      const site = ent?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
      if (site) return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(site).hostname)}&sz=128`;
    } catch {}
  }
  return story?.image ?? null;
}

export interface Headline {
  title: string;
  date: string;
  link: string;
}

/** Recent headlines about plans, guidance and launches, via Google News RSS (worldwide). */
export async function fetchPlanHeadlines(name: string, max = 25): Promise<Headline[]> {
  const q = `"${name}" (guidance OR outlook OR plans OR launch OR acquisition OR earnings)`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:90d")}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10000) });
  if (!res.ok) return [];
  return parseRss(await res.text()).slice(0, max);
}

export function parseRss(xml: string): Headline[] {
  const items = xml.split("<item>").slice(1);
  const pick = (s: string, tag: string) =>
    (s.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").trim();
  return items.map((it) => ({
    title: decode(pick(it, "title")),
    date: (() => {
      const d = new Date(pick(it, "pubDate"));
      return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
    })(),
    link: safeUrl(decode(pick(it, "link"))),
  }));
}

function decode(s: string): string {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

/** Only plain https links reach the page (no javascript:, data: or other schemes). */
export function safeUrl(u: string): string {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}
