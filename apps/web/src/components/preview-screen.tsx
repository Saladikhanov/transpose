'use client';

import { Text } from '@transpose/ds';
import { TreeRenderer } from '@transpose/renderer';
import { useEffect, useState } from 'react';
import { parseTreeMessage, PREVIEW_READY } from '../lib/preview-messages.ts';

/**
 * The inside of the preview frame. It tells the page that it is ready, then draws each tree that the page sends.
 * It accepts messages only from the page that holds the frame, on the same origin.
 */
export function PreviewScreen() {
  const [tree, setTree] = useState<unknown>(undefined);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const message = parseTreeMessage(event.data);
      if (message !== undefined) setTree(message.tree);
    };
    window.addEventListener('message', receive);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => {
      window.removeEventListener('message', receive);
    };
  }, []);

  if (tree === undefined) {
    return (
      <main>
        <Text tone="muted">The screen appears here when the model starts to build it.</Text>
      </main>
    );
  }
  return <TreeRenderer tree={tree} />;
}
