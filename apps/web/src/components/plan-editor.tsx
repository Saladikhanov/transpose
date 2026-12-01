'use client';

import { Badge, Button, Icon, Inline, Panel, Stack, Text } from '@transpose/ds';
import type { SemanticElement } from '@transpose/events';
import type { PreviewRegion } from '../lib/progress.ts';

/** Props of {@link PlanEditor}. Without `actions`, the plan is read-only. */
export interface PlanEditorProps {
  readonly regions: readonly PreviewRegion[];
  readonly actions?: {
    readonly onEdit: (element: SemanticElement) => void;
    readonly onMove: (id: string, direction: 'up' | 'down') => void;
    readonly onAdd: (regionId: string) => void;
  };
}

const nameOf = (element: SemanticElement) => element.text || element.label || element.kind;

interface RowProps {
  readonly element: SemanticElement;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly actions: PlanEditorProps['actions'];
}

function ElementRow({ element, isFirst, isLast, actions }: RowProps) {
  const name = nameOf(element);
  return (
    <li>
      <Inline justify="between" gap="3">
        <Inline gap="3" wrap={false}>
          <Badge>{element.kind}</Badge>
          <Stack gap="0">
            <Text truncate>{name}</Text>
            {element.label !== undefined && element.text !== '' && (
              <Text size="caption" tone="muted" truncate>
                {element.label}
              </Text>
            )}
          </Stack>
          {element.emphasis === 'primary' && <Badge tone="accent">primary</Badge>}
        </Inline>
        {actions !== undefined && (
          <Inline gap="1" wrap={false}>
            <Button
              variant="ghost"
              aria-label={`Move up: ${name}`}
              disabled={isFirst}
              onClick={() => {
                actions.onMove(element.id, 'up');
              }}
            >
              <Icon name="chevron-up" />
            </Button>
            <Button
              variant="ghost"
              aria-label={`Move down: ${name}`}
              disabled={isLast}
              onClick={() => {
                actions.onMove(element.id, 'down');
              }}
            >
              <Icon name="chevron-down" />
            </Button>
            <Button
              variant="ghost"
              aria-label={`Edit: ${name}`}
              onClick={() => {
                actions.onEdit(element);
              }}
            >
              <Icon name="pencil" />
            </Button>
          </Inline>
        )}
      </Inline>
    </li>
  );
}

/** The plan of one screen: regions, and the elements in each. Elements appear here as the model finds them. */
export function PlanEditor({ regions, actions }: PlanEditorProps) {
  return (
    <Stack gap="4">
      {regions.map((region) => (
        <Panel key={region.id} title={region.label} description={region.role} headingLevel={2}>
          <Stack gap="3">
            {region.elements.length === 0 && <Text tone="muted">No elements yet.</Text>}
            <Stack as="ul" gap="2">
              {region.elements.map((element, index) => (
                <ElementRow
                  key={element.id}
                  element={element}
                  isFirst={index === 0}
                  isLast={index === region.elements.length - 1}
                  actions={actions}
                />
              ))}
            </Stack>
            {actions !== undefined && (
              <Inline>
                <Button
                  variant="secondary"
                  onClick={() => {
                    actions.onAdd(region.id);
                  }}
                >
                  <Icon name="plus" size="sm" />
                  Add element to {region.label}
                </Button>
              </Inline>
            )}
          </Stack>
        </Panel>
      ))}
    </Stack>
  );
}
