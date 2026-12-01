import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { Select } from '../Select/Select.tsx';
import { SelectOption } from './SelectOption.tsx';

const meta = {
  title: 'Atoms/SelectOption',
  component: SelectOption,
  args: { value: 'yearly', label: 'Yearly' },
  render: (args) => (
    <Select aria-label="Billing period" placeholder="Choose a period">
      <SelectOption value="monthly" label="Monthly" />
      <SelectOption {...args} />
    </Select>
  ),
} satisfies Meta<typeof SelectOption>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Billing period' }));
    const option = await within(canvasElement.ownerDocument.body).findByRole('option', { name: 'Yearly' });
    await expect(option.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await userEvent.click(option);
    await expect(canvas.getByRole('combobox', { name: 'Billing period' })).toHaveTextContent('Yearly');
  },
};

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Billing period' }));
    const option = await within(canvasElement.ownerDocument.body).findByRole('option', { name: 'Yearly' });
    await expect(option).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
  },
};
