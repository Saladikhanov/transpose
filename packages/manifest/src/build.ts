import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extractComponents } from './extract.ts';
import { checkManifest, toManifest } from './manifest.ts';

const dsRoot = fileURLToPath(new URL('../../ds', import.meta.url));
const outDir = fileURLToPath(new URL('../dist', import.meta.url));

const manifest = toManifest(extractComponents(dsRoot));
const errors = checkManifest(manifest, readFileSync(`${dsRoot}/src/index.ts`, 'utf8'));

if (errors.length > 0) {
  console.error(`Manifest build failed with ${String(errors.length)} error(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `Manifest built: ${String(manifest.components.length)} components, ${String(manifest.icons.length)} icons, ${String(manifest.spacing.length)} spacing steps.`,
);
