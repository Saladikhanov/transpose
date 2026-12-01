import { cva } from 'class-variance-authority';

const image = cva('block h-auto max-w-full', {
  variants: { framed: { true: 'rounded-(--radius-sm) border border-border-default', false: '' } },
  defaultVariants: { framed: false },
});

const MAX_SIZE = 4000;

/** Only pictures that the page owns: embedded data, a blob made in the browser, or a path on this site. */
function isOwnSource(src: string): boolean {
  return (
    src.startsWith('data:image/') || src.startsWith('blob:') || (src.startsWith('/') && !src.startsWith('//'))
  );
}

const clamp = (size: number) => Math.min(MAX_SIZE, Math.max(1, Math.round(size)));

/** Props of {@link Image}. `width` and `height` are the image size in pixels; they keep the space, so the page does not jump. */
export interface ImageProps {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly framed?: boolean;
}

/**
 * A picture that scales down to fit its column and keeps its aspect ratio.
 * It loads only pictures from `data:`, `blob:` or a path on this site. For any other `src` it shows an empty box of the same size.
 * Use `alt=""` only for a picture that adds nothing to the text near it.
 */
export function Image({ src, alt, width, height, framed = false }: ImageProps) {
  const size = { width: clamp(width), height: clamp(height) };
  if (!isOwnSource(src)) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`${image({ framed })} w-full bg-surface-raised`}
        style={{ aspectRatio: `${String(size.width)} / ${String(size.height)}`, maxWidth: size.width }}
      />
    );
  }
  return <img src={src} alt={alt} {...size} decoding="async" className={image({ framed })} />;
}
