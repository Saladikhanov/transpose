import { describe, expect, it } from 'vitest';
import { checkManifest } from './manifest.ts';
import { loadManifest } from './test-manifest.ts';

const manifest = loadManifest();
const spec = (name: string) => manifest.components.find((item) => item.name === name);

describe('the built manifest', () => {
  it('has every DS component with its level', () => {
    expect(manifest.components.map((item) => `${item.level}:${item.name}`)).toEqual([
      'atom:Avatar',
      'atom:Badge',
      'atom:Button',
      'template:Centered',
      'atom:Checkbox',
      'organism:Dialog',
      'atom:FileInput',
      'molecule:FormField',
      'atom:Heading',
      'atom:Icon',
      'atom:Image',
      'atom:Inline',
      'atom:Input',
      'organism:Panel',
      'atom:Select',
      'atom:SelectOption',
      'atom:Spinner',
      'template:Split',
      'atom:Stack',
      'atom:Text',
    ]);
  });

  it('keeps the props of the web app components', () => {
    expect(spec('FileInput')?.props.map((prop) => prop.name)).toEqual(
      expect.arrayContaining(['accept', 'invalid']),
    );
    expect(spec('FileInput')?.props.map((prop) => prop.name)).not.toContain('defaultValue');
    expect(spec('Split')?.slots).toEqual(['media']);
    expect(spec('SelectOption')).toMatchObject({ acceptsChildren: false });
    expect(spec('Select')?.props.map((prop) => prop.name)).not.toContain('id');
    expect(
      spec('Image')
        ?.props.filter((prop) => prop.required)
        .map((prop) => prop.name),
    ).toEqual(['alt', 'height', 'src', 'width']);
  });

  it('reads cva variants as enums with their values', () => {
    expect(spec('Button')?.props.find((prop) => prop.name === 'variant')).toMatchObject({
      kind: 'enum',
      values: ['primary', 'secondary', 'ghost'],
    });
  });

  it('reads number literal unions and defaults', () => {
    expect(spec('Panel')?.props.find((prop) => prop.name === 'headingLevel')).toMatchObject({
      kind: 'enum',
      values: [2, 3, 4],
      default: 2,
    });
  });

  it('keeps allowed native props and drops event handlers, className and style', () => {
    const names = spec('Button')?.props.map((prop) => prop.name) ?? [];
    expect(names).toContain('disabled');
    expect(names).not.toContain('onClick');
    expect(names).not.toContain('className');
    expect(names).not.toContain('style');
  });

  it('treats ReactNode props other than children as slots', () => {
    expect(spec('Panel')?.slots).toEqual(['actions']);
    expect(spec('Dialog')?.slots).toEqual(['actions', 'trigger']);
  });

  it('knows which components take children', () => {
    expect(spec('Button')?.requiresChildren).toBe(true);
    expect(spec('Input')?.acceptsChildren).toBe(false);
    expect(spec('Dialog')).toMatchObject({ acceptsChildren: true, requiresChildren: false });
  });

  it('lists the allowed icons and spacing steps', () => {
    expect(manifest.icons).toHaveLength(43);
    expect(manifest.spacing).toEqual(['0', '1', '2', '3', '4', '6', '8', '12', '16']);
  });

  it('includes the MDX doc text without imports and blocks', () => {
    expect(spec('Button')?.docs).toContain('## When to use');
    expect(spec('Button')?.docs).not.toContain('import ');
  });
});

describe('checkManifest', () => {
  it('reports a component that the DS index does not export', () => {
    expect(checkManifest(manifest, 'export { Button } from "./atoms/Button/Button.tsx";')).toContain(
      'Avatar: not exported from packages/ds/src/index.ts.',
    );
  });
});
