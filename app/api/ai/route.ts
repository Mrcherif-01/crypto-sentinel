"use client";

import { NextResponse } from "next/server";
import { getAIClient, getAIModel } from "@/lib/ai";
import { retrieveKnowledge } from "@/lib/knowledge";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 2000) : "";
    if (!question) return NextResponse.json({error:"Enter a question first."},{status:400});

    const assets = Array.isArray(body.assets) ? body.assets.slice(0, 12) : [];
    const news = Array.isArray(body.news) ? body.news.slice(0, 8) : [];
    const knowledge = retrieveKnowledge(question, 4);
    const client = getAIClient();

    const completion = await client.chat.completions.create({
      model: getAIModel(),
      temperature: 0.3,
      max_tokens: 900,
      messages: [
        {role:"system",content:"You are Crypto Sentinel, a cautious cryptocurrency market intelligence assistant. Analyze only the data supplied. Distinguish observations from hypotheses, state uncertainty, do not promise returns, and do not give personalized financial advice. If evidence is insufficient, say so. Structure the response with Market read, Risks, Scenarios and What to watch."},
        {role:"user",content:JSON.stringify({question,marketSnapshot:assets,recentHeadlines:news,retrievedReferenceNotes:knowledge.map(k=>({title:k.title,content:k.content}))})}
      ]
    });

    const answer = completion.choices[0]?.message?.content;
    return NextResponse.json({answer:typeof answer==="string"&&answer.trim()?answer:"The model returned an empty response."});
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("GROQ_API_KEY") ? 503 : 500;
    return NextResponse.json({error:status===503?"AI is not configured. Add GROQ_API_KEY in Vercel project settings.": "AI analysis failed. Check your Groq model and API configuration."},{status});
  }
}
