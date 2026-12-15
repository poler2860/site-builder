import { useEffect, useMemo } from 'react';
import grapesjs, { type Editor } from 'grapesjs';
import GjsEditor, { Canvas, WithEditor } from '@grapesjs/react';
import { X } from 'lucide-react';
import parserPostCSS from 'grapesjs-parser-postcss';
import { editorOptions } from '../editor/config';
import { setCurrentEditor, getEditor } from '../editor/instance';
import { attachTheme, detachTheme } from '../theme/state';
import { LeftPanel } from '../panels/LeftPanel';
import { RightPanel } from '../panels/RightPanel';
import { useApp } from '../store/app';
import { TopBar } from './TopBar';
import { modKey } from '../platform';

export function EditorScreen() {
  const session = useApp((s) => s.session)!;
  const previewing = useApp((s) => s.previewing);
  const device = useApp((s) => s.device);
  const zoom = useApp((s) => s.zoom);
  const options = useMemo(() => editorOptions(session.data), [session]);

  const onEditor = (editor: Editor) => {
    setCurrentEditor(editor);
    attachTheme(editor, session.data.siteTheme);
    // Changes after loading mark the project as edited.
    // The page body can be selected (to style it later) but has no move/copy/delete toolbar.
    const lockWrapper = () => editor.getWrapper()?.set({ toolbar: [], removable: false, copyable: false, draggable: false });
    editor.on('load', () => {
      lockWrapper();
      editor.on('page:select', lockWrapper);
      editor.on('update', () => useApp.getState().noteChange());
    });
  };

  useEffect(
    () => () => {
      const ed = getEditor();
      if (ed) detachTheme(ed);
      setCurrentEditor(null);
    },
    []
  );

  // Keep GrapesJS in sync with the toolbar state.
  useEffect(() => {
    getEditor()?.Devices.select(device);
  }, [device]);
  useEffect(() => {
    getEditor()?.Canvas.setZoom(zoom);
  }, [zoom]);
  useEffect(() => {
    const ed = getEditor();
    if (!ed) return;
    if (previewing) {
      ed.select();
      ed.runCommand('core:preview');
    } else if (ed.Commands.isActive('core:preview')) {
      ed.stopCommand('core:preview');
    }
  }, [previewing]);

  return (
    <GjsEditor
      className="gjs-host"
      style={{ height: '100%' }}
      grapesjs={grapesjs}
      options={options}
      plugins={[parserPostCSS]}
      onEditor={onEditor}
    >
      <div className={'editor' + (previewing ? ' previewing' : '')}>
        <WithEditor><TopBar /></WithEditor>
        <div className="editor-body">
          <WithEditor><LeftPanel /></WithEditor>
          <div className="canvas-area">
            <Canvas />
            {previewing && (
              <button className="btn preview-exit" onClick={() => useApp.getState().setPreviewing(false)}>
                <X size={15} /> Exit preview <span className="kbd">Esc</span>
              </button>
            )}
            {!previewing && <CanvasHint />}
          </div>
          <WithEditor><RightPanel /></WithEditor>
        </div>
      </div>
    </GjsEditor>
  );
}

function CanvasHint() {
  const changes = useApp((s) => s.changes);
  if (changes > 0) return null;
  return <div className="canvas-hint">Double-click text to edit · Drag sections from Insert · {modKey}+Z to undo</div>;
}
