import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JUDGE_CHECK_DIRECTORY, JUDGE_CHECK_SCREENS } from './judge-agreement.ts';

const IMAGES = fileURLToPath(new URL('../.judge-images/', import.meta.url));
const SCORES = `${JUDGE_CHECK_DIRECTORY}human-scores.json`;

mkdirSync(JUDGE_CHECK_DIRECTORY, { recursive: true });
for (const id of JUDGE_CHECK_SCREENS) {
  const from = `${IMAGES}${id}.png`;
  if (!existsSync(from))
    throw new Error(`The picture ${from} is missing. Run: pnpm --filter @transpose/evals eval`);
  copyFileSync(from, `${JUDGE_CHECK_DIRECTORY}${id}.png`);
}
if (existsSync(SCORES)) {
  console.log('Pictures copied. The file human-scores.json stays as it is.');
} else {
  const empty = { hierarchy: null, grouping: null, order: null, text: null };
  const screens = Object.fromEntries(JUDGE_CHECK_SCREENS.map((id) => [id, empty]));
  const note =
    'Look at each picture (original on the left, rebuilt on the right). Score hierarchy, grouping, order and text from 1 to 5, the same way as evals/README.md says. Do not look at the judge scores first.';
  writeFileSync(SCORES, `${JSON.stringify({ note, screens }, null, 2)}\n`);
  console.log(`Wrote ${SCORES}. Fill in the scores, then run: pnpm --filter @transpose/evals eval:report`);
}
