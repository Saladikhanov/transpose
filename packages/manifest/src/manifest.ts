import type { ComponentSpec, Manifest, PropSpec } from './types.ts';

function enumValues(spec: ComponentSpec | undefined, prop: string): string[] {
  const found: PropSpec | undefined = spec?.props.find((item) => item.name === prop);
  return found?.kind === 'enum' ? found.values.map(String) : [];
}

/** Builds the manifest. Icons come from `Icon.name`, spacing steps from `Stack.gap`. */
export function toManifest(components: readonly ComponentSpec[]): Manifest {
  const sorted = [...components].sort((a, b) => a.name.localeCompare(b.name));
  return {
    components: sorted,
    icons: enumValues(
      sorted.find((spec) => spec.name === 'Icon'),
      'name',
    ),
    spacing: enumValues(
      sorted.find((spec) => spec.name === 'Stack'),
      'gap',
    ),
  };
}

/** Reports components that the DS index does not export, components with no docs, and an empty icon or spacing list. */
export function checkManifest(manifest: Manifest, dsIndexSource: string): string[] {
  const errors = manifest.components.flatMap((spec) => {
    const problems: string[] = [];
    if (!new RegExp(`export \\{ ${spec.name}[,\\s]`).test(dsIndexSource)) {
      problems.push(`${spec.name}: not exported from packages/ds/src/index.ts.`);
    }
    if (spec.docs === '') problems.push(`${spec.name}: no MDX doc next to the component.`);
    if (spec.description === '') problems.push(`${spec.name}: no doc comment on the component.`);
    return problems;
  });
  if (manifest.icons.length === 0) errors.push('No icons found on Icon.name.');
  if (manifest.spacing.length === 0) errors.push('No spacing steps found on Stack.gap.');
  return errors;
}
