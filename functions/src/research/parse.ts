/** Robust parsing of the model's tagged research output. Pure. */
import type { ResearchSource } from '../shared/model';

export interface ParsedResearch {
  title: string;
  body: string;
  sources: ResearchSource[];
  summary?: string;
  openQuestions?: string[];
  /** false when the expected tags were missing and we fell back to raw text. */
  structured: boolean;
}

function tag(text: string, name: string): string | undefined {
  const re = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i');
  const m = re.exec(text);
  if (m) return m[1].trim();
  // Unclosed final tag (e.g. output cut off at max_tokens).
  const open = new RegExp(`<${name}>([\\s\\S]*)$`, 'i').exec(text);
  return open ? open[1].trim() : undefined;
}

export function isHttpUrl(u: unknown): u is string {
  if (typeof u !== 'string') return false;
  try {
    const p = new URL(u);
    return p.protocol === 'http:' || p.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseSourcesJson(raw: string): ResearchSource[] {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    const arr: unknown = JSON.parse(cleaned);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((s) => {
        if (typeof s === 'string') return { title: s, url: s };
        const o = s as Record<string, unknown>;
        return { title: String(o?.title ?? o?.url ?? ''), url: String(o?.url ?? '') };
      })
      .filter((s) => isHttpUrl(s.url));
  } catch {
    return markdownLinks(raw);
  }
}

/** Extracts [title](url) links and bare URLs. */
export function markdownLinks(text: string): ResearchSource[] {
  const out: ResearchSource[] = [];
  const md = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = md.exec(text))) out.push({ title: m[1].trim(), url: m[2] });
  return out;
}

export function dedupeSources(sources: ResearchSource[]): ResearchSource[] {
  const seen = new Set<string>();
  const out: ResearchSource[] = [];
  for (const s of sources) {
    if (!isHttpUrl(s.url)) continue;
    const key = s.url.replace(/\/$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title: (s.title || s.url).slice(0, 200), url: s.url });
  }
  return out;
}

function parseQuestions(raw: string): string[] {
  return raw
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((l) => l.length > 0)
    .slice(0, 5);
}

function fallbackTitle(body: string): string {
  const heading = /^#{1,3}\s+(.+)$/m.exec(body);
  const first = heading?.[1] ?? body.split('\n').find((l) => l.trim()) ?? 'Research';
  return first.replace(/[#*_`]/g, '').trim().slice(0, 80) || 'Research';
}

function ensureSourcesSection(body: string, sources: ResearchSource[]): string {
  if (sources.length === 0 || /^#{1,3}\s*sources\b/im.test(body)) return body;
  const list = sources.map((s) => `- [${s.title.replace(/[[\]]/g, '')}](${s.url})`).join('\n');
  return `${body.trimEnd()}\n\n## Sources\n${list}`;
}

/**
 * @param text concatenated text blocks of the model reply
 * @param searchSources sources seen in web_search results, used when the model lists none
 */
export function parseResearchOutput(text: string, searchSources: ResearchSource[] = []): ParsedResearch {
  const bodyTag = tag(text, 'body');
  const structured = bodyTag !== undefined;
  const body = (bodyTag ?? text.replace(/<\/?[a-z_]+>/gi, '')).trim();
  const title = (tag(text, 'title') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || fallbackTitle(body);

  const sourcesRaw = tag(text, 'sources');
  let sources = dedupeSources([...(sourcesRaw ? parseSourcesJson(sourcesRaw) : []), ...markdownLinks(body)]);
  if (sources.length === 0) sources = dedupeSources(searchSources).slice(0, 10);

  const summary = tag(text, 'summary');
  const oq = tag(text, 'open_questions');
  return {
    title,
    body: ensureSourcesSection(body, sources),
    sources,
    summary: summary ? summary.slice(0, 4000) : undefined,
    openQuestions: oq !== undefined ? parseQuestions(oq) : undefined,
    structured,
  };
}
