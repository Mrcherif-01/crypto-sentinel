import OpenAI from "openai";

/**
 * Groq exposes an OpenAI-compatible API. Keep this client server-side only;
 * never import this module from a client component.
 */
export function getAIClient(): OpenAI {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("AI is not configured. Add GROQ_API_KEY to the server environment.");
  }

  return new OpenAI({
    apiKey,
    baseURL: "https://api.groq.com/openai/v1",
  });
}

export function getAIModel(): string {
  return process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b";
}