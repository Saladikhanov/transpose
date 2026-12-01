import { z } from 'zod';

/** What a region of a screen is for. */
export const REGION_ROLES = [
  'header',
  'navigation',
  'form',
  'list',
  'content',
  'actions',
  'footer',
  'dialog',
  'other',
] as const;

/** What one element on a screen is, without naming a DS component. */
export const ELEMENT_KINDS = [
  'heading',
  'text',
  'text-input',
  'checkbox',
  'radio',
  'switch',
  'select',
  'button',
  'link',
  'image',
  'icon',
  'avatar',
  'badge',
  'list-item',
  'divider',
  'other',
] as const;

/** One element on a screen. `text` is copied from the screenshot; unreadable text is an empty string. */
export const semanticElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.enum(ELEMENT_KINDS),
  text: z.string(),
  label: z.string().optional(),
  emphasis: z.enum(['primary', 'secondary', 'none']).optional(),
});

/** A group of elements that belong together, for example a form or a list. */
export const semanticRegionSchema = z.strictObject({
  id: z.string().min(1),
  role: z.enum(REGION_ROLES),
  label: z.string(),
  elements: z.array(semanticElementSchema),
});

/**
 * What is on one screen, in reading order. It does not know the design system.
 * Region and element ids are unique, because plan review edits by id. At most one element is the primary action.
 */
export const semanticTreeSchema = z
  .strictObject({
    screen: z.strictObject({ title: z.string(), summary: z.string() }),
    regions: z.array(semanticRegionSchema).min(1),
  })
  .superRefine((tree, context) => {
    const seen = new Set<string>();
    const check = (id: string, path: (string | number)[]) => {
      if (seen.has(id))
        context.addIssue({ code: 'custom', path, message: `The id "${id}" is used more than once.` });
      seen.add(id);
    };
    let primaries = 0;
    tree.regions.forEach((region, regionIndex) => {
      check(region.id, ['regions', regionIndex, 'id']);
      region.elements.forEach((element, elementIndex) => {
        check(element.id, ['regions', regionIndex, 'elements', elementIndex, 'id']);
        if (element.emphasis === 'primary') primaries += 1;
      });
    });
    if (primaries > 1) {
      context.addIssue({
        code: 'custom',
        path: ['regions'],
        message: `${String(primaries)} elements have emphasis "primary"; at most 1 may.`,
      });
    }
  });

/** One element on a screen. */
export type SemanticElement = z.infer<typeof semanticElementSchema>;
/** A group of elements. */
export type SemanticRegion = z.infer<typeof semanticRegionSchema>;
/** What is on one screen. */
export type SemanticTree = z.infer<typeof semanticTreeSchema>;
