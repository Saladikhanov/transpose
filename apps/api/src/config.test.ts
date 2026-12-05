import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('reads a valid environment and sets the default port', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/db' })).toMatchObject({
      DATABASE_URL: 'postgres://u:p@localhost:5432/db',
      API_PORT: 4000,
      AI_TIMEOUT_MS: 90_000,
      AI_TIMEOUT_MAP_MS: 180_000,
    });
  });

  it('lists every problem in one error', () => {
    expect(() => loadConfig({ DATABASE_URL: 'mysql://x', API_PORT: 'abc' })).toThrow(
      /DATABASE_URL[\s\S]*API_PORT/,
    );
  });
});
