'use client';

import { AcmeProvider } from '@transpose/ds';
import type { ReactNode } from 'react';

/** Puts the Acme theme around the app. It follows the device setting for light and dark. */
export function Providers({ children }: { readonly children: ReactNode }) {
  return <AcmeProvider>{children}</AcmeProvider>;
}
