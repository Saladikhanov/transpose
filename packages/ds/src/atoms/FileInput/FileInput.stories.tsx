import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';
import { FormField } from '../../molecules/FormField/FormField.tsx';
import { FileInput } from './FileInput.tsx';

const meta = {
  title: 'Atoms/FileInput',
  component: FileInput,
  args: { accept: 'image/png,image/jpeg,image/webp', onChange: fn() },
  render: (args) => (
    <FormField label="Screenshot" hint="PNG, JPEG or WebP, up to 5 MB.">
      <FileInput {...args} />
    </FormField>
  ),
} satisfies Meta<typeof FileInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, args }) => {
    const input = canvas.getByLabelText<HTMLInputElement>('Screenshot');
    await expect(input).toHaveAccessibleDescription('PNG, JPEG or WebP, up to 5 MB.');
    await userEvent.upload(input, new File(['x'], 'sign-in.png', { type: 'image/png' }));
    await expect(input.files?.[0]?.name).toBe('sign-in.png');
    await expect(args.onChange).toHaveBeenCalled();
  },
};

export const Keyboard: Story = {
  play: async ({ canvas }) => {
    await userEvent.tab();
    await expect(canvas.getByLabelText('Screenshot')).toHaveFocus();
  },
};

export const Invalid: Story = { args: { invalid: true } };

export const Disabled: Story = { args: { disabled: true } };
