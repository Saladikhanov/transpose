import { semanticTreeSchema, type SemanticTree } from '@transpose/events';
import type { Label } from './dataset.ts';

/**
 * Makes the plan that the Map eval starts from: the label of a screen, as a semantic tree.
 * Map then does not depend on how well Analyze read the screen, so each step gets its own number.
 */
export function treeFromLabel(label: Label): SemanticTree {
  let elementNumber = 0;
  return semanticTreeSchema.parse({
    screen: { title: label.title, summary: label.summary },
    regions: label.regions.map((region, regionIndex) => ({
      id: `r${String(regionIndex + 1)}`,
      role: region.role,
      label: region.label,
      elements: region.elements.map((element) => {
        elementNumber += 1;
        return { id: `e${String(elementNumber)}`, ...element };
      }),
    })),
  });
}
