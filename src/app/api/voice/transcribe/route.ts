import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
/** Groq Whisper speech-to-text (groq.com). Honest 501 without a key. */
export async function POST(req: NextRequest) {
  const key = process.env.AI_API_KEY || process.env.GROQ_API_KEY;
  if (!key) return NextResponse.json({ configured: false, error: "Groq key awaiting configuration." }, { status: 501 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "audio file required" }, { status: 400 });
  const body = new FormData();
  body.append("file", file, file.name || "voice.webm");
  body.append("model", process.env.GROQ_STT_MODEL || "whisper-large-v3");
  body.append("response_format", "json");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST", headers: { authorization: `Bearer ${key}` }, body,
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return NextResponse.json({ configured: true, error: data?.error?.message || `Groq HTTP ${res.status}` }, { status: 502 });
  return NextResponse.json({ configured: true, text: data?.text || "" });
}
