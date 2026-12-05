import { getComponent, searchComponents, type Manifest } from '@transpose/manifest';
import { z } from 'zod';
import { defineTool, type ToolDefinition } from './provider.ts';

/** The names of the Map tools. The `tool.called` event allows only these. */
export const MAP_TOOL_NAMES = ['searchComponents', 'getComponentDocs'] as const;
export type MapToolName = (typeof MAP_TOOL_NAMES)[number];

const MAX_INPUT_TEXT = 200;

/** The two tools of Map, over a manifest (decision `map-looks-up-components-with-tools`). */
export function mapTools(manifest: Manifest): Record<MapToolName, ToolDefinition> {
  return {
    searchComponents: defineTool({
      description:
        'Finds design system components for a few words, for example "date picker". Returns up to 5 components with name, level and description.',
      inputSchema: z.object({ query: z.string().min(1) }),
      execute: ({ query }) => searchComponents(manifest, query),
    }),
    getComponentDocs: defineTool({
      description:
        'Returns everything about one component: its props with allowed values, its slots, whether it takes children, and its rules. Use the exact component name.',
      inputSchema: z.object({ name: z.string().min(1) }),
      execute: ({ name }) => getComponent(manifest, name),
    }),
  };
}

/** A short text of a tool call for the `tool.called` event: the query or the component name. */
export function toolInputText(input: unknown): string {
  const record = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  const value = record['query'] ?? record['name'];
  return (typeof value === 'string' ? value : '').slice(0, MAX_INPUT_TEXT);
}
