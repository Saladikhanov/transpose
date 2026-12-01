import {
  semanticElementSchema,
  semanticRegionSchema,
  type SemanticElement,
  type SemanticRegion,
} from '@transpose/events';

/** A region header (no elements) or an element that is complete in a partial model output. */
export type FoundItem =
  | { readonly type: 'region'; readonly region: Omit<SemanticRegion, 'elements'> }
  | { readonly type: 'element'; readonly regionId: string; readonly element: SemanticElement };

const regionHeader = semanticRegionSchema.omit({ elements: true });

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && key in value
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

/**
 * Tracks which regions and elements were already sent, and returns the new complete ones.
 * An item counts as complete when the model has started the next one after it, or when `final` is true.
 * Each item is checked against its schema, and each id is sent once.
 */
export class StreamedElements {
  private readonly sent = new Set<string>();

  next(partial: unknown, final = false): FoundItem[] {
    const regions = asArray(field(partial, 'regions'));
    return regions.flatMap((region, regionIndex) => {
      const elements = asArray(field(region, 'elements'));
      const regionStarted = final || elements.length > 0 || regionIndex < regions.length - 1;
      const header = regionHeader.safeParse({
        id: field(region, 'id'),
        role: field(region, 'role'),
        label: field(region, 'label'),
      });
      if (!regionStarted || !header.success) return [];
      const found: FoundItem[] = [];
      if (!this.sent.has(`region:${header.data.id}`)) {
        this.sent.add(`region:${header.data.id}`);
        found.push({ type: 'region', region: header.data });
      }
      elements.forEach((element, elementIndex) => {
        const complete = final || elementIndex < elements.length - 1 || regionIndex < regions.length - 1;
        const parsed = semanticElementSchema.safeParse(element);
        if (!complete || !parsed.success || this.sent.has(`element:${parsed.data.id}`)) return;
        this.sent.add(`element:${parsed.data.id}`);
        found.push({ type: 'element', regionId: header.data.id, element: parsed.data });
      });
      return found;
    });
  }
}
