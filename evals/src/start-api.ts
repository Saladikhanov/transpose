import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const API_DIRECTORY = fileURLToPath(new URL('../../apps/api', import.meta.url));

/** A running API process. */
export interface RunningApi {
  readonly url: string;
  stop(): void;
}

async function waitUntilHealthy(url: string, child: ChildProcess, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error('The API stopped before it was ready. Read its output above.');
    const answer = await fetch(`${url}/health`).catch(() => undefined);
    if (answer?.ok === true) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The API did not answer at ${url}/health in ${String(timeoutMs / 1000)} seconds.`);
}

/**
 * Starts the API from this repository with the given environment, and waits until it answers.
 * The eval uses the same code, the same prompts and the same database as the product.
 */
export async function startApi(env: NodeJS.ProcessEnv, port: number): Promise<RunningApi> {
  const child = spawn(process.execPath, ['--import', '@swc-node/register/esm-register', 'src/main.ts'], {
    cwd: API_DIRECTORY,
    env: { ...env, API_PORT: String(port) },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  const url = `http://localhost:${String(port)}/api`;
  try {
    await waitUntilHealthy(url, child, 60_000);
  } catch (error) {
    child.kill();
    throw error;
  }
  return {
    url,
    stop: () => {
      child.kill();
    },
  };
}
