import { useEffect, useRef } from 'react';
import { getEditor } from '../editor/instance';
import { attachOverlay } from './overlay';

/** The layer over the pages with outlines and handles. Shown while Design mode runs. */
export function CanvasOverlay() {
  const ref = useRef<HTMLDivElement>(null);
  // An ordinary effect: it runs after Design mode has started (a layout effect of EditorScreen).
  useEffect(() => {
    const editor = getEditor();
    const layer = ref.current;
    if (editor && layer?.parentElement) return attachOverlay(editor, layer.parentElement, layer);
  }, []);
  return <div className="canvas-overlay" ref={ref} aria-hidden="true" />;
}
