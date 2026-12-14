import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === "localhost" || h.endsWith(".local") || h === "::1" ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^169\.254\./.test(h) || h === "0.0.0.0"
  );
}

/** Real server-side page analysis: title, meta description, headings, text stats. */
export async function POST(req: NextRequest) {
  let url: string;
  try {
    ({ url } = await req.json());
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol) || isPrivateHost(parsed.hostname)) {
      return NextResponse.json({ error: "Only public http(s) URLs can be analyzed." }, { status: 400 });
    }
    url = parsed.toString();
  } catch {
    return NextResponse.json({ error: "Invalid URL." }, { status: 400 });
  }

  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "ULTRON-ONE/0.2 (+local analysis)" },
      signal: AbortSignal.timeout(12000),
      redirect: "follow",
    });
    const html = (await res.text()).slice(0, 800_000);
    const pick = (re: RegExp) => (html.match(re)?.[1] || "").replace(/\s+/g, " ").trim();
    const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const description =
      pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
      pick(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
    const headings = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)]
      .map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
      .filter(Boolean).slice(0, 10);
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return NextResponse.json({
      url: res.url, status: res.status, ms: Date.now() - started,
      title, description, headings,
      wordCount: text ? text.split(" ").length : 0,
      excerpt: text.slice(0, 1200),
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Could not fetch that page: ${e instanceof Error ? e.message : "network error"}` },
      { status: 502 },
    );
  }
}
