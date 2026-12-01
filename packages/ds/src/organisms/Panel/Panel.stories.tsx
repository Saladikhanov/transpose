import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Button } from '../../atoms/Button/Button.tsx';
import { Stack } from '../../atoms/Stack/Stack.tsx';
import { Text } from '../../atoms/Text/Text.tsx';
import { Panel } from './Panel.tsx';

const meta = {
  title: 'Organisms/Panel',
  component: Panel,
  args: {
    children: (
      <Stack gap="2">
        <Text>Pro plan, paid yearly.</Text>
        <Text tone="muted" size="caption">
          Next payment: 120 EUR.
        </Text>
      </Stack>
    ),
  },
} satisfies Meta<typeof Panel>;

export default meta;
type Story = StoryObj<typeof meta>;

const header = {
  title: 'Billing',
  description: 'Your plan renews on 1 January.',
  actions: <Button>Change plan</Button>,
};

export const Default: Story = {
  args: header,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 2, name: 'Billing' })).toBeInTheDocument();
  },
};

export const WithoutHeader: Story = {};

export const LongTitle: Story = {
  args: { ...header, title: 'Billing and invoices for the whole organisation, including past years' },
};
