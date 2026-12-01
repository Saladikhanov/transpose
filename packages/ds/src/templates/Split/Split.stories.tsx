import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Button } from '../../atoms/Button/Button.tsx';
import { Heading } from '../../atoms/Heading/Heading.tsx';
import { Image } from '../../atoms/Image/Image.tsx';
import { Text } from '../../atoms/Text/Text.tsx';

import { Split } from './Split.tsx';

const picture = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="720"><rect width="480" height="720" fill="#EEEEEE"/><rect x="40" y="80" width="400" height="48" fill="#222831"/><rect x="40" y="600" width="400" height="56" fill="#FFD369"/></svg>',
)}`;

const meta = {
  title: 'Templates/Split',
  component: Split,
  parameters: { layout: 'fullscreen' },
  args: {
    media: <Image src={picture} alt="Screenshot of a sign-in page" width={480} height={720} framed />,
    children: [
      <Heading key="h" level={1}>
        Sign in
      </Heading>,
      <Text key="t" tone="muted">
        Two regions and five elements.
      </Text>,
      <Button key="b" variant="primary">
        Approve plan
      </Button>,
    ],
  },
} satisfies Meta<typeof Split>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('main')).toBeInTheDocument();
    const image = canvas.getByRole('img', { name: 'Screenshot of a sign-in page' });
    const heading = canvas.getByRole('heading', { level: 1 });
    await expect(image.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  },
};

const tallPicture = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="3000"><rect width="480" height="3000" fill="#EEEEEE"/><rect x="40" y="2800" width="400" height="56" fill="#FFD369"/></svg>',
)}`;

export const TallMedia: Story = {
  args: {
    media: <Image src={tallPicture} alt="A long full-page screenshot" width={480} height={3000} framed />,
  },
};
