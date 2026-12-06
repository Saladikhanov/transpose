import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { JUDGE_ITEMS } from './judge.ts';
import type { Results } from './results.ts';

/** The five screens that the owner scores by hand. They cover a form, a dark dashboard, a table, switches and a small phone screen. */
export const JUDGE_CHECK_SCREENS = [
  'login',
  'dashboard-dark',
  'orders-table',
  'settings-switches',
  'profile-mobile',
] as const;

const humanScoreSchema = z.number().int().min(1).max(5).nullable();

/** The scores of a person. `null` means not scored yet. */
export const humanScoresSchema = z.strictObject({
  note: z.string(),
  screens: z.record(
    z.string(),
    z.strictObject({
      hierarchy: humanScoreSchema,
      grouping: humanScoreSchema,
      order: humanScoreSchema,
      text: humanScoreSchema,
    }),
  ),
});

export type HumanScores = z.infer<typeof humanScoresSchema>;

/** Where the pictures and the scores of the check live. */
export const JUDGE_CHECK_DIRECTORY = fileURLToPath(new URL('../judge-check/', import.meta.url));

/** Reads the scores of the person, or returns undefined when the file does not exist. */
export function readHumanScores(
  path: string = `${JUDGE_CHECK_DIRECTORY}human-scores.json`,
): HumanScores | undefined {
  if (!existsSync(path)) return undefined;
  return humanScoresSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

/** How close the judge is to the person. */
export interface Agreement {
  /** Screens that both the person and the judge scored. */
  readonly screens: number;
  /** Items (four for each screen) that both scored. */
  readonly items: number;
  /** Mean of the absolute difference between the two scores, from 0 to 4. */
  readonly meanDifference: number;
  /** Share of items where the two scores are at most 1 point apart. */
  readonly withinOne: number;
}

/** Compares the judge with the person on the items that both scored. Returns undefined when there is nothing to compare. */
export function judgeAgreement(results: Results, human: HumanScores): Agreement | undefined {
  const differences: number[] = [];
  const screens = new Set<string>();
  for (const screen of results.screens) {
    const person = human.screens[screen.id];
    if (person === undefined || screen.judge.status !== 'ok') continue;
    for (const item of JUDGE_ITEMS) {
      const given = person[item];
      if (given === null) continue;
      differences.push(Math.abs(given - screen.judge[item]));
      screens.add(screen.id);
    }
  }
  if (differences.length === 0) return undefined;
  const total = differences.reduce((sum, value) => sum + value, 0);
  return {
    screens: screens.size,
    items: differences.length,
    meanDifference: total / differences.length,
    withinOne: differences.filter((value) => value <= 1).length / differences.length,
  };
}
