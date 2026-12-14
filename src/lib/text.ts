const STOP = new Set("the a an and or of to in is are was were for on with as by at from this that it be has have had not but".split(" "));

export function summarize(text: string, maxSentences = 3): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "No extractable text.";
  const sentences = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  if (sentences.length <= maxSentences) return clean.slice(0, 600);
  const freq = new Map<string, number>();
  for (const w of clean.toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [])
    if (!STOP.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  const scored = sentences.map((s, i) => ({
    s: s.trim(), i,
    score: (s.toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [])
      .reduce((sum, w) => sum + (freq.get(w) || 0), 0) / Math.max(1, s.split(" ").length),
  }));
  return scored.sort((a, b) => b.score - a.score).slice(0, maxSentences)
    .sort((a, b) => a.i - b.i).map((x) => x.s).join(" ").slice(0, 800);
}

export function analyzeText(text: string) {
  const words = text.match(/\S+/g) || [];
  const sentences = text.match(/[^.!?]+[.!?]+/g) || [];
  const freq = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [])
    if (!STOP.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  const keywords = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  return {
    characters: text.length, words: words.length, sentences: sentences.length,
    readingMinutes: Math.max(1, Math.round(words.length / 200)), keywords,
  };
}

export function classifyFile(name: string, mime: string, text: string): string {
  const n = name.toLowerCase(); const t = text.toLowerCase();
  if (mime.startsWith("image/")) return "Image";
  if (mime.startsWith("audio/")) return "Audio";
  if (mime.startsWith("video/")) return "Video";
  if (/\.(csv|xlsx?|tsv)$/.test(n)) return "Spreadsheet / Data";
  if (/\.(js|ts|tsx|jsx|py|java|c|cpp|html|css|json)$/.test(n)) return "Code";
  if (/\b(invoice|payment|total|amount due|receipt)\b/.test(t)) return "Finance document";
  if (/\b(contract|agreement|terms|signature)\b/.test(t)) return "Legal document";
  if (/\b(research|study|abstract|methodology|findings)\b/.test(t)) return "Research document";
  if (/\b(meeting|agenda|minutes|action items)\b/.test(t)) return "Meeting notes";
  if (n.endsWith(".pdf")) return "PDF document";
  return "Document";
}

/** Best-effort text extraction from a PDF binary (uncompressed text streams). */
export function extractPdfText(buf: ArrayBuffer): string {
  const raw = new TextDecoder("latin1").decode(buf);
  const parts: string[] = [];
  const tj = /\((?:\\.|[^()\\])*\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = tj.exec(raw)) !== null) {
    parts.push(m[0].slice(1, m[0].lastIndexOf(")"))
      .replace(/\\([()\\])/g, "$1").replace(/\\n/g, " "));
  }
  const joined = parts.join(" ").replace(/\s+/g, " ").trim();
  return joined.length > 40 ? joined : "";
}

export async function hashFile(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
