import { parseInline, parseMarkdown } from '../markdown';
import { settingsPatch, defaultProfile } from '../profile';

describe('markdown', () => {
  it('parses headings, lists, paragraphs', () => {
    const b = parseMarkdown('# Title\n\nSome text\ncontinues.\n\n- one\n2. two\n### Sources');
    expect(b.map((x) => x.kind)).toEqual(['heading', 'paragraph', 'bullet', 'bullet', 'heading']);
    expect(b[1]).toEqual({ kind: 'paragraph', inlines: [{ kind: 'text', text: 'Some text continues.' }] });
  });
  it('parses links, bold and bare urls', () => {
    expect(parseInline('See [docs](https://a.com/x) and **this**, or https://b.com.')).toEqual([
      { kind: 'text', text: 'See ' },
      { kind: 'link', text: 'docs', url: 'https://a.com/x' },
      { kind: 'text', text: ' and ' },
      { kind: 'text', text: 'this', bold: true },
      { kind: 'text', text: ', or ' },
      { kind: 'link', text: 'https://b.com', url: 'https://b.com' },
      { kind: 'text', text: '.' },
    ]);
  });
  it('does not linkify javascript: urls', () => {
    expect(parseInline('[x](javascript:alert(1))').every((i) => i.kind === 'text')).toBe(true);
  });
});

describe('profile', () => {
  it('defaults come from the shared model', () => {
    const p = defaultProfile({ uid: 'u', timeZone: 'America/Chicago', now: Date.UTC(2027, 0, 1, 3) });
    expect(p).toMatchObject({
      uid: 'u',
      eveningTime: '20:30',
      monthlyBudgetUsd: 10,
      monthSpendUsd: 0,
      spendMonth: '2026-12',
    });
    expect('displayName' in p).toBe(false);
  });
  it('settingsPatch validates and never touches spend', () => {
    const ok = settingsPatch({ eveningTime: '21:00', timeZone: 'UTC', monthlyBudget: '12.5', about: ' me ' });
    expect(ok).toEqual({
      ok: true,
      patch: { eveningTime: '21:00', timeZone: 'UTC', monthlyBudgetUsd: 12.5, about: 'me' },
    });
    expect(settingsPatch({ eveningTime: '9pm', timeZone: 'UTC', monthlyBudget: '1', about: '' }).ok).toBe(false);
    expect(settingsPatch({ eveningTime: '21:00', timeZone: 'UTC', monthlyBudget: '-1', about: '' }).ok).toBe(false);
  });
});
