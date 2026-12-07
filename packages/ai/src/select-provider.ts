import { z } from 'zod';
import { FakeProvider, type FakeScript } from './fake-provider.ts';
import { GoogleProvider } from './google-provider.ts';
import type { AiProvider } from './provider.ts';

const envSchema = z.discriminatedUnion('AI_PROVIDER', [
  z.object({
    AI_PROVIDER: z.literal('fake'),
    AI_MODEL_ANALYZE: z.string().min(1).default('fake-analyze'),
    AI_MODEL_MAP: z.string().min(1).optional(),
    AI_MODEL_EDIT: z.string().min(1).optional(),
    AI_MODEL_LINKS: z.string().min(1).optional(),
    AI_FAKE_DELAY_MS: z.coerce.number().int().min(0).default(150),
  }),
  z.object({
    AI_PROVIDER: z.literal('google'),
    AI_MODEL_ANALYZE: z.string().min(1).default('gemini-3.8-flash'),
    AI_MODEL_MAP: z.string().min(1).optional(),
    AI_MODEL_EDIT: z.string().min(1).optional(),
    AI_MODEL_LINKS: z.string().min(1).optional(),
    GEMINI_API_KEY: z
      .string({ error: 'GEMINI_API_KEY is required when AI_PROVIDER=google.' })
      .min(1, 'GEMINI_API_KEY is required when AI_PROVIDER=google.'),
  }),
]);

/** The provider and the model for each step. */
export interface AiSetup {
  readonly provider: AiProvider;
  readonly models: {
    readonly analyze: string;
    readonly map: string;
    readonly edit: string;
    readonly links: string;
  };
}

/**
 * Builds the provider from the environment (decision `ai-provider-per-environment`).
 * `AI_PROVIDER` is required, so the canned fake screen is never mistaken for a model result.
 * `fakeScript` is what the fake model answers; the API passes a canned screen.
 */
export function selectProvider(
  env: Readonly<Record<string, string | undefined>>,
  fakeScript: FakeScript,
): AiSetup {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(
      `Invalid AI settings:\n${parsed.error.issues.map((issue) => `- ${issue.message}`).join('\n')}`,
    );
  }
  const config = parsed.data;
  const provider =
    config.AI_PROVIDER === 'google'
      ? new GoogleProvider(config.GEMINI_API_KEY)
      : new FakeProvider(fakeScript, config.AI_FAKE_DELAY_MS);
  const mapModel = config.AI_MODEL_MAP ?? config.AI_MODEL_ANALYZE;
  return {
    provider,
    models: {
      analyze: config.AI_MODEL_ANALYZE,
      map: mapModel,
      edit: config.AI_MODEL_EDIT ?? mapModel,
      links: config.AI_MODEL_LINKS ?? mapModel,
    },
  };
}
