import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('shared model copy', () => {
  it('functions/src/shared/model.ts is identical to the canonical shared/model.ts', () => {
    const canonical = readFileSync(resolve(__dirname, '../../shared/model.ts'), 'utf8');
    const copy = readFileSync(resolve(__dirname, '../src/shared/model.ts'), 'utf8');
    expect(copy).toBe(canonical);
  });
});
