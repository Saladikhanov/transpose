import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectProvider } from '@transpose/ai';
import { EvalApi } from './api-client.ts';
import { loadDataset } from './dataset.ts';
import { currentManifestHash, currentPrompts, labelHashOf, MANIFEST } from './inputs.ts';
import {
  earlierResultsPath,
  RESULTS_DIR,
  readResults,
  summarize,
  writeResults,
  type Results,
} from './results.ts';
import { readOptions, reusableScreens } from './resume.ts';
import { needsRun, runScreen } from './run-screen.ts';
import { startApi } from './start-api.ts';

const EVAL_API_PORT = 4200;
const TIMEOUTS = { analyzeMs: 120_000, mapMs: 240_000, busyWaitMs: 30_000, busyAttempts: 4 };

async function main(): Promise<void> {
  const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  const { provider, models } = selectProvider(process.env, () => {
    throw new Error('The eval does not use the fake provider.');
  });
  if (provider.name === 'fake') {
    throw new Error(
      'Set AI_PROVIDER to google or anthropic. The fake provider gives no result worth saving.',
    );
  }

  const options = readOptions(process.argv.slice(2));
  const dataset = loadDataset().filter(
    (entry) => options.only === undefined || options.only.includes(entry.label.id),
  );
  const inputs = {
    provider: provider.name,
    models: { analyze: models.analyze, map: models.map },
    prompts: currentPrompts(),
    manifestHash: currentManifestHash(),
  };
  const today = new Date().toISOString().slice(0, 10);
  const earlierPath = options.fresh ? undefined : earlierResultsPath(provider.name, models.analyze);
  const path = earlierPath ?? join(RESULTS_DIR, `${today}-${provider.name}-${models.analyze}.json`);
  const results: Results = {
    version: 1,
    date: today,
    ...inputs,
    screens: reusableScreens(earlierPath === undefined ? undefined : readResults(earlierPath), inputs),
  };

  const api = await startApi(process.env, EVAL_API_PORT);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      api.stop();
      process.exit(1);
    });
  }
  const client = new EvalApi(api.url);
  console.log(`Provider ${provider.name}. Analyze model ${models.analyze}. Map model ${models.map}.`);
  try {
    for (const entry of dataset) {
      const done = results.screens.find((screen) => screen.id === entry.label.id);
      const sameScreen =
        done?.sourceHash === entry.label.sourceHash && done.labelHash === labelHashOf(entry.label);
      if (sameScreen && !needsRun(done.analyze) && !needsRun(done.map)) {
        console.log(`${entry.label.id}: kept from the earlier run.`);
        continue;
      }
      const result = await runScreen(entry, client, MANIFEST, TIMEOUTS, done);
      results.screens.splice(
        0,
        results.screens.length,
        ...results.screens.filter((s) => s.id !== result.id),
        result,
      );
      writeResults(path, results);
      const { analyze, map } = result;
      console.log(
        `${result.id}: Analyze ${analyze.status}${analyze.status === 'ok' ? ` (recall ${analyze.recall.toFixed(2)}, precision ${analyze.precision.toFixed(2)})` : ''}, Map ${map.status}${map.status === 'ok' ? (map.valid ? ' (valid)' : ' (not valid)') : ''}.`,
      );
    }
  } finally {
    api.stop();
  }
  console.log(JSON.stringify(summarize(results), null, 2));
  console.log(`Results: ${path}`);
}

await main();
