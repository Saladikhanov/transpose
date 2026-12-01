import { createContext, useContext, useState, type ReactNode } from 'react';

/** `system` follows the device setting. */
export type Mode = 'light' | 'dark' | 'system';

/** Props of {@link AcmeProvider}. */
export interface AcmeProviderProps {
  readonly mode?: Mode;
  readonly children: ReactNode;
}

const PortalContainer = createContext<HTMLElement | null>(null);

/**
 * Returns the element that dialogs and other layers render into.
 * It sits inside the provider, so a layer keeps the theme and mode of the provider around it.
 */
export function usePortalContainer(): HTMLElement | null {
  return useContext(PortalContainer);
}

/** Applies the Acme theme and a mode to everything inside it, layers included. Modes can be nested. */
export function AcmeProvider({ mode = 'system', children }: AcmeProviderProps) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  return (
    <div
      data-theme="acme"
      data-mode={mode === 'system' ? undefined : mode}
      className="bg-surface-page font-body text-text-primary"
    >
      <PortalContainer.Provider value={container}>{children}</PortalContainer.Provider>
      <div ref={setContainer} />
    </div>
  );
}
