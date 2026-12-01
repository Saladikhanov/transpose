import {
  Avatar,
  Badge,
  Button,
  Centered,
  Checkbox,
  Dialog,
  FileInput,
  FormField,
  Heading,
  Icon,
  Image,
  Inline,
  Input,
  Panel,
  Select,
  SelectOption,
  Spinner,
  Split,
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
  FileInput: entry(FileInput),
  FormField: entry(FormField),
  Heading: entry(Heading),
  Icon: entry(Icon),
  Image: entry(Image),
  Inline: entry(Inline),
  Input: entry(Input),
  Panel: entry(Panel),
  Select: entry(Select),
  SelectOption: entry(SelectOption),
  Spinner: entry(Spinner),
  Split: entry(Split),
  Stack: entry(Stack),
  Text: entry(Text),
};
