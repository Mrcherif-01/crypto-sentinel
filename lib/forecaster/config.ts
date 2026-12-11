// AI providers for the forecast engine: Google Gemini and Groq only.
// Both speak the OpenAI "chat/completions" format, so one small client (llm.ts) serves both.
// Keys are read from the SERVER environment only. Never prefix them with NEXT_PUBLIC_.
// Free-tier limits change often (checked 2026-12-10): treat the notes as hints.

export interface Provider {
  id: string;
  label: string;
  baseUrl: string;
  keyEnv: string;
  /** Comma-separated list: tried in order, the next one is used when a model is out of quota or unknown. */
  model: string;
  freeTier: string;
  /** Can this model take a long prompt? Used to pick who condenses company history. */
  bigContext: boolean;
  /** Extra request fields for this provider (dropped automatically if the API rejects them). */
  extra?: Record<string, unknown>;
  /** Output token budget; thinking models need more. */
  maxTokens?: number;
}

const env = (k: string, d: string) => process.env[k]?.trim() || d;

export function providers(): Provider[] {
  return [
    {
      id: "gemini",
      label: "Google Gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      keyEnv: "GEMINI_API_KEY",
      // Flash-Lite first: on free projects it allows far more requests per day than Flash.
      model: env("GEMINI_MODEL", "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash"),
      freeTier: "Free on Flash-Lite (~15/min, ~500/day). Limits are per Google project (aistudio.google.com/rate-limit).",
      bigContext: true,
      extra: { reasoning_effort: "low" },
    },
    {
      id: "groq",
      label: "Groq",
      baseUrl: "https://api.groq.com/openai/v1",
      keyEnv: "GROQ_API_KEY",
      // The crypto dashboard's GROQ_MODEL is a single model; the forecast engine has its own list.
      model: env("FORECAST_GROQ_MODELS", "openai/gpt-oss-120b,openai/gpt-oss-20b,llama-3.1-8b-instant"),
      freeTier: "About 1,000 requests/day per model on the free plan. Small tokens-per-minute cap.",
      bigContext: false,
      extra: { reasoning_effort: "low" },
    },
  ];
}

export function availableProviders(): Provider[] {
  return providers().filter((p) => process.env[p.keyEnv]?.trim());
}

/** Horizons the website offers, in months. */
export const HORIZONS = [1, 3, 6, 12] as const;
export const DEFAULT_HORIZON_MONTHS = 3;

/** Highest confidence we let any model report. LLMs are over-confident about markets. */
export const MAX_CONFIDENCE = 0.75;

/** Time budget for one forecast on the server (Vercel function limit is set to 60 s). */
export const BUDGET = {
  aiMs: 18_000, // each AI
  historyWaitMs: 8_000, // then fall back to the article's opening, finish the summary in the background
  writeupMs: 7_000,
  totalMs: 52_000,
};

export const DISCLAIMER =
  "This is an estimate produced by AI models from public data. It is not financial advice and not a recommendation to buy or sell. Markets are unpredictable; any decision you take, and its consequences, are your own responsibility.";
