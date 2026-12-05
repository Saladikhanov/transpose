'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  isReadyMessage,
  parseOutlineMessage,
  parseSelectMessage,
  PREVIEW_HEIGHT,
  PREVIEW_TREE,
  PREVIEW_WIDTHS,
  scaleToFit,
  type PreviewWidth,
} from '../lib/preview-messages.ts';

/** Props of {@link PreviewFrame}. */
export interface PreviewFrameProps {
  readonly tree: unknown;
  readonly width: PreviewWidth;
  readonly selectable: boolean;
  readonly selected: string | undefined;
  readonly onSelect: (nodePath: string) => void;
  readonly onOutline: (visible: boolean) => void;
}

/**
 * The generated screen in a frame with a real screen width (Phone 390, Tablet 768, Desktop 1280 pixels), so its page
 * template and its responsive rules work as on a device. The frame is scaled down when the column is narrower.
 * The `sandbox` blocks navigation, popups, forms and downloads. It does not isolate scripts: the same origin is needed
 * for `postMessage`, and the content security policy of `/preview` is the real guard (decision `preview-in-iframe`).
 * This is the one raw element with `style` in the web app: the size and the edge cannot be set with DS props.
 */
export function PreviewFrame({ tree, width, selectable, selected, onSelect, onOutline }: PreviewFrameProps) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ tree, selectable, selected });
  const choose = useRef(onSelect);
  const outline = useRef(onOutline);
  const [available, setAvailable] = useState(0);
  const pixels = PREVIEW_WIDTHS[width];
  const scale = scaleToFit(pixels, available);

  latest.current = { tree, selectable, selected };
  choose.current = onSelect;
  outline.current = onOutline;

  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const observer = new ResizeObserver(() => {
      setAvailable(element.clientWidth);
    });
    observer.observe(element);
    setAvailable(element.clientWidth);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const send = () => {
      const { tree: current, selectable: mode, selected: node } = latest.current;
      frame.current?.contentWindow?.postMessage(
        { type: PREVIEW_TREE, tree: current, selectable: mode, selected: node ?? null },
        window.location.origin,
      );
    };
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (isReadyMessage(event.data)) send();
      const picked = parseSelectMessage(event.data);
      if (picked !== undefined && latest.current.selectable) choose.current(picked.path);
      const drawn = parseOutlineMessage(event.data);
      if (drawn !== undefined) outline.current(drawn.visible);
    };
    window.addEventListener('message', receive);
    return () => {
      window.removeEventListener('message', receive);
    };
  }, []);

  useEffect(() => {
    frame.current?.contentWindow?.postMessage(
      { type: PREVIEW_TREE, tree, selectable, selected: selected ?? null },
      window.location.origin,
    );
  }, [tree, selectable, selected]);

  return (
    <div ref={box} style={{ width: '100%' }}>
      <div
        style={{
          width: pixels * scale,
          height: PREVIEW_HEIGHT * scale,
          margin: '0 auto',
          overflow: 'hidden',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-md)',
        }}
      >
        <iframe
          ref={frame}
          src="/preview"
          title="Preview of the screen in Acme DS"
          sandbox="allow-scripts allow-same-origin"
          style={{
            display: 'block',
            width: pixels,
            height: PREVIEW_HEIGHT,
            border: 0,
            transform: `scale(${String(scale)})`,
            transformOrigin: '0 0',
          }}
        />
      </div>
    </div>
  );
}
