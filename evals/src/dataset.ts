import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ELEMENT_KINDS, REGION_ROLES } from '@transpose/events';
import { z } from 'zod';

/** The folder with one sub-folder per screen. */
export const DATASET_DIR = fileURLToPath(new URL('../dataset', import.meta.url));

const labelElementSchema = z.strictObject({
  kind: z.enum(ELEMENT_KINDS),
  text: z.string(),
  label: z.string().optional(),
  emphasis: z.enum(['primary', 'secondary', 'none']).optional(),
});

/**
 * What is on one screenshot, as the scorers need it. It is read from the HTML of the screen by `build-dataset.ts`, never written by hand.
 * `sourceHash` is the SHA-256 of `screen.html`, so a test can tell that the label and the picture are out of date.
 */
export const labelSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  viewport: z.strictObject({ width: z.number().int().positive(), height: z.number().int().positive() }),
  sourceHash: z.string().length(64),
  regions: z
    .array(
      z.strictObject({
        role: z.enum(REGION_ROLES),
        label: z.string(),
        elements: z.array(labelElementSchema).min(1),
      }),
    )
    .min(1),
});

export type Label = z.infer<typeof labelSchema>;
export type LabelElement = z.infer<typeof labelElementSchema>;

/** One screen of the dataset: its label and the paths of its files. */
export interface DatasetEntry {
  readonly label: Label;
  readonly htmlPath: string;
  readonly imagePath: string;
}

/** The SHA-256 of the HTML of a screen, as lower-case hex. */
export function sourceHashOf(html: string): string {
  return createHash('sha256').update(html).digest('hex');
}

/** Reads every screen folder in the dataset, sorted by id. Throws when a label does not match its schema. */
export function loadDataset(directory: string = DATASET_DIR): DatasetEntry[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((id) => {
      const folder = join(directory, id);
      const label = labelSchema.parse(JSON.parse(readFileSync(join(folder, 'label.json'), 'utf8')));
      if (label.id !== id) throw new Error(`Label id "${label.id}" does not match its folder "${id}".`);
      return { label, htmlPath: join(folder, 'screen.html'), imagePath: join(folder, 'screenshot.png') };
    });
}
