import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { FormField } from '../../molecules/FormField/FormField.tsx';
import { SelectOption } from '../SelectOption/SelectOption.tsx';
import { Select } from './Select.tsx';

const options = [
  <SelectOption key="m" value="monthly" label="Monthly" />,
  <SelectOption key="y" value="yearly" label="Yearly" />,
  <SelectOption key="l" value="lifetime" label="Lifetime" disabled />,
];

const meta = {
  title: 'Atoms/Select',
  component: Select,
  args: {
    'aria-label': 'Billing period',
    placeholder: 'Choose a period',
    onValueChange: fn(),
    children: options,
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Placeholder: Story = {
  play: async ({ canvas, canvasElement, args }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Billing period' }));
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByRole('option', { name: 'Yearly' }));
    await expect(args.onValueChange).toHaveBeenCalledWith('yearly');
    await expect(canvas.getByRole('combobox', { name: 'Billing period' })).toHaveTextContent('Yearly');
  },
};

export const WithValue: Story = { args: { defaultValue: 'monthly' } };

export const Keyboard: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.tab();
    const trigger = canvas.getByRole('combobox', { name: 'Billing period' });
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await expect(args.onValueChange).toHaveBeenCalled();
  },
};

export const InFormField: Story = {
  render: () => (
    <FormField label="Billing period" hint="You can change it later." required>
      <Select placeholder="Choose a period">{options}</Select>
    </FormField>
  ),
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole('combobox', { name: /Billing period/ });
    await expect(trigger).toHaveAccessibleDescription('You can change it later.');
  },
};

export const Invalid: Story = { args: { invalid: true } };

export const Disabled: Story = { args: { disabled: true, defaultValue: 'monthly' } };

export const HitTarget: Story = {
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole('combobox', { name: 'Billing period' });
    await expect(trigger.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};
