import { writeFileSync } from 'node:fs';
import { FIXTURES } from './fixture-list.ts';
import { treeToTsx } from './tree-to-tsx.ts';

for (const { componentName, tree, file } of FIXTURES) {
  writeFileSync(new URL(`fixtures/${file}`, import.meta.url), await treeToTsx(tree, { componentName }));
  console.log(`Wrote src/fixtures/${file}`);
}
