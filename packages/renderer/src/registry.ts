import {
  Avatar,
  Badge,
  Button,
  Centered,
  Checkbox,
  Dialog,
  FormField,
  Heading,
  Icon,
  Inline,
  Input,
  Panel,
  Spinner,
  Stack,
  Text,
} from '@transpose/ds';
import type { ComponentType } from 'react';

/** A DS component as the renderer calls it: with props built from a tree. */
export type RenderableComponent = ComponentType<Record<string, unknown>>;

const entry = <Props>(component: ComponentType<Props>): RenderableComponent =>
  component as unknown as RenderableComponent;

/**
 * Component name → DS component. Props are checked against the manifest before a component renders,
 * so the loose type here is safe. A test keeps this list equal to the manifest.
 */
export const registry: Readonly<Record<string, RenderableComponent>> = {
  Avatar: entry(Avatar),
  Badge: entry(Badge),
  Button: entry(Button),
  Centered: entry(Centered),
  Checkbox: entry(Checkbox),
  Dialog: entry(Dialog),
  FormField: entry(FormField),
  Heading: entry(Heading),
  Icon: entry(Icon),
  Inline: entry(Inline),
  Input: entry(Input),
  Panel: entry(Panel),
  Spinner: entry(Spinner),
  Stack: entry(Stack),
  Text: entry(Text),
};
