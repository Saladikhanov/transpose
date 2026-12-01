import { billingTree, signInTree } from '@transpose/manifest/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { TreeRenderer } from './TreeRenderer.tsx';

const meta = {
  title: 'Renderer/TreeRenderer',
  component: TreeRenderer,
  parameters: { layout: 'fullscreen' },
  args: { tree: signInTree },
} satisfies Meta<typeof TreeRenderer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignIn: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    await expect(canvas.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription(
      'We never share it.',
    );
    await expect(canvas.getByRole('button', { name: 'Continue' })).toHaveAttribute('type', 'submit');
  },
};

export const BillingWithSlots: Story = {
  args: { tree: billingTree },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Cancel plan' }));
    const page = within(canvasElement.ownerDocument.body);
    await expect(await page.findByRole('dialog', { name: 'Cancel plan?' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
  },
};

export const OneBrokenNode: Story = {
  args: {
    tree: {
      component: 'Stack',
      children: [
        { component: 'Heading', props: { level: 1 }, children: ['Profile'] },
        { component: 'Card', children: ['Not in the DS'] },
        { component: 'Button', props: { variant: 'danger' }, children: ['Delete'] },
        { component: 'Text', children: ['This line still renders.'] },
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('group', { name: 'Cannot render Card' })).toHaveTextContent(
      'Unknown component "Card".',
    );
    await expect(canvas.getByRole('group', { name: 'Cannot render Button' })).toHaveTextContent('variant');
    await expect(canvas.getByText('This line still renders.')).toBeInTheDocument();
  },
};

export const NotATree: Story = {
  args: { tree: { title: 'no component key' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('group', { name: 'Cannot render node' })).toBeInTheDocument();
  },
};
