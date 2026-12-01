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
 * Use `alt=""` only for a picture that adds nothing to the text near it.
 */
export function Image({ src, alt, width, height, framed = false }: ImageProps) {
  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      decoding="async"
      className={`block h-auto max-w-full ${framed ? 'rounded-(--radius-sm) border border-border-default' : ''}`}
    />
  );
}
