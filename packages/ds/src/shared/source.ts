/**
 * True for a picture source that the page owns: embedded data, a blob made in the browser, or a path on this site.
 * A component accepts no other source, because a model can write a tree and the preview must not call another host.
 */
export function isOwnSource(src: string): boolean {
  return (
    src.startsWith('data:image/') || src.startsWith('blob:') || (src.startsWith('/') && !src.startsWith('//'))
  );
}
