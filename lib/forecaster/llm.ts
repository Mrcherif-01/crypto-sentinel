import "server-only";
import type { Provider } from "./config";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  /** Give up after this long (whole call, retries included). Speed beats completeness. */
  timeoutMs?: number;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

/** Anything that can answer a chat. Real providers and the offline demo both implement it. */
export interface LLM {
  name: string;
  chat(messages: ChatMessage[], opts?: ChatOptions): Promise<string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const parseDelay = (res: Response, body: string): number | null => {
  const h = Number(res.headers.get("retry-after"));
  if (Number.isFinite(h) && h > 0) return h;
  const m = body.match(/retryDelay"?\s*:\s*"?(\d+(?:\.\d+)?)s/) ?? body.match(/try again in (\d+(?:\.\d+)?)s/i);
  return m ? Number(m[1]) : null;
};

// Models that ran out of quota (or don't exist): skipped for an hour, then tried again
// (the server runs for days, so nothing may be blocked forever).
const exhaustedUntil = new Map<string, number>();
const exhausted = {
  has: (id: string) => (exhaustedUntil.get(id) ?? 0) > Date.now(),
  add: (id: string) => exhaustedUntil.set(id, Date.now() + 60 * 60_000),
};
// Models hit by a per-minute limit: skipped until this time instead of sleeping.
const cooldown = new Map<string, number>();
const MAX_WAIT_S = 4; // never sleep longer than this on a rate limit

export class TimeoutError extends Error {}
// Providers that can't work right now (bad key, plan not activated): skipped for 10 minutes.
const disabledUntil = new Map<string, { why: string; until: number }>();
const disabled = {
  has: (id: string) => (disabledUntil.get(id)?.until ?? 0) > Date.now(),
  get: (id: string) => disabledUntil.get(id)?.why ?? "",
  set: (id: string, why: string) => disabledUntil.set(id, { why, until: Date.now() + 10 * 60_000 }),
};

/** For tests. */
export function resetProviderState() {
  exhaustedUntil.clear();
  disabledUntil.clear();
  cooldown.clear();
}

/** Short, plain error for people; the full text stays in out/<SYMBOL>.json. */
export function friendlyError(msg: string): string {
  const skipped = msg.match(/skipped \((.*)\)$/);
  if (skipped) return skipped[1];
  if (/HTTP 402|subscription|billing|budget/i.test(msg)) return "free plan not activated on this account";
  if (/HTTP 401|HTTP 403|invalid api key|unauthori[sz]ed|forbidden/i.test(msg)) return "key rejected: check the server key";
  if (/too slow/i.test(msg)) return "too slow, skipped to keep things fast";
  if (/rate limited/i.test(msg)) return "busy (per-minute limit), skipped to keep things fast";
  if (/out of quota|HTTP 429|exceeded/i.test(msg)) return "free quota used up for now: try again later or tomorrow";
  if (/HTTP 404|not found|unavailable for free|does not exist/i.test(msg)) return "model not available right now";
  if (/ran out of output tokens/i.test(msg)) return "the AI spent its whole answer budget thinking (try another model)";
  if (/instead of data|address or service changed/i.test(msg)) return "service address changed or service closed";
  if (/JSON|no usable/i.test(msg)) return "the AI's answer could not be read";
  if (/fetch failed|ENOTFOUND|ECONN|network/i.test(msg)) return "network error";
  if (/api key|apikey|token|credential/i.test(msg)) return "key rejected: check the server key";
  return "the AI service returned an error";
}

/** Defence in depth for anything logged or stored: never let something shaped like a key through. */
export const redactKeys = (s: string) => s.replace(/\b(AIza[0-9A-Za-z_-]{20,}|gsk_[0-9A-Za-z]{16,}|sk-[0-9A-Za-z_-]{16,}|Bearer\s+[0-9A-Za-z._~+/=-]{12,})/g, "[redacted]");

export function providerLLM(p: Provider): LLM {
  const key = process.env[p.keyEnv]!;
  const models = p.model.split(",").map((m) => m.trim()).filter(Boolean);

  async function call(body: Record<string, unknown>, deadline: number): Promise<string> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const left = deadline - Date.now();
      if (left <= 0) throw new TimeoutError(`${p.id}: too slow, skipped`);
      let res: Response;
      try {
        res = await fetch(`${p.baseUrl}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(left),
        });
      } catch (e) {
        if ((e as Error).name === "TimeoutError" || (e as Error).name === "AbortError") throw new TimeoutError(`${p.id}: too slow (over ${Math.round(left / 1000)}s), skipped`);
        throw e;
      }
      if (res.ok) {
        const body = await res.text();
        let data: any;
        try {
          data = JSON.parse(body);
        } catch {
          throw new HttpError(502, `${p.id}: the service answered "${body.slice(0, 40).trim()}" instead of data (address or service changed?)`);
        }
        const choice = data?.choices?.[0];
        const text = choice?.message?.content;
        if (typeof text !== "string" || !text.trim()) {
          throw new Error(
            choice?.finish_reason === "length"
              ? `${p.id}: ran out of output tokens before answering (thinking model?)`
              : `${p.id}: empty answer (finish_reason ${choice?.finish_reason ?? "?"})`,
          );
        }
        return text;
      }
      const raw = await res.text();
      const detail = raw.replace(/\s+/g, " ").slice(0, 400);
      if (res.status === 429) {
        const delay = parseDelay(res, raw);
        const daily = /per ?day|PerDay|daily/i.test(raw);
        // Short wait that fits in the time left: wait. Anything longer: don't sleep, move on.
        if (!daily && delay != null && delay <= MAX_WAIT_S && delay * 1000 < deadline - Date.now()) {
          await sleep(delay * 1000 + 200);
          continue;
        }
        if (!daily) cooldown.set(`${p.id}/${body.model}`, Date.now() + (delay ?? 60) * 1000);
        throw new HttpError(429, `${p.id}/${body.model} ${daily ? "out of quota" : "rate limited"}: ${detail}`, daily);
      }
      if (res.status >= 500 && attempt < 1 && deadline - Date.now() > 3000) {
        await sleep(800);
        continue;
      }
      throw new HttpError(res.status, `${p.id}/${body.model} HTTP ${res.status}: ${detail}`);
    }
    throw new HttpError(503, `${p.id}: no answer after retries`);
  }

  async function oneModel(model: string, messages: ChatMessage[], opts: ChatOptions, deadline: number): Promise<string> {
    const base: Record<string, unknown> = {
      model,
      messages,
      temperature: opts.temperature ?? 0.2,
      // Generous: reasoning models (Gemini 3.x, gpt-oss) spend output tokens on thinking first.
      max_tokens: opts.maxTokens ?? p.maxTokens ?? 4000,
    };
    const full: Record<string, unknown> = { ...base, ...(p.extra ?? {}), ...(opts.json ? { response_format: { type: "json_object" } } : {}) };
    try {
      return await call(full, deadline);
    } catch (e) {
      if (e instanceof TimeoutError) throw e;
      // A thinking model used its whole budget on thinking: one more try with twice the room.
      if (/ran out of output tokens/.test((e as Error).message)) return await call({ ...full, max_tokens: (full.max_tokens as number) * 2 }, deadline);
      // A 400 is often "JSON mode failed" or "unknown parameter": retry once as plain text,
      // without the provider extras. The caller pulls the JSON out of the text itself.
      if (e instanceof HttpError && e.status === 400) return await call(base, deadline);
      throw e;
    }
  }

  return {
    name: `${p.id}:${models[0]}`,
    async chat(messages, opts = {}) {
      if (disabled.has(p.id)) throw new Error(`${p.id}: skipped (${disabled.get(p.id)})`);
      const deadline = Date.now() + (opts.timeoutMs ?? 60_000);
      let last: unknown;
      for (const model of models) {
        const id = `${p.id}/${model}`;
        if (exhausted.has(id)) continue;
        if ((cooldown.get(id) ?? 0) > Date.now()) {
          last = new HttpError(429, `${id} rate limited (cooling down)`);
          continue;
        }
        try {
          return await oneModel(model, messages, opts, deadline);
        } catch (e) {
          last = e;
          if (e instanceof TimeoutError) throw e;
          const status = e instanceof HttpError ? e.status : 0;
          if (status === 401 || status === 402 || status === 403) {
            const why = friendlyError((e as Error).message);
            disabled.set(p.id, why);
            console.warn(`forecast: ${p.label}: ${why}. Skipping it for 10 minutes.`);
            throw e;
          }
          // A thinking model that still ran out of room: try the provider's next model for this
          // answer (not remembered, since a router like openrouter/free picks a different model each time).
          if (/ran out of output tokens/.test((e as Error).message) && models.indexOf(model) < models.length - 1) {
            console.warn(`  … ${id} was still thinking when it ran out of room, trying the next ${p.id} model`);
            continue;
          }
          if (status === 429 && !(e as HttpError).daily) continue; // per-minute limit: next model now, this one later
          if (status === 429 || status === 404 || (status === 400 && /model/i.test((e as Error).message))) {
            exhausted.add(id);
            if (models.indexOf(model) < models.length - 1) console.warn(`  … ${id} unavailable (${status}), switching to next ${p.id} model`);
            continue;
          }
          throw e;
        }
      }
      const err = last ?? new Error(`${p.id}: all models out of quota earlier in this run`);
      if (models.every((m) => exhausted.has(`${p.id}/${m}`))) disabled.set(p.id, friendlyError((err as Error).message));
      throw err;
    },
  };
}

class HttpError extends Error {
  status: number;
  daily: boolean;
  constructor(status: number, message: string, daily = false) {
    super(message);
    this.status = status;
    this.daily = daily;
  }
}

/** Try each LLM in order until one answers. Used for the cheap condensing steps. */
export function fallbackLLM(llms: LLM[]): LLM {
  return {
    name: llms.map((l) => l.name).join(" > "),
    async chat(messages, opts) {
      let last: unknown;
      for (const l of llms) {
        try {
          return await l.chat(messages, opts);
        } catch (e) {
          last = e;
          console.warn(`  ! ${l.name} failed, trying next: ${(e as Error).message.slice(0, 120)}`);
        }
      }
      throw last ?? new Error("no LLM available");
    },
  };
}

/** Pull the JSON object out of a model answer (handles ``` fences, <think> blocks, extra prose). */
export function extractJson(text: string): unknown {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "");
  // Try every "{" as a start, longest balanced object first.
  for (let start = clean.indexOf("{"); start >= 0; start = clean.indexOf("{", start + 1)) {
    let depth = 0;
    let inStr = false;
    for (let i = start; i < clean.length; i++) {
      const ch = clean[i];
      if (inStr) {
        if (ch === "\\") i++;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        try {
          const o = JSON.parse(clean.slice(start, i + 1));
          if (o && typeof o === "object" && "direction" in o) return o;
        } catch {}
        break;
      }
    }
  }
  throw new Error(`no usable JSON in answer: "${text.replace(/\s+/g, " ").slice(0, 120)}"`);
}
