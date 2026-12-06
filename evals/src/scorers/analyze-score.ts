import type { SemanticTree } from '@transpose/events';
import type { Label, LabelElement } from '../dataset.ts';

/** An element that the model found, with the role of its region. */
export interface FoundElement {
  readonly kind: string;
  readonly text: string;
  readonly regionRole: string;
}

/** An element of the label, with the role of its region. */
type ExpectedElement = LabelElement & { readonly regionRole: string };

/** The result of comparing the elements that Analyze found with the label of one screen. */
export interface AnalyzeScore {
  readonly expected: number;
  readonly found: number;
  readonly matched: number;
  /** `matched / expected`. */
  readonly recall: number;
  /** `matched / found`. It is 0 when nothing was found. */
  readonly precision: number;
  readonly missed: readonly ExpectedElement[];
  readonly extra: readonly FoundElement[];
}

/** Text as the scorer compares it: Unicode NFC, lower case, one space between words. */
export function normalizeText(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Compares what Analyze found with the label of a screen (plan 007, "Matching rule").
 * 1. An expected element with text matches the first unused found element of the same kind and the same normalised text.
 * 2. An expected element with no text matches the first unused found element of the same kind, with no text, in a region of the same role.
 * A found element matches at most one expected element. Both passes go in reading order.
 */
export function scoreAnalyze(label: Label, tree: SemanticTree): AnalyzeScore {
  const expected: ExpectedElement[] = label.regions.flatMap((region) =>
    region.elements.map((element) => ({ ...element, regionRole: region.role })),
  );
  const found: FoundElement[] = tree.regions.flatMap((region) =>
    region.elements.map((element) => ({ kind: element.kind, text: element.text, regionRole: region.role })),
  );
  const used = new Set<number>();
  const matchedExpected = new Set<number>();

  const match = (expectedIndex: number, isMatch: (candidate: FoundElement) => boolean): void => {
    const foundIndex = found.findIndex((candidate, index) => !used.has(index) && isMatch(candidate));
    if (foundIndex === -1) return;
    used.add(foundIndex);
    matchedExpected.add(expectedIndex);
  };

  expected.forEach((element, index) => {
    const text = normalizeText(element.text);
    if (text !== '')
      match(index, (candidate) => candidate.kind === element.kind && normalizeText(candidate.text) === text);
  });
  expected.forEach((element, index) => {
    if (normalizeText(element.text) !== '') return;
    match(
      index,
      (candidate) =>
        candidate.kind === element.kind &&
        normalizeText(candidate.text) === '' &&
        candidate.regionRole === element.regionRole,
    );
  });

  const matched = matchedExpected.size;
  return {
    expected: expected.length,
    found: found.length,
    matched,
    recall: expected.length === 0 ? 0 : matched / expected.length,
    precision: found.length === 0 ? 0 : matched / found.length,
    missed: expected.filter((_, index) => !matchedExpected.has(index)),
    extra: found.filter((_, index) => !used.has(index)),
  };
}
