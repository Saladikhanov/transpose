import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertPortFree, type RunningApi } from './start-api.ts';

const WEB_DIRECTORY = fileURLToPath(new URL('../../apps/web', import.meta.url));

/**
 * Starts the built web app (`next start`) and waits until it answers. The web app must be built first (`pnpm build`).
 * The eval draws each component tree with this app, so the picture is what a person sees.
 */
export async function startWeb(port: number): Promise<RunningApi> {
  if (!existsSync(`${WEB_DIRECTORY}/.next/BUILD_ID`)) {
    throw new Error('The web app is not built. Run: pnpm --filter @transpose/web build');
  }
  await assertPortFree(port);
  const child = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '--port', String(port)],
    {
      cwd: WEB_DIRECTORY,
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: ['ignore', 'inherit', 'inherit'],
    },
  );
  const url = `http://localhost:${String(port)}`;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error('The web app stopped before it was ready. Read its output above.');
    const answer = await fetch(`${url}/preview`).catch(() => undefined);
    if (answer?.ok === true) {
      return {
        url,
        stop: () => {
          child.kill();
        },
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  child.kill();
  throw new Error(`The web app did not answer at ${url}/preview in 60 seconds.`);
}
