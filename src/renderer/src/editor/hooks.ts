import { useEffect, useReducer } from 'react';
import { useEditor } from '@grapesjs/react';

/** Re-render the calling component whenever one of the GrapesJS events fires. */
export function useEditorEvents(events: string) {
  const editor = useEditor();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let frame = 0;
    const handler = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(bump);
    };
    editor.on(events, handler);
    return () => {
      cancelAnimationFrame(frame);
      editor.off(events, handler);
    };
  }, [editor, events]);
  return editor;
}
