import { describe, expect, it } from 'vitest';
import { parseResearchOutput } from '../src/research/parse';

const full = `Some preamble.
<title>Nvidia's new chip, explained</title>
<body>## What's new
Blackwell Ultra ships in Q1 [per Nvidia](https://nvidianews.nvidia.com/x).

## Sources
- [Nvidia newsroom](https://nvidianews.nvidia.com/x)
</body>
<sources>[{"title": "Nvidia newsroom", "url": "https://nvidianews.nvidia.com/x"}, {"title": "Reuters", "url": "https://reuters.com/y"}, {"title": "bad", "url": "javascript:alert(1)"}]</sources>
<summary>Nvidia is shipping Blackwell Ultra.</summary>
<open_questions>
- Will margins hold?
2. What about AMD?
</open_questions>`;

describe('parseResearchOutput', () => {
  it('parses all tagged sections', () => {
    const p = parseResearchOutput(full);
    expect(p.structured).toBe(true);
    expect(p.title).toBe("Nvidia's new chip, explained");
    expect(p.body).toContain('## Sources');
    expect(p.sources).toEqual([
      { title: 'Nvidia newsroom', url: 'https://nvidianews.nvidia.com/x' },
      { title: 'Reuters', url: 'https://reuters.com/y' },
    ]);
    expect(p.summary).toBe('Nvidia is shipping Blackwell Ultra.');
    expect(p.openQuestions).toEqual(['Will margins hold?', 'What about AMD?']);
  });

  it('accepts sources in a ```json fence', () => {
    const p = parseResearchOutput('<body>x</body><sources>```json\n[{"title":"A","url":"https://a.com"}]\n```</sources>');
    expect(p.sources).toEqual([{ title: 'A', url: 'https://a.com' }]);
  });

  it('falls back to raw text and search sources, and appends a Sources section', () => {
    const p = parseResearchOutput('# Rates outlook\nThe Fed held rates.', [
      { title: 'Fed', url: 'https://federalreserve.gov/a' },
      { title: 'Fed dup', url: 'https://federalreserve.gov/a/' },
    ]);
    expect(p.structured).toBe(false);
    expect(p.title).toBe('Rates outlook');
    expect(p.sources).toEqual([{ title: 'Fed', url: 'https://federalreserve.gov/a' }]);
    expect(p.body).toMatch(/## Sources\n- \[Fed\]\(https:\/\/federalreserve.gov\/a\)/);
    expect(p.summary).toBeUndefined();
    expect(p.openQuestions).toBeUndefined();
  });

  it('handles a reply cut off inside the last section', () => {
    const p = parseResearchOutput('<title>T</title><body>partial body without close');
    expect(p.title).toBe('T');
    expect(p.body).toBe('partial body without close');
  });

  it('falls back to markdown links when sources JSON is broken', () => {
    const p = parseResearchOutput('<body>b</body><sources>- [A](https://a.com)\n- [B](https://b.com)</sources>');
    expect(p.sources.map((s) => s.url)).toEqual(['https://a.com', 'https://b.com']);
  });
});
