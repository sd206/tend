const URL_RE = /\bhttps?:\/\/[^\s<>"')\]]+/i;

/** First http(s) URL found in free text, trailing punctuation trimmed. */
export function extractUrl(text: string | null | undefined): string | undefined {
  if (!text) return undefined;
  const m = URL_RE.exec(text);
  if (!m) return undefined;
  return m[0].replace(/[.,;:!?]+$/, '');
}

/** Adds https:// to bare domains; returns undefined for empty or clearly-not-a-link input. */
export function normalizeUrl(input: string | null | undefined): string | undefined {
  const s = (input ?? '').trim();
  if (!s) return undefined;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s)) return `https://${s}`;
  return undefined;
}

export function isSafeHttpUrl(s: string): boolean {
  return /^https?:\/\//i.test(s);
}
