'use client';

import { Text } from '@transpose/ds';
import { NODE_PATH_ATTRIBUTE, TreeRenderer } from '@transpose/renderer';
import { useEffect, useLayoutEffect, useState } from 'react';
import {
  parseTreeMessage,
  PREVIEW_READY,
  PREVIEW_SELECT,
  type PreviewState,
} from '../lib/preview-messages.ts';

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * An outline around the selected node: the box that its elements take. The marked `span` of a node has no box of its own.
 * This is the second raw element with `style` in the web app (decision `preview-in-iframe`): the box is measured.
 */
function SelectionOutline({
  selected,
  version,
}: {
  readonly selected: string | undefined;
  readonly version: unknown;
}) {
  const [box, setBox] = useState<Box | undefined>();

  useLayoutEffect(() => {
    const measure = () => {
      const wrapper =
        selected === undefined
          ? undefined
          : [...document.querySelectorAll(`[${NODE_PATH_ATTRIBUTE}]`)].find(
              (element) => element.getAttribute(NODE_PATH_ATTRIBUTE) === selected,
            );
      const rects = [...(wrapper?.children ?? [])]
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0 || rect.height > 0);
      if (rects.length === 0) {
        setBox(undefined);
        return;
      }
      const left = Math.min(...rects.map((rect) => rect.left));
      const top = Math.min(...rects.map((rect) => rect.top));
      const right = Math.max(...rects.map((rect) => rect.right));
      const bottom = Math.max(...rects.map((rect) => rect.bottom));
      setBox({
        left: left + window.scrollX,
        top: top + window.scrollY,
        width: right - left,
        height: bottom - top,
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [selected, version]);

  if (box === undefined) return null;
  return (
    <div
      aria-hidden
      data-selection-outline=""
      style={{
        position: 'absolute',
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        outline: '3px solid var(--color-focus-ring)',
        outlineOffset: '2px',
        pointerEvents: 'none',
        zIndex: 1,
      }}
    />
  );
}

/**
 * The inside of the preview frame. It tells the page that it is ready, then draws each tree that the page sends.
 * It accepts messages only from the page that holds the frame, on the same origin.
 * In selectable mode, a click on a node does not reach the node: the frame tells the page which node it was.
 */
export function PreviewScreen() {
  const [state, setState] = useState<PreviewState | undefined>(undefined);
  const selectable = state?.selectable === true;

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const message = parseTreeMessage(event.data);
      if (message !== undefined) setState(message);
    };
    window.addEventListener('message', receive);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => {
      window.removeEventListener('message', receive);
    };
  }, []);

  useEffect(() => {
    if (!selectable) return;
    const choose = (event: MouseEvent) => {
      const marked =
        event.target instanceof Element ? event.target.closest(`[${NODE_PATH_ATTRIBUTE}]`) : null;
      if (marked === null) return;
      event.preventDefault();
      event.stopPropagation();
      window.parent.postMessage(
        { type: PREVIEW_SELECT, path: marked.getAttribute(NODE_PATH_ATTRIBUTE) ?? '' },
        window.location.origin,
      );
    };
    document.addEventListener('click', choose, true);
    return () => {
      document.removeEventListener('click', choose, true);
    };
  }, [selectable]);

  if (state?.tree === undefined) {
    return (
      <main>
        <Text tone="muted">The screen appears here when the model starts to build it.</Text>
      </main>
    );
  }
  return (
    <>
      <TreeRenderer tree={state.tree} selectable={selectable} />
      {selectable && <SelectionOutline selected={state.selected} version={state.tree} />}
    </>
  );
}
