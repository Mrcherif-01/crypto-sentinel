// How a company's whole story fits in a free model's context:
//   1. split the long text into ~3k-token chunks on paragraph boundaries,
//   2. "map": summarise each chunk into dated, investor-relevant facts,
//   3. "reduce": merge those into one timeline of at most ~700 words,
//   4. cache the result on disk, so each company's history is condensed once,
//      not on every forecast (this is what keeps us inside free daily quotas).
import "server-only";
import { createHash } from "node:crypto";
import { DAY, readCache, writeCache } from "./cache";
import type { LLM } from "./llm";

const CHUNK_CHARS = 12_000; // ~3k tokens

export function chunkText(text: string, size = CHUNK_CHARS): string[] {
  const paras = text.split(/\n{2,}|\n(?==+ )/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const p of paras) {
    // Very long paragraphs get hard-split.
    for (let i = 0; i < p.length; i += size) {
      const piece = p.slice(i, i + size);
      if (cur.length + piece.length + 2 > size && cur) {
        chunks.push(cur);
        cur = "";
      }
      cur += (cur ? "\n\n" : "") + piece;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

const MAP_PROMPT = `You extract facts for a long-term investor. From the text, list the events that matter for the company's business and share price: founding, listing, products, acquisitions, crises, lawsuits, leadership changes, strategy shifts, stated future plans. One line each, starting with the year (or "undated"). Max 15 lines. Facts only, no opinions.`;

const REDUCE_PROMPT = `Merge these fact lists into ONE chronological company timeline, from founding to today, max 700 words. Keep dates. Drop duplicates and trivia. End with a section "Announced plans:" listing stated future plans, if any.`;

export interface Condenser {
  llm: LLM;
  /** Characters per chunk: big-context models read a whole article in one call. */
  chunkChars: number;
}

export async function condenseHistory(
  condensers: Condenser[],
  text: string,
  key: string,
  waitMs = 15_000,
  /** Receives the unfinished summary job when we stop waiting, so the host can let it finish (Next.js `after`). */
  onBackground?: (job: Promise<unknown>) => void,
): Promise<string> {
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 16);
  const cacheKey = `${key}.${hash}`;
  const hit = await readCache<string>("history", cacheKey);
  if (hit) return hit;

  const work = (async () => {
    let last: unknown;
    for (const c of condensers) {
      try {
        const timeline = (await condenseWith(c, text)).slice(0, 8_000);
        await writeCache("history", cacheKey, timeline, 90 * DAY);
        return timeline;
      } catch (e) {
        last = e;
        console.warn(`history: ${c.llm.name} could not condense, trying next: ${(e as Error).message.slice(0, 160)}`);
      }
    }
    throw last ?? new Error("no AI available to condense history");
  })();
  work.catch(() => {}); // a failure after the timeout must not crash the request

  // Don't make people wait: if condensing takes too long, use the article's opening now
  // and let the full summary finish in the background for the next visitor.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const quick = new Promise<string>((res) => {
    timer = setTimeout(() => {
      onBackground?.(work.catch(() => {}));
      res(quickSummary(text));
    }, waitMs);
  });
  try {
    return await Promise.race([work, quick]);
  } catch {
    return quickSummary(text); // every AI failed: the article's opening is still real data
  } finally {
    clearTimeout(timer);
  }
}

/** Opening of the article: who they are, when founded, what they do. No AI needed. */
export function quickSummary(text: string, max = 3500): string {
  const cut = text.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(". ") + 1, 500)).trim();
}

async function condenseWith({ llm, chunkChars }: Condenser, text: string): Promise<string> {
  const chunks = chunkText(text, chunkChars);
  const t = { timeoutMs: 45_000 };
  if (chunks.length === 1) {
    return llm.chat([{ role: "system", content: MAP_PROMPT.replace("Max 15 lines.", "Max 40 lines.") + "\n\n" + REDUCE_PROMPT }, { role: "user", content: chunks[0] }], t);
  }
  const notes = await Promise.all(chunks.map((c) => llm.chat([{ role: "system", content: MAP_PROMPT }, { role: "user", content: c }], t)));
  return llm.chat([{ role: "system", content: REDUCE_PROMPT }, { role: "user", content: notes.join("\n\n---\n\n") }], t);
}
