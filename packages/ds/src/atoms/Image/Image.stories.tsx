import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Image } from './Image.tsx';

const picture = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#393E46"/><rect x="200" y="120" width="240" height="160" rx="8" fill="#FFD369"/></svg>',
)}`;

const meta = {
  title: 'Atoms/Image',
  component: Image,
  args: { src: picture, alt: 'A yellow card on a dark page', width: 640, height: 400 },
} satisfies Meta<typeof Image>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const image = canvas.getByRole('img', { name: 'A yellow card on a dark page' });
    await expect(image).toHaveAttribute('width', '640');
    await expect(image).toHaveAttribute('height', '400');
  },
};

export const Framed: Story = { args: { framed: true } };

export const NarrowColumn: Story = {
  decorators: [(Story) => <div style={{ width: 240 }}>{Story()}</div>],
  play: async ({ canvas }) => {
    const image = canvas.getByRole('img');
    await expect(image.getBoundingClientRect().width).toBeLessThanOrEqual(240);
  },
};
