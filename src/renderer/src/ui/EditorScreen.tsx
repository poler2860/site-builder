import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import grapesjs, { type Editor } from 'grapesjs';
import GjsEditor, { Canvas, WithEditor } from '@grapesjs/react';
import parserPostCSS from 'grapesjs-parser-postcss';
import { DESKTOP_MIN_WIDTH, editorOptions } from '../editor/config';
import { setCurrentEditor, getEditor } from '../editor/instance';
import { attachStyles, detachStyles } from '../editor/styles';
import { attachTextToolbar, textToolbar } from '../editor/textToolbar';
import { attachCanvasRuntime, setCanvasPreview } from '../editor/canvasRuntime';
import { PREVIEW_EVENT, libraryComponents } from '../library/components';
import { attachSaved } from '../library/saved';
import { attachSiteInfo } from '../project/siteInfo';
import { PageSettings } from './PageSettings';
import { TranslateDialog } from './TranslateDialog';
import { ExportDialog } from './ExportDialog';
import { attachTheme, detachTheme } from '../theme/state';
import { LeftPanel } from '../panels/LeftPanel';
import { RightPanel } from '../panels/RightPanel';
import { CanvasOverlay } from '../canvas/CanvasOverlay';
import { FrameLabels } from '../canvas/FrameLabels';
import { DesignTools } from '../canvas/DesignTools';
import { startDesignMode, stopDesignMode } from '../canvas/designMode';
import { useApp } from '../store/app';
import { TopBar } from './TopBar';
import { fitZoom } from './editorActions';
import { modKey } from '../platform';

const PLUGINS = [parserPostCSS, libraryComponents];

/** The engine's select tool. */
const SELECT_COMMAND = 'select-comp';

export function EditorScreen() {
  const session = useApp((s) => s.session)!;
  const previewing = useApp((s) => s.previewing);
  const device = useApp((s) => s.device);
  const zoom = useApp((s) => s.zoom);
  const mode = useApp((s) => s.mode);
  const [loaded, setLoaded] = useState(false);
  const design = mode === 'design' && !previewing && loaded; // Preview always shows one screen size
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
      setLoaded(true);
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
  const canvasVars = useDesktopFit(canvasArea, design);

  // Design mode runs on top of the same editor. First in this list: the ones below need its result.
  useLayoutEffect(() => {
    const ed = getEditor();
    if (!design || !ed || !canvasArea.current) return;
    startDesignMode(ed, canvasArea.current);
    return stopDesignMode;
  }, [design]);

  // Keep GrapesJS in sync with the toolbar state. Design mode has its own zoom and frame sizes.
  useEffect(() => {
    if (!design) getEditor()?.Devices.select(device);
  }, [device, design]);
  useEffect(() => {
    if (!design) getEditor()?.Canvas.setZoom(zoom);
  }, [zoom, design]);
  useEffect(() => {
    const ed = getEditor();
    if (!ed) return;
    const config = ed.getConfig() as { defaultCommand?: string };
    setCanvasPreview(previewing);
    ed.trigger(PREVIEW_EVENT);
    if (previewing) {
      ed.select();
      ed.runCommand('core:preview');
      // After every zoom, screen size or page change the engine starts its select tool again, also in Preview.
      config.defaultCommand = '';
    } else if (ed.Commands.isActive('core:preview')) {
      config.defaultCommand = SELECT_COMMAND;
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
          <div className="canvas-area" ref={canvasArea} data-device={design ? undefined : device} style={canvasVars}>
            <Canvas />
            {design && <CanvasOverlay />}
            {design && <FrameLabels />}
            {design && <DesignTools />}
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
function useDesktopFit(ref: React.RefObject<HTMLDivElement | null>, off: boolean): React.CSSProperties {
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
    if (off || !area.width || app.zoom !== auto.current) return;
    auto.current = device === 'desktop' ? fitZoom('desktop') : 100;
    app.setZoom(auto.current);
  }, [device, area.width, off]);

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
