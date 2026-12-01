import type { SemanticElement, SemanticTree } from '@transpose/events';

/** What a person can change on an element in plan review. */
export interface ElementDraft {
  readonly kind: SemanticElement['kind'];
  readonly text: string;
  readonly label: string;
}

/** Writes a draft into an element. An empty label removes the label. */
function withDraft(element: SemanticElement, draft: ElementDraft): SemanticElement {
  const label = draft.label.trim();
  return {
    id: element.id,
    kind: draft.kind,
    text: draft.text,
    ...(label === '' ? {} : { label }),
    ...(element.emphasis === undefined ? {} : { emphasis: element.emphasis }),
  };
}

/** Applies `change` to the element with this id. The other elements stay as they are. */
function mapElements(
  tree: SemanticTree,
  change: (element: SemanticElement) => SemanticElement | undefined,
): SemanticTree {
  return {
    ...tree,
    regions: tree.regions.map((region) => ({
      ...region,
      elements: region.elements.flatMap((element) => change(element) ?? []),
    })),
  };
}

/** Changes the text and the kind of one element. */
export function updateElement(tree: SemanticTree, id: string, draft: ElementDraft): SemanticTree {
  return mapElements(tree, (element) => (element.id === id ? withDraft(element, draft) : element));
}

/** Removes one element. A region can stay empty. */
export function deleteElement(tree: SemanticTree, id: string): SemanticTree {
  return mapElements(tree, (element) => (element.id === id ? undefined : element));
}

/** Returns an id that no region or element in the tree uses yet. */
function newId(tree: SemanticTree): string {
  const used = new Set(tree.regions.flatMap((region) => [region.id, ...region.elements.map((e) => e.id)]));
  let number = 1;
  while (used.has(`added-${String(number)}`)) number += 1;
  return `added-${String(number)}`;
}

/** Adds an element at the end of a region. */
export function addElement(tree: SemanticTree, regionId: string, draft: ElementDraft): SemanticTree {
  const element = withDraft({ id: newId(tree), kind: draft.kind, text: draft.text }, draft);
  return {
    ...tree,
    regions: tree.regions.map((region) =>
      region.id === regionId ? { ...region, elements: [...region.elements, element] } : region,
    ),
  };
}

/** Moves one element one place up or down inside its region. At the end of the region it does nothing. */
export function moveElement(tree: SemanticTree, id: string, direction: 'up' | 'down'): SemanticTree {
  return {
    ...tree,
    regions: tree.regions.map((region) => {
      const index = region.elements.findIndex((element) => element.id === id);
      const target = direction === 'up' ? index - 1 : index + 1;
      const moved = region.elements[index];
      const other = region.elements[target];
      if (index === -1 || moved === undefined || other === undefined) return region;
      const elements = [...region.elements];
      elements[index] = other;
      elements[target] = moved;
      return { ...region, elements };
    }),
  };
}

/** Finds an element and tells where it stands in its region. */
export function findElement(
  tree: SemanticTree,
  id: string,
): { element: SemanticElement; isFirst: boolean; isLast: boolean } | undefined {
  for (const region of tree.regions) {
    const index = region.elements.findIndex((element) => element.id === id);
    const element = region.elements[index];
    if (element !== undefined) {
      return { element, isFirst: index === 0, isLast: index === region.elements.length - 1 };
    }
  }
  return undefined;
}
