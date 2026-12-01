import { Badge, Inline, Text } from '@transpose/ds';

/** Props of {@link Placeholder}. */
export interface PlaceholderProps {
  readonly component: string;
  readonly reasons: readonly string[];
}

/** Shows where a node could not render, and why. The rest of the tree still renders. */
export function Placeholder({ component, reasons }: PlaceholderProps) {
  return (
    <div role="group" aria-label={`Cannot render ${component}`}>
      <Inline gap="2" align="start">
        <Badge tone="danger">Cannot render {component}</Badge>
        <Text size="caption" tone="muted">
          {reasons.join(' ')}
        </Text>
      </Inline>
    </div>
  );
}
