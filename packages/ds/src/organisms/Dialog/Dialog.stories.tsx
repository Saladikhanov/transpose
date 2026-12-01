import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { Button } from '../../atoms/Button/Button.tsx';
import { Text } from '../../atoms/Text/Text.tsx';
import { Dialog } from './Dialog.tsx';

const meta = {
  title: 'Organisms/Dialog',
  component: Dialog,
  args: {
    title: 'Delete project?',
    actions: [
      <Button key="cancel">Cancel</Button>,
      <Button key="delete" variant="primary">
        Delete
      </Button>,
    ],
  },
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const description = 'This removes the project and its 12 screens. You cannot undo it.';

export const OpenAndClose: Story = {
  args: { description, trigger: <Button>Delete project</Button> },
  play: async ({ canvas, canvasElement }) => {
    const trigger = canvas.getByRole('button', { name: 'Delete project' });
    await userEvent.click(trigger);
    const page = within(canvasElement.ownerDocument.body);
    const dialog = await page.findByRole('dialog', { name: 'Delete project?' });
    await expect(dialog).toHaveAccessibleDescription(description);
    await userEvent.keyboard('{Escape}');
    await expect(page.queryByRole('dialog')).not.toBeInTheDocument();
    await expect(trigger).toHaveFocus();
  },
};

export const FocusStaysInside: Story = {
  args: { defaultOpen: true, description },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const dialog = await page.findByRole('dialog');
    for (let step = 0; step < 5; step += 1) {
      await userEvent.tab();
      await expect(dialog).toContainElement(canvasElement.ownerDocument.activeElement as HTMLElement);
    }
  },
};

export const LongContent: Story = {
  args: {
    defaultOpen: true,
    title: 'Terms of use',
    children: Array.from({ length: 12 }, (_, index) => (
      <Text key={index}>Section {index + 1}. You keep the rights to the screens you upload.</Text>
    )),
  },
};
