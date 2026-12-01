import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';
import { Input } from '../../atoms/Input/Input.tsx';
import { FormField } from './FormField.tsx';

const meta = {
  title: 'Molecules/FormField',
  component: FormField,
  args: {
    label: 'Email',
    children: <Input type="email" name="email" autoComplete="email" placeholder="name@company.com" />,
  },
} satisfies Meta<typeof FormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { hint: 'We send the receipt here.' },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByText('Email'));
    const input = canvas.getByRole('textbox', { name: 'Email' });
    await expect(input).toHaveFocus();
    await expect(input).toHaveAccessibleDescription('We send the receipt here.');
  },
};

export const WithError: Story = {
  args: {
    hint: 'We send the receipt here.',
    error: 'Enter a full email address, for example name@company.com.',
  },
  play: async ({ canvas }) => {
    const input = canvas.getByRole('textbox', { name: 'Email' });
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription(
      'We send the receipt here. Enter a full email address, for example name@company.com.',
    );
  },
};

export const Required: Story = {
  args: { required: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('textbox', { name: 'Email (required)' })).toBeRequired();
  },
};
