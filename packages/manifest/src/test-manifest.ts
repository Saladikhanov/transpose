import { readFileSync } from 'node:fs';
import type { Manifest } from './types.ts';

/** Reads the built manifest. Turbo runs `build` before `test`. */
export function loadManifest(): Manifest {
  return JSON.parse(readFileSync(new URL('../dist/manifest.json', import.meta.url), 'utf8')) as Manifest;
}
