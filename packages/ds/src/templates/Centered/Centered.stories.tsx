import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Button } from '../../atoms/Button/Button.tsx';
import { Heading } from '../../atoms/Heading/Heading.tsx';
import { Input } from '../../atoms/Input/Input.tsx';
import { Text } from '../../atoms/Text/Text.tsx';
import { FormField } from '../../molecules/FormField/FormField.tsx';
import { Centered } from './Centered.tsx';

const meta = {
  title: 'Templates/Centered',
  component: Centered,
  parameters: { layout: 'fullscreen' },
  args: {
    children: [
      <Heading key="h" level={1}>
        Sign in
      </Heading>,
      <Text key="t" tone="muted">
        Use the email you signed up with.
      </Text>,
      <FormField key="f" label="Email">
        <Input type="email" name="email" autoComplete="email" />
      </FormField>,
      <Button key="b" variant="primary" width="full">
        Continue
      </Button>,
    ],
  },
} satisfies Meta<typeof Centered>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignIn: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('main')).toBeInTheDocument();
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent('Sign in');
  },
};

export const Wide: Story = { args: { width: 'lg' } };
