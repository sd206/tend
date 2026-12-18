import { describe, expect, it, vi } from 'vitest';
import { buildSeeds, fetchPageText, htmlToText, isFetchableUrl, isVideoUrl } from '../src/research/seed';
import type { Idea } from '../src/shared/model';

function htmlResponse(html: string, init: ResponseInit = {}) {
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, ...init });
}

describe('url checks', () => {
  it('detects video links', () => {
    expect(isVideoUrl('https://www.youtube.com/watch?v=abc')).toBe(true);
    expect(isVideoUrl('https://youtu.be/abc')).toBe(true);
    expect(isVideoUrl('https://m.youtube.com/watch?v=abc')).toBe(true);
    expect(isVideoUrl('https://example.com/youtube.com')).toBe(false);
  });

  it('blocks private and non-http targets', () => {
    for (const u of [
      'http://localhost/x', 'http://127.0.0.1/', 'http://10.1.2.3/', 'http://169.254.169.254/computeMetadata',
      'http://metadata.google.internal/', 'http://[::1]/', 'file:///etc/passwd', 'http://192.168.0.1', 'http://2130706433/',
      'https://user:pw@example.com/', 'http://example.com:8080/',
    ]) expect(isFetchableUrl(u), u).toBe(false);
    expect(isFetchableUrl('https://example.com/article')).toBe(true);
  });
});

describe('fetchPageText', () => {
  it('extracts readable text and caps length', async () => {
    const fetchImpl = vi.fn(async () =>
      htmlResponse('<html><head><script>evil()</script><style>p{}</style></head><body><nav>menu</nav><p>Hello &amp; welcome</p><p>Second</p></body></html>'),
    );
    const text = await fetchPageText('https://example.com', { fetchImpl, maxChars: 14 });
    expect(text).toBe('Hello & welcom');
    expect(text).not.toContain('evil');
  });

  it('caps the bytes read', async () => {
    const big = `<p>${'a'.repeat(100_000)}</p>`;
    const text = await fetchPageText('https://example.com', { fetchImpl: async () => htmlResponse(big), maxBytes: 1000, maxChars: 1e6 });
    expect(text!.length).toBeLessThanOrEqual(1000);
  });

  it('returns undefined on errors, non-text types, timeouts and unsafe redirects', async () => {
    expect(await fetchPageText('https://e.com', { fetchImpl: async () => { throw new Error('boom'); } })).toBeUndefined();
    expect(await fetchPageText('https://e.com', { fetchImpl: async () => new Response('x', { headers: { 'content-type': 'application/pdf' } }) })).toBeUndefined();
    expect(await fetchPageText('https://e.com', { fetchImpl: async () => new Response('x', { status: 404 }) })).toBeUndefined();
    const hang = (_u: string, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    expect(await fetchPageText('https://e.com', { fetchImpl: hang, timeoutMs: 20 })).toBeUndefined();
    const redirect = async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } });
    expect(await fetchPageText('https://e.com', { fetchImpl: redirect })).toBeUndefined();
  });

  it('follows safe redirects', async () => {
    const fetchImpl = vi.fn(async (u: string) =>
      u === 'http://e.com/' ? new Response(null, { status: 301, headers: { location: 'https://e.com/' } }) : htmlResponse('<p>ok</p>'),
    );
    expect(await fetchPageText('http://e.com/', { fetchImpl })).toBe('ok');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('htmlToText collapses whitespace', () => {
    expect(htmlToText('<div>a</div>\n\n<div>b   c</div>')).toBe('a\n b c');
  });
});

describe('buildSeeds', () => {
  const base: Idea = { id: '1', text: 't', source: 'share', tags: [], researchTiming: 'now', researchStatus: 'queued', createdAt: 0, updatedAt: 0 };
  it('passes YouTube links as URL only and fetches other links', async () => {
    const fetchImpl = vi.fn(async () => htmlResponse('<p>page</p>'));
    const seeds = await buildSeeds(
      [base, { ...base, id: '2', sourceUrl: 'https://youtu.be/x' }, { ...base, id: '3', sourceUrl: 'https://e.com' }],
      fetchImpl,
    );
    expect(seeds[0]).toEqual({ idea: base });
    expect(seeds[1].urlOnly).toBe(true);
    expect(seeds[2].pageText).toBe('page');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
