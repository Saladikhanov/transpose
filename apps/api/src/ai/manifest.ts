import type { Manifest } from '@transpose/manifest';
import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };

/** The built manifest of Acme DS. Turbo builds it before the API starts or is tested. */
export const MANIFEST = manifestJson as unknown as Manifest;
