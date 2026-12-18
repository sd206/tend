// Copies the canonical data model (../shared/model.ts) into src/shared/model.ts.
// Run automatically by "prebuild", "pretest" and "lint". Never edit the copy by hand.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../../shared/model.ts');
const dest = resolve(here, '../src/shared/model.ts');
mkdirSync(dirname(dest), { recursive: true });
copyFileSync(src, dest);
console.log(`copied ${src} -> ${dest}`);
