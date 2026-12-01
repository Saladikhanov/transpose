'use client';

import { Button, Dialog, FormField, Input, Select, SelectOption, Stack } from '@transpose/ds';
import { ELEMENT_KINDS, type SemanticElement } from '@transpose/events';
import { useState } from 'react';
import type { ElementDraft } from '../lib/tree-edit.ts';

/** What the dialog is for: changing an element, or adding one to a region. */
export type DialogTarget =
  | { readonly type: 'edit'; readonly element: SemanticElement }
  | { readonly type: 'add'; readonly regionId: string };

/** Props of {@link ElementDialog}. */
export interface ElementDialogProps {
  readonly target: DialogTarget;
  readonly onSave: (draft: ElementDraft) => void;
  readonly onDelete: () => void;
  readonly onClose: () => void;
}

const FORM_ID = 'element-form';

/** A window to change the text and the kind of one element, or to add a new element. */
export function ElementDialog({ target, onSave, onDelete, onClose }: ElementDialogProps) {
  const start =
    target.type === 'edit' ? target.element : { kind: 'text' as const, text: '', label: undefined };
  const [text, setText] = useState(start.text);
  const [label, setLabel] = useState(start.label ?? '');
  const [kind, setKind] = useState<ElementDraft['kind']>(start.kind);
  const isEdit = target.type === 'edit';

  return (
    <Dialog
      open
      title={isEdit ? 'Edit element' : 'Add element'}
      description={
        isEdit
          ? 'Change what the plan says about this element.'
          : 'Add an element that the screenshot shows but the model missed.'
      }
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      actions={
        <>
          {isEdit && (
            <Button variant="ghost" onClick={onDelete}>
              Delete element
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form={FORM_ID}>
            {isEdit ? 'Save changes' : 'Add element'}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ kind, text, label });
        }}
      >
        <Stack gap="4">
          <FormField label="Kind">
            <Select
              name="kind"
              defaultValue={kind}
              onValueChange={(value) => {
                const found = ELEMENT_KINDS.find((item) => item === value);
                if (found !== undefined) setKind(found);
              }}
            >
              {ELEMENT_KINDS.map((item) => (
                <SelectOption key={item} value={item} label={item} />
              ))}
            </Select>
          </FormField>
          <FormField
            label="Name"
            hint="What the element is called, for example Email. Leave it empty if it has no name."
          >
            <Input
              name="label"
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
              }}
              autoComplete="off"
            />
          </FormField>
          <FormField label="Text on the screen" hint="Leave it empty when the element has no text.">
            <Input
              value={text}
              onChange={(event) => {
                setText(event.target.value);
              }}
              autoComplete="off"
            />
          </FormField>
        </Stack>
      </form>
    </Dialog>
  );
}
