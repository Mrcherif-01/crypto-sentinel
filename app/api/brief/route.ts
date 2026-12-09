import { NextResponse } from "next/server";
import { getAIClient, getAIModel } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const assets = Array.isArray(body.assets) ? body.assets.slice(0, 12) : [];
    const news = Array.isArray(body.news) ? body.news.slice(0, 10) : [];
    const portfolio = Array.isArray(body.portfolio) ? body.portfolio.slice(0, 12) : [];
    if (!assets.length) return NextResponse.json({ error: "Live market data is required." }, { status: 400 });

    const completion = await getAIClient().chat.completions.create({
      model: getAIModel(),
      temperature: 0.2,
      max_tokens: 900,
      messages: [
        {
          role: "system",
          content: "You are Crypto Sentinel's daily market briefing analyst. Use only the supplied JSON evidence. Write a concise briefing with headings: Market snapshot, Headlines to verify, Portfolio exposure, Scenarios to monitor, Data limitations. Cite publisher names and quote headline titles when discussing news. Separate measured facts from interpretation. If there is no relevant evidence, say so. Do not invent events, prices, probabilities, or predictions. This is informational research, not personalized investment advice."
        },
        {
          role: "user",
          content: JSON.stringify({ generatedAt: new Date().toISOString(), assets, publisherHeadlines: news, portfolio })
        }
      ]
    });
    return NextResponse.json({
      brief: completion.choices[0]?.message?.content || "The model returned an empty briefing.",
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
