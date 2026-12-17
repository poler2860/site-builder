import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import grapesjs, { type Editor } from 'grapesjs';
import GjsEditor, { Canvas, WithEditor } from '@grapesjs/react';
import { X } from 'lucide-react';
import parserPostCSS from 'grapesjs-parser-postcss';
import { DESKTOP_MIN_WIDTH, editorOptions } from '../editor/config';
import { setCurrentEditor, getEditor } from '../editor/instance';
import { attachStyles, detachStyles } from '../editor/styles';
import { attachTextToolbar, textToolbar } from '../editor/textToolbar';
import { attachCanvasRuntime, setCanvasPreview } from '../editor/canvasRuntime';
import { libraryComponents } from '../library/components';
import { attachSaved } from '../library/saved';
import { attachSiteInfo } from '../project/siteInfo';
import { PageSettings } from './PageSettings';
import { TranslateDialog } from './TranslateDialog';
import { ExportDialog } from './ExportDialog';
import { attachTheme, detachTheme } from '../theme/state';
import { LeftPanel } from '../panels/LeftPanel';
import { RightPanel } from '../panels/RightPanel';
import { useApp } from '../store/app';
import { TopBar } from './TopBar';
import { fitZoom } from './editorActions';
import { modKey } from '../platform';

const PLUGINS = [parserPostCSS, libraryComponents];

export function EditorScreen() {
  const session = useApp((s) => s.session)!;
  const previewing = useApp((s) => s.previewing);
  const device = useApp((s) => s.device);
  const zoom = useApp((s) => s.zoom);
  const options = useMemo(() => ({ ...editorOptions(session.data), richTextEditor: { actions: textToolbar(getEditor) } }), [session]);

  const onEditor = (editor: Editor) => {
    setCurrentEditor(editor);
    // Even with storage off, GrapesJS builds the project data after every change. That is wasted work
    // and resets the text being typed in. Saving goes through project/actions.ts.
    editor.Storage.setAutosave(false);
    attachTheme(editor, session.data.siteTheme);
    attachStyles(editor);
    attachTextToolbar(editor);
    attachSaved(editor, session.data.savedSections);
    attachSiteInfo(editor, session.data.siteInfo);
    attachCanvasRuntime(editor);
    // Changes after loading mark the project as edited.
    // The page body can be selected (to style it later) but has no move/copy/delete toolbar.
    const lockWrapper = () => editor.getWrapper()?.set({ toolbar: [], removable: false, copyable: false, draggable: false });
    editor.on('load', () => {
      lockWrapper();
      editor.Canvas.setZoom(useApp.getState().zoom); // may have been set before the canvas existed
      editor.on('page:select', lockWrapper);
      editor.on('update', () => useApp.getState().noteChange());
    });
  };

  useEffect(
    () => () => {
      const ed = getEditor();
      if (ed) {
        detachStyles(ed);
        detachTheme(ed);
      }
      setCurrentEditor(null);
    },
    []
  );

  const canvasArea = useRef<HTMLDivElement>(null);
  const canvasVars = useDesktopFit(canvasArea);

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
    const config = ed.getConfig() as { defaultCommand?: string };
    setCanvasPreview(previewing);
    if (previewing) {
      ed.select();
      ed.runCommand('core:preview');
      // After every zoom, screen size or page change the engine starts its select tool again, also in Preview.
      config.defaultCommand = '';
    } else if (ed.Commands.isActive('core:preview')) {
      config.defaultCommand = 'select-comp';
      ed.stopCommand('core:preview');
    }
  }, [previewing]);

  return (
    <GjsEditor
      className="gjs-host"
      style={{ height: '100%' }}
      grapesjs={grapesjs}
      options={options}
      plugins={PLUGINS}
      onEditor={onEditor}
    >
      <div className={'editor' + (previewing ? ' previewing' : '')}>
        <WithEditor><TopBar /></WithEditor>
        <div className="editor-body">
          <WithEditor><LeftPanel /></WithEditor>
          <div className="canvas-area" ref={canvasArea} data-device={device} style={canvasVars}>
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
        <WithEditor><PageSettings /><TranslateDialog /><ExportDialog /></WithEditor>
      </div>
    </GjsEditor>
  );
}

/**
 * Desktop view: lay the page out at least DESKTOP_MIN_WIDTH wide and zoom out to fit, filling the canvas area.
 * A zoom the user picked is kept; only the automatic one follows the window size.
 */
function useDesktopFit(ref: React.RefObject<HTMLDivElement | null>): React.CSSProperties {
  const device = useApp((s) => s.device);
  const zoom = useApp((s) => s.zoom);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const auto = useRef(100);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setArea({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  useLayoutEffect(() => {
    const app = useApp.getState();
    if (!area.width || app.zoom !== auto.current) return;
    auto.current = device === 'desktop' ? fitZoom('desktop') : 100;
    app.setZoom(auto.current);
  }, [device, area.width]);

  const scale = zoom / 100;
  const width = Math.max(DESKTOP_MIN_WIDTH, area.width / scale);
  return {
    ['--page-w' as string]: `${width}px`,
    ['--page-h' as string]: `${area.height / scale}px`,
    ['--page-x' as string]: `${(area.width - width * scale) / 2}px`,
  };
}

function CanvasHint() {
  const changes = useApp((s) => s.changes);
  if (changes > 0) return null;
  return <div className="canvas-hint">Double-click text to edit · Drag sections from Insert · {modKey}+Z to undo</div>;
}
