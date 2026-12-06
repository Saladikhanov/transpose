import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectProvider } from '@transpose/ai';
import type { Manifest } from '@transpose/manifest';
import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };
import { EvalApi } from './api-client.ts';
import { loadDataset } from './dataset.ts';
import { currentPromptVersions } from './prompt-versions.ts';
import { RESULTS_DIR, readResults, summarize, writeResults, type Results } from './results.ts';
import { runScreen } from './run-screen.ts';
import { startApi } from './start-api.ts';

const EVAL_API_PORT = 4200;
const TIMEOUTS = { analyzeMs: 120_000, mapMs: 240_000, busyWaitMs: 30_000, busyAttempts: 4 };

/** The options of the command line: `--only a,b` runs some screens, `--fresh` ignores the results of an earlier run of today. */
function readOptions(argv: readonly string[]): { only: readonly string[] | undefined; fresh: boolean } {
  const only = argv.indexOf('--only');
  return { only: only === -1 ? undefined : argv[only + 1]?.split(','), fresh: argv.includes('--fresh') };
}

async function main(): Promise<void> {
  const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  const { provider, models } = selectProvider(process.env, () => {
    throw new Error('The eval does not use the fake provider.');
  });
  if (provider.name === 'fake')
    throw new Error(
      'Set AI_PROVIDER to google or anthropic. The fake provider gives no result worth saving.',
    );

  const options = readOptions(process.argv.slice(2));
  const dataset = loadDataset().filter(
    (entry) => options.only === undefined || options.only.includes(entry.label.id),
  );
  const promptVersions = currentPromptVersions();
  const date = new Date().toISOString().slice(0, 10);
  const path = join(RESULTS_DIR, `${date}-${provider.name}-${models.analyze}.json`);

  const earlier: Results | undefined = !options.fresh && existsSync(path) ? readResults(path) : undefined;
  const sameRun =
    earlier !== undefined &&
    earlier.models.map === models.map &&
    JSON.stringify(earlier.promptVersions) === JSON.stringify(promptVersions);
  const results: Results = {
    version: 1,
    date,
    provider: provider.name,
    models: { analyze: models.analyze, map: models.map },
    promptVersions,
    screens: sameRun ? earlier.screens : [],
  };

  const api = await startApi(process.env, EVAL_API_PORT);
  const client = new EvalApi(api.url);
  const manifest = manifestJson as unknown as Manifest;
  console.log(`Provider ${provider.name}. Analyze model ${models.analyze}. Map model ${models.map}.`);
  try {
    for (const entry of dataset) {
      const done = results.screens.find((screen) => screen.id === entry.label.id);
      if (
        done?.sourceHash === entry.label.sourceHash &&
        done.analyze.status === 'ok' &&
        done.map.status === 'ok'
      ) {
        console.log(`${entry.label.id}: kept from the earlier run.`);
        continue;
      }
      const result = await runScreen(entry, client, manifest, TIMEOUTS, done);
      results.screens.splice(
        0,
        results.screens.length,
        ...results.screens.filter((s) => s.id !== result.id),
        result,
      );
      writeResults(path, results);
      console.log(
        `${result.id}: Analyze ${result.analyze.status}${result.analyze.status === 'ok' ? ` (recall ${result.analyze.recall.toFixed(2)}, precision ${result.analyze.precision.toFixed(2)})` : ''}, Map ${result.map.status}${result.map.status === 'ok' ? (result.map.valid ? ' (valid)' : ' (not valid)') : ''}.`,
      );
    }
  } finally {
    api.stop();
  }
  console.log(JSON.stringify(summarize(results), null, 2));
  console.log(`Results: ${path}`);
}

await main();
