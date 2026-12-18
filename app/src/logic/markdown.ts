/**
 * Tiny markdown subset for research write-ups: headings, bullet/numbered
 * lists, paragraphs, **bold**, and [links](https://...). Bare URLs become links.
 * Kept dependency-free so it renders the same on iOS, Android and web.
 */

export type Inline = { kind: 'text'; text: string; bold?: boolean } | { kind: 'link'; text: string; url: string };

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; inlines: Inline[] }
  | { kind: 'bullet'; ordered: boolean; marker: string; inlines: Inline[] }
  | { kind: 'paragraph'; inlines: Inline[] };

const INLINE_RE = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*|(https?:\/\/[^\s)]+)/g;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of src.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ kind: 'text', text: src.slice(last, idx) });
    if (m[1] && m[2]) out.push({ kind: 'link', text: m[1], url: m[2] });
    else if (m[3]) out.push({ kind: 'text', text: m[3], bold: true });
    else if (m[4]) {
      const url = m[4].replace(/[.,;:!?]+$/, '');
      out.push({ kind: 'link', text: url, url });
      const trailing = m[4].slice(url.length);
      if (trailing) out.push({ kind: 'text', text: trailing });
    }
    last = idx + m[0].length;
  }
  if (last < src.length) out.push({ kind: 'text', text: src.slice(last) });
  return out;
}

export function parseMarkdown(md: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) {
      blocks.push({ kind: 'paragraph', inlines: parseInline(para.join(' ')) });
      para = [];
    }
  };
  for (const raw of md.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      const level = Math.min(h[1]!.length, 3) as 1 | 2 | 3;
      blocks.push({ kind: 'heading', level, inlines: parseInline(h[2]!) });
      continue;
    }
    const b = /^([-*+])\s+(.*)$/.exec(line);
    if (b) {
      flush();
      blocks.push({ kind: 'bullet', ordered: false, marker: '•', inlines: parseInline(b[2]!) });
      continue;
    }
    const n = /^(\d+)[.)]\s+(.*)$/.exec(line);
    if (n) {
      flush();
      blocks.push({ kind: 'bullet', ordered: true, marker: `${n[1]}.`, inlines: parseInline(n[2]!) });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}
