import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
/** Groq Orpheus text-to-speech (groq.com, preview model). Honest 501 without a key. */
export async function POST(req: NextRequest) {
  const key = process.env.AI_API_KEY || process.env.GROQ_API_KEY;
  if (!key) return NextResponse.json({ configured: false, error: "Groq key awaiting configuration." }, { status: 501 });
  const { text } = await req.json().catch(() => ({ text: "" }));
  if (!text || typeof text !== "string") return NextResponse.json({ error: "text required" }, { status: 400 });
  const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.GROQ_TTS_MODEL || "canopylabs/orpheus-v1-english",
      voice: process.env.GROQ_TTS_VOICE || "troy",
      input: text.slice(0, 1000), response_format: "wav",
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return NextResponse.json({ configured: true, error: data?.error?.message || `Groq HTTP ${res.status}` }, { status: 502 });
  }
  return new NextResponse(await res.arrayBuffer(), { headers: { "content-type": "audio/wav" } });
}
