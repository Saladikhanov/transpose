import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Browser } from '@playwright/test';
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
import { needsRun, runScreen, type RunContext } from './run-screen.ts';
import { startApi, type RunningApi } from './start-api.ts';
import { startWeb } from './start-web.ts';
import { askJudge, DEFAULT_JUDGE_MODEL } from './judge.ts';
import { composeComparison, renderTree } from './render.ts';

const EVAL_API_PORT = 4200;
const EVAL_WEB_PORT = 4300;
const JUDGE_TIMEOUT_MS = 120_000;
const JUDGE_IMAGES = fileURLToPath(new URL('../.judge-images/', import.meta.url));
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

  const judgeModel = process.env['AI_MODEL_JUDGE'] ?? DEFAULT_JUDGE_MODEL;
  if (judgeModel === models.map || judgeModel === models.analyze) {
    throw new Error(
      `The judge model must differ from the model that mapped (${models.map}). Set AI_MODEL_JUDGE.`,
    );
  }
  const options = readOptions(process.argv.slice(2));
  const dataset = loadDataset().filter(
    (entry) => options.only === undefined || options.only.includes(entry.label.id),
  );
  const inputs = {
    provider: provider.name,
    models: { analyze: models.analyze, map: models.map, judge: judgeModel },
    prompts: currentPrompts(),
    manifestHash: currentManifestHash(),
  };
  const today = new Date().toISOString().slice(0, 10);
  const earlierPath = options.fresh ? undefined : earlierResultsPath(provider.name, models.analyze);
  const path = earlierPath ?? join(RESULTS_DIR, `${today}-${provider.name}-${models.analyze}.json`);
  const results: Results = {
    version: 2,
    date: today,
    ...inputs,
    screens: reusableScreens(earlierPath === undefined ? undefined : readResults(earlierPath), inputs),
  };

  const runAll = async (web: RunningApi, browser: Browser): Promise<void> => {
    const context: RunContext = {
      api: new EvalApi(api.url),
      manifest: MANIFEST,
      timeouts: TIMEOUTS,
      render: (tree, viewport) => renderTree(browser, web.url, tree, viewport),
      compare: (original, rebuilt) => composeComparison(browser, original, rebuilt),
      judge: (image) => askJudge({ provider, model: judgeModel, image, timeoutMs: JUDGE_TIMEOUT_MS }),
      keepImage: (id, image) => {
        writeFileSync(join(JUDGE_IMAGES, `${id}.png`), image);
      },
    };
    console.log(
      `Provider ${provider.name}. Analyze model ${models.analyze}. Map model ${models.map}. Judge model ${judgeModel}.`,
    );
    try {
      for (const entry of dataset) {
        const done = results.screens.find((screen) => screen.id === entry.label.id);
        const sameScreen =
          done?.sourceHash === entry.label.sourceHash && done.labelHash === labelHashOf(entry.label);
        if (
          sameScreen &&
          !needsRun(done.analyze) &&
          !needsRun(done.map) &&
          !needsRun(done.quality) &&
          !needsRun(done.judge)
        ) {
          console.log(`${entry.label.id}: kept from the earlier run.`);
          continue;
        }
        const result = await runScreen(entry, context, done);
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
      writeResults(path, results);
    }
    console.log(JSON.stringify(summarize(results), null, 2));
    console.log(`Results: ${path}`);
  };

  const api = await startApi(process.env, EVAL_API_PORT);
  let web: RunningApi | undefined;
  let browser: Browser | undefined;
  const stopAll = async (): Promise<void> => {
    await browser?.close().catch(() => undefined);
    web?.stop();
    api.stop();
  };
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void stopAll().finally(() => process.exit(1));
    });
  }
  try {
    web = await startWeb(EVAL_WEB_PORT);
    browser = await chromium.launch();
    mkdirSync(JUDGE_IMAGES, { recursive: true });
    await runAll(web, browser);
  } finally {
    await stopAll();
  }
}

await main();
