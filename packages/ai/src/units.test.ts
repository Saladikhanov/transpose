import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { FakeProvider } from './fake-provider.ts';
import { GoogleProvider } from './google-provider.ts';
import { costOf } from './prices.ts';
import { loadPrompt, parsePrompt, renderPrompt } from './prompts.ts';
import { validateWithRepair } from './repair.ts';
import { selectProvider } from './select-provider.ts';

const script = () => ({ kind: 'object' as const, partials: [], object: {} });

describe('selectProvider', () => {
  it('uses the Analyze model for Map unless AI_MODEL_MAP is set', () => {
    expect(selectProvider({ AI_PROVIDER: 'fake', AI_MODEL_ANALYZE: 'a' }, script).models).toEqual({
      analyze: 'a',
      map: 'a',
      edit: 'a',
      links: 'a',
    });
    expect(
      selectProvider({ AI_PROVIDER: 'fake', AI_MODEL_ANALYZE: 'a', AI_MODEL_MAP: 'b' }, script).models,
    ).toEqual({ analyze: 'a', map: 'b', edit: 'b', links: 'b' });
    expect(
      selectProvider(
        { AI_PROVIDER: 'fake', AI_MODEL_ANALYZE: 'a', AI_MODEL_MAP: 'b', AI_MODEL_EDIT: 'c' },
        script,
      ).models,
    ).toEqual({ analyze: 'a', map: 'b', edit: 'c', links: 'b' });
    expect(
      selectProvider({ AI_PROVIDER: 'fake', AI_MODEL_ANALYZE: 'a', AI_MODEL_LINKS: 'd' }, script).models,
    ).toEqual({ analyze: 'a', map: 'a', edit: 'a', links: 'd' });
  });

  it('reads AI_FAKE_DELAY_MS for the fake provider, with a default and a check', () => {
    expect(() => selectProvider({ AI_PROVIDER: 'fake', AI_FAKE_DELAY_MS: '400' }, script)).not.toThrow();
    expect(() => selectProvider({ AI_PROVIDER: 'fake', AI_FAKE_DELAY_MS: '-1' }, script)).toThrow(
      /Invalid AI settings/,
    );
    expect(() => selectProvider({ AI_PROVIDER: 'fake', AI_FAKE_DELAY_MS: 'soon' }, script)).toThrow(
      /Invalid AI settings/,
    );
  });

  it('uses the fake provider only when AI_PROVIDER says so', () => {
    const setup = selectProvider({ AI_PROVIDER: 'fake' }, script);
    expect(setup.provider).toBeInstanceOf(FakeProvider);
    expect(setup.models.analyze).toBe('fake-analyze');
  });

  it('refuses to start without AI_PROVIDER', () => {
    expect(() => selectProvider({}, script)).toThrow('Invalid AI settings');
  });

  it('uses Gemini with the key and the default model', () => {
    const setup = selectProvider({ AI_PROVIDER: 'google', GEMINI_API_KEY: 'test-key' }, script);
    expect(setup.provider).toBeInstanceOf(GoogleProvider);
    expect(setup.models.analyze).toBe('gemini-3.8-flash');
  });

  it('refuses Gemini without a key', () => {
    expect(() => selectProvider({ AI_PROVIDER: 'google' }, script)).toThrow('GEMINI_API_KEY');
  });

  it('refuses a provider that is not built yet', () => {
    expect(() => selectProvider({ AI_PROVIDER: 'anthropic' }, script)).toThrow('Invalid AI settings');
  });
});

describe('prompts', () => {
  it('loads analyze with a name and a version', () => {
    const prompt = loadPrompt('analyze');
    expect(prompt).toMatchObject({ name: 'analyze', version: '1' });
    expect(prompt.text).toContain('Do not guess text');
  });

  it('fills the repair prompt and refuses a missing or unknown slot', () => {
    const prompt = loadPrompt('analyze-repair');
    expect(renderPrompt(prompt, { previous: '{}', errors: 'root: bad' })).toContain('root: bad');
    expect(() => renderPrompt(prompt, { previous: '{}' })).toThrow('{{errors}}');
    expect(() => renderPrompt(prompt, { previous: '{}', errors: 'x', extra: 'y' })).toThrow(
      'no slot {{extra}}',
    );
  });

  it('loads the three Map prompts and fills their slots', () => {
    const system = loadPrompt('map');
    const request = loadPrompt('map-request');
    const repair = loadPrompt('map-repair');
    expect([system.name, request.name, repair.name]).toEqual(['map', 'map-request', 'map-repair']);
    expect(renderPrompt(system, { index: '- Button (atom): Starts an action.' })).toContain(
      '- Button (atom)',
    );
    expect(renderPrompt(request, { tree: '{"screen":{}}' })).toContain('{"screen":{}}');
    expect(renderPrompt(repair, { plan: '{}', previous: '{}', errors: 'root: bad' })).toContain('root: bad');
    expect(system.text).toContain('Do not invent text');
  });

  it('loads the three edit prompts and fills their slots', () => {
    const system = loadPrompt('edit');
    const request = loadPrompt('edit-request');
    const repair = loadPrompt('edit-repair');
    expect([system.name, request.name, repair.name]).toEqual(['edit', 'edit-request', 'edit-repair']);
    expect(renderPrompt(system, { index: '- Button (atom): Starts an action.' })).toContain(
      '- Button (atom)',
    );
    const filled = renderPrompt(request, {
      tree: '{"component":"Stack"}',
      path: '/children/0',
      node: '{"component":"Button"}',
      instruction: 'Make it secondary',
    });
    expect(filled).toContain('/children/0');
    expect(filled).toContain('Make it secondary');
    expect(() => renderPrompt(request, { tree: '{}', path: '/', node: '{}' })).toThrow('{{instruction}}');
    expect(
      renderPrompt(repair, {
        tree: '{}',
        path: '/a',
        instruction: 'x',
        previous: '{}',
        errors: 'Operation 1: bad',
      }),
    ).toContain('Operation 1: bad');
    expect(system.text).toContain('Do not invent text');
    expect(system.text).toContain('Change only the selected element');
  });

  it('refuses a prompt with no version', () => {
    expect(() => parsePrompt('---\nname: x\n---\ntext')).toThrow('version');
  });
});

describe('costOf', () => {
  it('computes the cost of a priced model', () => {
    expect(costOf('anthropic', 'claude-opus-5-5', { inputTokens: 1_000_000, outputTokens: 100_000 })).toBe(6);
  });

  it('returns null for a model with no known price, instead of guessing', () => {
    expect(costOf('google', 'gemini-3.8-flash', { inputTokens: 10, outputTokens: 10 })).toBeNull();
  });
});

describe('validateWithRepair', () => {
  const schema = z.strictObject({ title: z.string() });

  it('returns valid output with 0 repairs', async () => {
    expect(await validateWithRepair({ title: 'A' }, schema, () => Promise.resolve({}))).toEqual({
      ok: true,
      value: { title: 'A' },
      repairs: 0,
    });
  });

  it('sends the errors back and accepts a repaired output', async () => {
    const seen: string[][] = [];
    const result = await validateWithRepair({ title: 1 }, schema, (errors) => {
      seen.push([...errors]);
      return Promise.resolve({ title: 'Fixed' });
    });
    expect(result).toEqual({ ok: true, value: { title: 'Fixed' }, repairs: 1 });
    expect(seen[0]?.[0]).toMatch(/^title: /);
  });

  it('stops after 2 repairs and reports a fallback', async () => {
    let calls = 0;
    const result = await validateWithRepair({}, schema, () => {
      calls += 1;
      return Promise.resolve({});
    });
    expect(calls).toBe(2);
    expect(result).toMatchObject({ ok: false, repairs: 2, fallback: true });
  });
});
