'use client';

import { useEffect, useRef, useState } from 'react';
import { isReadyMessage, PREVIEW_TREE, PREVIEW_WIDTHS, type PreviewWidth } from '../lib/preview-messages.ts';

/** Props of {@link PreviewFrame}. */
export interface PreviewFrameProps {
  readonly tree: unknown;
  readonly width: PreviewWidth;
}

/**
 * The generated screen in a frame, so its page template has a real screen width and its own landmarks.
 * This is the one raw element with `style` in the web app: the frame width and edge cannot be set with DS props.
 */
export function PreviewFrame({ tree, width }: PreviewFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const pixels = PREVIEW_WIDTHS[width];

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (isReadyMessage(event.data)) setReady(true);
    };
    window.addEventListener('message', receive);
    return () => {
      window.removeEventListener('message', receive);
    };
  }, []);

  useEffect(() => {
    if (ready)
      frame.current?.contentWindow?.postMessage({ type: PREVIEW_TREE, tree }, window.location.origin);
  }, [ready, tree]);

  return (
    <iframe
      ref={frame}
      src="/preview"
      title="Preview of the screen in Acme DS"
      style={{
        display: 'block',
        width: pixels === undefined ? '100%' : `min(100%, ${String(pixels)}px)`,
        height: '70vh',
        minHeight: '24rem',
        border: '1px solid var(--color-border-default)',
        borderRadius: 'var(--radius-md)',
        margin: '0 auto',
      }}
    />
  );
}
