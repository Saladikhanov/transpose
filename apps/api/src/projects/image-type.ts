/** The image types an upload may have. */
export type ImageType = {
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly extension: 'png' | 'jpg' | 'webp';
};

/** The most screenshots in one upload: one flow (spec 000, section 4). */
export const MAX_SCREENSHOTS = 5;

/** The largest upload: 5 MB. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, prefix: readonly number[], offset = 0) =>
  prefix.every((byte, index) => bytes[offset + index] === byte);

/**
 * Reads the image type from the first bytes of the file, not from the name or the browser's MIME type.
 * Returns undefined for anything that is not PNG, JPEG or WebP.
 */
export function detectImageType(bytes: Uint8Array): ImageType | undefined {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { mimeType: 'image/png', extension: 'png' };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { mimeType: 'image/jpeg', extension: 'jpg' };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  return undefined;
}
