import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const API_DIRECTORY = fileURLToPath(new URL('../../apps/api', import.meta.url));

/** A running API process. */
export interface RunningApi {
  readonly url: string;
  stop(): void;
}

/** Throws when something already answers on the port. An API from an earlier run would answer with old prompts or an old model. */
export async function assertPortFree(port: number): Promise<void> {
  const answer = await fetch(`http://localhost:${String(port)}/api/health`, {
    signal: AbortSignal.timeout(2000),
  }).catch(() => undefined);
  if (answer !== undefined) {
    throw new Error(`Port ${String(port)} is in use. Stop the process that uses it, and run the eval again.`);
  }
}

const hasStopped = (child: ChildProcess): boolean => child.exitCode !== null;

async function waitUntilHealthy(url: string, child: ChildProcess, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (hasStopped(child)) throw new Error('The API stopped before it was ready. Read its output above.');
    const answer = await fetch(`${url}/health`).catch(() => undefined);
    if (answer?.ok === true) {
      if (hasStopped(child)) throw new Error('The API stopped before it was ready. Read its output above.');
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The API did not answer at ${url}/health in ${String(timeoutMs / 1000)} seconds.`);
}

/**
 * Starts the API from this repository with the given environment, and waits until it answers.
 * The eval uses the same code, the same prompts and the same database as the product.
 */
export async function startApi(env: NodeJS.ProcessEnv, port: number): Promise<RunningApi> {
  await assertPortFree(port);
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
