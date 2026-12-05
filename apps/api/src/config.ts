import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  UPLOAD_DIR: z
    .string()
    .min(1)
    .default(fileURLToPath(new URL('../../../.data/uploads', import.meta.url))),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).default(90_000),
  AI_TIMEOUT_MAP_MS: z.coerce.number().int().min(1000).default(180_000),
});

/** The API settings, read from the environment once at start. AI settings are read by `selectProvider`. */
export type Config = z.infer<typeof schema>;

/** Validates the environment. Throws one message that lists every missing or wrong variable. */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `- ${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid environment. Copy .env.example to .env and check:\n${problems.join('\n')}`);
}

/** The Nest injection token for {@link Config}. */
export const CONFIG = Symbol('CONFIG');
