import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SYSTEM =
  "You are ULTRON, the central intelligence of ULTRON ONE, a personal AI operating system. " +
  "Be direct, precise and honest. Never claim an integration is connected unless told it is.";

/**
 * AI provider abstraction. Primary provider: Groq (groq.com — NOT xAI's Grok).
 * Also supports other OpenAI-compatible APIs and Google Gemini through env
 * configuration. Without an API key it returns an honest
 * awaiting-configuration response — it never fabricates an AI reply.
 */
export async function POST(req: NextRequest) {
  const key = process.env.AI_API_KEY || process.env.GROQ_API_KEY;
  const provider = (process.env.AI_PROVIDER || "groq").toLowerCase();
  if (!key) {
    return NextResponse.json(
      { configured: false, error: "AI provider awaiting configuration. Set AI_PROVIDER, AI_API_KEY and AI_MODEL in .env.local." },
      { status: 501 },
    );
  }
  const { message, history } = await req.json().catch(() => ({ message: "" }));
  if (!message || typeof message !== "string") {
    return NextResponse.json({ error: "message is required" }, { status: 400 });
  }
  try {
    if (provider === "gemini") {
      const model = (process.env.AI_MODEL || "gemini-2.0-flash").replace(/\s+/g, "");
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM }] },
            contents: [{ role: "user", parts: [{ text: message }] }],
          }),
          signal: AbortSignal.timeout(60000),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
      const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
      return NextResponse.json({ configured: true, provider, model, text });
    }
    // Groq (groq.com) is OpenAI-compatible; same path serves openai/openrouter/etc.
    const base =
      process.env.AI_BASE_URL ||
      (provider === "groq" ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1");
    const model =
      (process.env.AI_MODEL || (provider === "groq" ? "openai/gpt-oss-120b" : "gpt-4o-mini")).replace(/\s+/g, "");
    const messages = [
      { role: "system", content: SYSTEM },
      ...(Array.isArray(history) ? history.slice(-10) : []),
      { role: "user", content: message },
    ];
    const res = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages }),
      signal: AbortSignal.timeout(60000),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Provider HTTP ${res.status}`);
    return NextResponse.json({
      configured: true, provider, model,
      text: data?.choices?.[0]?.message?.content || "",
    });
  } catch (e) {
    return NextResponse.json(
      { configured: true, error: e instanceof Error ? e.message : "AI request failed" },
      { status: 502 },
    );
  }
}
