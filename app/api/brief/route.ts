import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { crossSiteRefusal, rateLimit, readJson } from "@/lib/security";
import { getAIClient, getAIModel } from "@/lib/ai";

export const dynamic = "force-dynamic";

type BriefReport = {
  executiveSummary: string;
  marketSignals: { title: string; detail: string; direction: "positive" | "negative" | "neutral"; evidence: string }[];
  newsInsights: { headline: string; source: string; impact: string; link: string; confidence: "low" | "medium" | "high" }[];
  portfolioReadout: { symbol: string; observation: string; watchpoint: string }[];
  scenarios: { name: string; trigger: string; implication: string; invalidation: string }[];
  limitations: string[];
};

const FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];

function apiErrorInfo(error: unknown) {
  const e = error as { status?: number; code?: string; type?: string; message?: string; request_id?: string };
  return { status: Number(e?.status) || 0, code: String(e?.code || e?.type || ""), message: String(e?.message || "Unknown Groq error"), requestId: e?.request_id };
}

function clientError(status: number, code: string) {
  if (status === 401 || status === 403) return { status: 503, error: "Groq authentication failed. Check that GROQ_API_KEY is valid and active in Vercel Production." };
  if (status === 429) return { status: 503, error: "Groq rate limit or quota reached for the available models. Wait for the limit to reset, or check usage in Groq Console." };
  if (status === 404 || code.toLowerCase().includes("model")) return { status: 503, error: "The configured Groq model is unavailable. Set GROQ_MODEL to openai/gpt-oss-120b or openai/gpt-oss-20b in Vercel." };
  if (status >= 500) return { status: 503, error: "Groq is temporarily unavailable. Please retry in a moment." };
  return { status: 502, error: "Groq rejected the briefing request. Check the configured model and its JSON response-format support." };
}

export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;
  const limited = await rateLimit(request, [{ name: "brief-min", max: 6, windowS: 60 }, { name: "brief-day", max: 80, windowS: 86_400 }]);
  if (limited) return limited;

  try {
    const body = await readJson(request, 40_000);
    const assets = Array.isArray(body.assets) ? body.assets.slice(0, 12) : [];
    const news = Array.isArray(body.news) ? body.news.slice(0, 10) : [];
    const portfolio = Array.isArray(body.portfolio) ? body.portfolio.slice(0, 12) : [];
    if (!assets.length) return NextResponse.json({ error: "Live market data is required." }, { status: 400 });

    const messages = [
      {
        role: "system" as const,
        content: `You are Crypto Sentinel's market research analyst. Return ONLY valid JSON matching this exact shape:
{"executiveSummary":"2-3 sentence plain-language synthesis","marketSignals":[{"title":"short title","detail":"interpretation grounded in supplied values","direction":"positive|negative|neutral","evidence":"specific supplied metric(s)"}],"newsInsights":[{"headline":"exact supplied headline","source":"publisher","impact":"careful explanation of why it may matter; distinguish fact from interpretation","link":"exact supplied URL","confidence":"low|medium|high"}],"portfolioReadout":[{"symbol":"symbol","observation":"specific portfolio observation","watchpoint":"what to monitor"}],"scenarios":[{"name":"Bullish|Bearish|Neutral","trigger":"observable condition that would support scenario","implication":"conditional implication, no price prediction","invalidation":"what would weaken the scenario"}],"limitations":["explicit data limitation"]}.
Use ONLY supplied JSON. Do not invent facts, prices, events, probabilities or external sources. Use 2-5 market signals, up to 5 news insights, one portfolio entry per supplied position (or empty array), exactly three scenarios, and 2-4 limitations. If no portfolio is provided, marketSignals should still be useful and portfolioReadout must be empty. Confidence means confidence that the headline is relevant to the stated topic, not confidence in future market impact. Keep wording concise, specific and understandable. Do not make investment recommendations.`
      },
      { role: "user" as const, content: JSON.stringify({ generatedAt: new Date().toISOString(), assets, publisherHeadlines: news, portfolio }) }
    ];

    const client = getAIClient();
    const configured = getAIModel();
    const models = [...new Set([configured, ...FALLBACK_MODELS])];
    let raw = "";
    let usedModel = "";
    let lastError: unknown;

    for (const model of models) {
      try {
        const completion = await client.chat.completions.create({
          model,
          temperature: 0.15,
          max_tokens: 1400,
          response_format: { type: "json_object" },
          messages,
        });
        raw = completion.choices[0]?.message?.content || "";
        if (!raw.trim()) throw new Error("Groq returned an empty briefing.");
        usedModel = model;
        break;
      } catch (error) {
        lastError = error;
        const info = apiErrorInfo(error);
        console.error("[brief] Groq model attempt failed", { model, status: info.status, code: info.code, requestId: info.requestId });
        // Invalid credentials are project-wide; retrying other model IDs cannot fix them.
        if (info.status === 401 || info.status === 403) break;
      }
    }

    if (!usedModel) {
      const info = apiErrorInfo(lastError);
      const mapped = clientError(info.status, info.code);
      console.error("[brief] all Groq models failed", { status: info.status, code: info.code, requestId: info.requestId });
      return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    }

    let parsed: BriefReport;
    try {
      parsed = JSON.parse(raw) as BriefReport;
    } catch {
      console.error("[brief] Groq returned invalid JSON", { model: usedModel, preview: raw.slice(0, 180) });
      return NextResponse.json({ error: "Groq responded, but the briefing format was invalid. Please generate it again." }, { status: 502 });
    }

    const brief: BriefReport = {
      executiveSummary: String(parsed.executiveSummary || "The available snapshot does not support a clear directional conclusion."),
      marketSignals: Array.isArray(parsed.marketSignals) ? parsed.marketSignals.slice(0, 5) : [],
      newsInsights: Array.isArray(parsed.newsInsights) ? parsed.newsInsights.slice(0, 5) : [],
      portfolioReadout: Array.isArray(parsed.portfolioReadout) ? parsed.portfolioReadout.slice(0, 12) : [],
      scenarios: Array.isArray(parsed.scenarios) ? parsed.scenarios.slice(0, 3) : [],
      limitations: Array.isArray(parsed.limitations) ? parsed.limitations.slice(0, 4) : ["AI output is limited to the data supplied in this request."]
    };

    return NextResponse.json({
      brief,
      generatedAt: new Date().toISOString(),
      evidence: { marketAssets: assets.length, publisherHeadlines: news.length, portfolioPositions: portfolio.length },
      model: usedModel
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("GROQ_API_KEY")) {
      return NextResponse.json({ error: "Groq is not configured. Add a valid GROQ_API_KEY to Vercel Production." }, { status: 503 });
    }
    console.error("[brief] unexpected briefing error", error);
    return NextResponse.json({ error: "The briefing could not be prepared because of an unexpected server error. Check Vercel runtime logs." }, { status: 500 });
  }
}
