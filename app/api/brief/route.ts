import { NextResponse } from "next/server";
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

export async function POST(request: Request) {
  // Added with the stocks/forecast work: this route had no limiter, so anyone could spend the Groq quota.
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

    const completion = await getAIClient().chat.completions.create({
      model: getAIModel(),
      temperature: 0.15,
      max_tokens: 1400,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are Crypto Sentinel's market research analyst. Return ONLY valid JSON matching this exact shape:
{"executiveSummary":"2-3 sentence plain-language synthesis","marketSignals":[{"title":"short title","detail":"interpretation grounded in supplied values","direction":"positive|negative|neutral","evidence":"specific supplied metric(s)"}],"newsInsights":[{"headline":"exact supplied headline","source":"publisher","impact":"careful explanation of why it may matter; distinguish fact from interpretation","link":"exact supplied URL","confidence":"low|medium|high"}],"portfolioReadout":[{"symbol":"symbol","observation":"specific portfolio observation","watchpoint":"what to monitor"}],"scenarios":[{"name":"Bullish|Bearish|Neutral","trigger":"observable condition that would support scenario","implication":"conditional implication, no price prediction","invalidation":"what would weaken the scenario"}],"limitations":["explicit data limitation"]}.
Use ONLY supplied JSON. Do not invent facts, prices, events, probabilities or external sources. Use 2-5 market signals, up to 5 news insights, one portfolio entry per supplied position (or empty array), exactly three scenarios, and 2-4 limitations. If no portfolio is provided, marketSignals should still be useful and portfolioReadout must be empty. Confidence means confidence that the headline is relevant to the stated topic, not confidence in future market impact. Keep wording concise, specific and understandable. Do not make investment recommendations.`
        },
        { role: "user", content: JSON.stringify({ generatedAt: new Date().toISOString(), assets, publisherHeadlines: news, portfolio }) }
      ]
    });
    const raw = completion.choices[0]?.message?.content || "{}";
    const parsed = JSON.parse(raw) as BriefReport;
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
      model: getAIModel()
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("GROQ_API_KEY") ? 503 : 500;
    return NextResponse.json({
      error: status === 503 ? "AI briefing is not configured. Add GROQ_API_KEY in Vercel." : "Could not generate the briefing. Check the Groq model, API key and usage limits."
    }, { status });
  }
}
