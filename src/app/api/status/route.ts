import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Reports which integrations are configured — booleans only, never values. */
export async function GET() {
  return NextResponse.json({
    ai: {
      configured: Boolean(process.env.AI_API_KEY || process.env.GROQ_API_KEY),
      provider: process.env.AI_PROVIDER || "groq",
      model: (process.env.AI_MODEL || "openai/gpt-oss-120b").replace(/\s+/g, ""),
    },
    google: {
      configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    },
    database: { configured: Boolean(process.env.DATABASE_URL) },
  });
}
