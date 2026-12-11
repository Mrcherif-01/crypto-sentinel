import { NextResponse } from "next/server";
import { crossSiteRefusal, rateLimit, readJson } from "@/lib/security";
import { getAIClient, getAIModel } from "@/lib/ai";
import { retrieveKnowledge } from "@/lib/knowledge";

export const dynamic = "force-dynamic";

type AgentResult = { role: string; analysis: string };

async function runAgent(role: string, instruction: string, context: unknown): Promise<AgentResult> {
  const client = getAIClient();
  const result = await client.chat.completions.create({
    model: getAIModel(),
    temperature: 0.2,
    max_tokens: 450,
    messages: [
      { role: "system", content: `You are the ${role} specialist in Crypto Sentinel's multi-agent research desk. ${instruction} Only use supplied evidence. Clearly label uncertainty. Never issue personalized investment advice or claim certainty.` },
      { role: "user", content: JSON.stringify(context) }
    ]
  });
  return { role, analysis: result.choices[0]?.message?.content || "Insufficient evidence." };
}

export async function POST(request: Request) {
  // Added with the stocks/forecast work: this route had no limiter, so anyone could spend the Groq quota.
  const refused = crossSiteRefusal(request);
  if (refused) return refused;
  const limited = await rateLimit(request, [{ name: "ai-min", max: 6, windowS: 60 }, { name: "ai-day", max: 80, windowS: 86_400 }]);
  if (limited) return limited;
  try {
    const body = await readJson(request, 40_000);
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 2000) : "";
    if (!question) return NextResponse.json({ error: "Enter a question first." }, { status: 400 });

    const assets = Array.isArray(body.assets) ? body.assets.slice(0, 12) : [];
    const news = Array.isArray(body.news) ? body.news.slice(0, 8) : [];
    const references = retrieveKnowledge(question, 4).map(k => ({ title: k.title, content: k.content }));
    const context = { question, marketSnapshot: assets, recentHeadlines: news, referenceNotes: references };

    // Specialist agents analyze the same evidence independently.
    const [market, newsAgent, risk, scenario] = await Promise.all([
      runAgent("Market Analyst", "Assess price action, breadth, volume and observable technical context.", context),
      runAgent("News Intelligence Analyst", "Assess the supplied headlines, their tone and plausible market relevance. Do not infer facts absent from headlines.", context),
      runAgent("Risk Analyst", "Identify volatility, concentration, liquidity and data-quality risks. State what cannot be measured from the supplied snapshot.", context),
      runAgent("Scenario Analyst", "Construct conditional bullish, bearish and neutral scenarios with triggers and invalidation conditions. Do not assign unsupported probabilities.", context)
    ]);

    // Coordinator reconciles specialist outputs into one user-facing briefing.
    const client = getAIClient();
    const final = await client.chat.completions.create({
      model: getAIModel(),
      temperature: 0.25,
      max_tokens: 1100,
      messages: [
        { role: "system", content: "You are the Coordinator Agent of Crypto Sentinel. Synthesize specialist findings without inventing evidence. Resolve contradictions explicitly. Format the answer with: Executive read, Market analyst, News intelligence, Risk assessment, Bullish / bearish / neutral scenarios, What to monitor next. Explain data gaps. This is informational analysis, not personalized financial advice." },
        { role: "user", content: JSON.stringify({ question, specialists: [market, newsAgent, risk, scenario] }) }
      ]
    });
    return NextResponse.json({
      answer: final.choices[0]?.message?.content || "The coordinator returned an empty response.",
      agents: [market, newsAgent, risk, scenario].map(a => a.role),
      mode: "multi-agent"
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("GROQ_API_KEY") ? 503 : 500;
    return NextResponse.json({
      error: status === 503 ? "AI is not configured. Add GROQ_API_KEY in Vercel project settings." : "Multi-agent analysis failed. Check the Groq API key, model availability and usage limits."
    }, { status });
  }
}
