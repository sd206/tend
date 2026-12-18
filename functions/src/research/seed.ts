/** Builds research seeds; best-effort page fetch for shared links. No Firebase imports. */
import type { Idea } from '../shared/model';
import type { IdeaSeed } from './prompt';

export const PAGE_FETCH_TIMEOUT_MS = 6000;
export const PAGE_FETCH_MAX_BYTES = 512 * 1024;
export const PAGE_TEXT_MAX_CHARS = 6000;

const VIDEO_HOSTS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'vimeo.com', 'tiktok.com'];

export function isVideoUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\.|^m\./, '');
    return VIDEO_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/**
 * Basic SSRF guard: only http(s), no credentials, no localhost / private / link-local
 * IP literals or metadata hosts. (Does not resolve DNS, so rebinding is not covered.)
 */
export function isFetchableUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  if (u.port && !['80', '443'].includes(u.port)) return false;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) return false;
  if (host === 'metadata' || host === 'metadata.google.internal') return false;
  if (/^\d+$/.test(host)) return false; // decimal IP form
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 10 || a === 127 || a === 0 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  if (host.includes(':')) return false; // any IPv6 literal
  return true;
}

/** Crude HTML -> text: drops script/style/nav, tags, entities; collapses whitespace. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|nav|footer|header|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t\f\v\r]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Best-effort fetch of page text. Never throws; returns undefined on any problem. */
export async function fetchPageText(
  url: string,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number; maxBytes?: number; maxChars?: number } = {},
): Promise<string | undefined> {
  if (!isFetchableUrl(url)) return undefined;
  const fetchImpl = opts.fetchImpl ?? (globalThis.fetch as FetchLike);
  const maxBytes = opts.maxBytes ?? PAGE_FETCH_MAX_BYTES;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? PAGE_FETCH_TIMEOUT_MS);
  try {
    // Follow up to 3 redirects by hand so every hop passes the SSRF guard.
    let current = url;
    let res: Response | undefined;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetchImpl(current, {
        signal: ctrl.signal,
        redirect: 'manual',
        headers: { 'User-Agent': 'TendResearchBot/1.0', Accept: 'text/html,text/plain;q=0.9' },
      });
      const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (!location) break;
      const next = new URL(location, current).toString();
      if (!isFetchableUrl(next) || hop === 3) return undefined;
      current = next;
    }
    if (!res || !res.ok || !res.body) return undefined;
    const type = res.headers.get('content-type') ?? '';
    if (type && !/text\/html|text\/plain|application\/xhtml/i.test(type)) return undefined;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.byteLength;
    }
    await reader.cancel().catch(() => undefined);
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks).subarray(0, maxBytes));
    const text = /html/i.test(type) || /<html|<body|<p[\s>]/i.test(raw) ? htmlToText(raw) : raw.trim();
    return text ? text.slice(0, opts.maxChars ?? PAGE_TEXT_MAX_CHARS) : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export async function buildSeeds(ideas: Idea[], fetchImpl?: FetchLike): Promise<IdeaSeed[]> {
  return Promise.all(
    ideas.map(async (idea): Promise<IdeaSeed> => {
      if (!idea.sourceUrl) return { idea };
      if (isVideoUrl(idea.sourceUrl)) return { idea, urlOnly: true };
      return { idea, pageText: await fetchPageText(idea.sourceUrl, { fetchImpl }) };
    }),
  );
}
