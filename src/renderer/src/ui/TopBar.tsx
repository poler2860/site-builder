import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  Check, ChevronDown, Download, Eye, FileText, FolderOpen, HelpCircle, Home, Languages, Monitor, Plus, Redo2, Save, Settings2, Smartphone, Tablet, Undo2, X, LayoutGrid,
} from 'lucide-react';
import { useEditorEvents } from '../editor/hooks';
import { pageFileName } from '../export/fileNames';
import { openExport } from '../export/exportPage';
import { flushEdits } from '../editor/flush';
import { STYLE_EVENT } from '../editor/styles';
import { modKey } from '../platform';
import { goToFrame, hideFrame, switchMode } from '../canvas/designMode';
import { useApp, type DeviceId } from '../store/app';
import { Logo } from './StartScreen';
import { Tip } from './Tip';
import { addPage, chooseDevice, showPreview, zoomStep, zoomToFit, zoomToSelection } from './editorActions';
import { leaveToStart, openProjectDialog, saveProject } from '../project/actions';

const DEVICE_BUTTONS: { id: DeviceId; label: string; icon: typeof Monitor; key: string }[] = [
  { id: 'desktop', label: 'Desktop', icon: Monitor, key: `${modKey}+1` },
  { id: 'tablet', label: 'Tablet', icon: Tablet, key: `${modKey}+2` },
  { id: 'mobile', label: 'Mobile', icon: Smartphone, key: `${modKey}+3` },
];

export function TopBar() {
  const editor = useEditorEvents(`page undo redo change:changesCount ${STYLE_EVENT}`);
  const { projectName, filePath, dirty, device, zoom, mode, designTrial, hiddenFrames, previewing, setZoom, setHelpOpen } = useApp();
  const design = mode === 'design' && !previewing;
  const pages = editor.Pages.getAll();
  const page = editor.Pages.getSelected();
  const um = editor.UndoManager;

  const exportPage = () => void openExport();

  return (
    <header className="topbar">
      <div className="topbar-group topbar-left">
        <Menu.Root>
          <Menu.Trigger asChild>
            <button className="brand-mark" aria-label="Main menu"><Logo size={16} /></button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content className="menu" align="start" sideOffset={6}>
              <Menu.Item className="menu-item" onSelect={() => void leaveToStart()}><LayoutGrid size={15} /> Start screen <span className="menu-hint">{modKey}+N</span></Menu.Item>
              <Menu.Item className="menu-item" onSelect={() => void openProjectDialog()}><FolderOpen size={15} /> Open… <span className="menu-hint">{modKey}+O</span></Menu.Item>
              <Menu.Separator className="menu-sep" />
              <Menu.Item className="menu-item" onSelect={() => void saveProject(false)}><Save size={15} /> Save <span className="menu-hint">{modKey}+S</span></Menu.Item>
              <Menu.Item className="menu-item" onSelect={() => void saveProject(true)}><Save size={15} /> Save as… <span className="menu-hint">{modKey}+Shift+S</span></Menu.Item>
              <Menu.Separator className="menu-sep" />
              <Menu.Item className="menu-item" onSelect={exportPage}><Download size={15} /> Export… <span className="menu-hint">{modKey}+E</span></Menu.Item>
              <Menu.Separator className="menu-sep" />
              <Menu.Item className="menu-item" onSelect={() => setHelpOpen(true)}><HelpCircle size={15} /> How to use <span className="menu-hint">F1</span></Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
        <div className="project-name" title={filePath ?? 'Not saved yet'}>
          {projectName}
          {dirty ? <span className="dirty">Edited</span> : !filePath && <span className="dirty">Not saved</span>}
        </div>
        <span className="divider" />
        <Menu.Root>
          <Menu.Trigger asChild>
            <button className="page-switch" aria-label="Switch page">
              <FileText size={15} />
              <span>{page?.getName() || 'Page'}</span>
              <ChevronDown size={14} />
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content className="menu" align="start" sideOffset={6}>
              <div className="menu-label">Pages</div>
              {pages.map((p, i) => (
                <Menu.Item key={p.getId()} className="menu-item" onSelect={() => editor.Pages.select(p)}>
                  {i === 0 ? <Home size={15} /> : <FileText size={15} />}
                  {p.getName()}
                  <span className="menu-hint">{pageFileName(editor, p)}</span>
                </Menu.Item>
              ))}
              {!previewing && (
                <>
                  <Menu.Separator className="menu-sep" />
                  <Menu.Item className="menu-item" onSelect={() => addPage(editor)}><Plus size={15} /> Add page</Menu.Item>
                  {page && <Menu.Item className="menu-item" onSelect={() => useApp.getState().openPageSettings(page.getId())}><Settings2 size={15} /> Page settings…</Menu.Item>}
                  {page && <Menu.Item className="menu-item" onSelect={() => useApp.getState().openTranslate(page.getId())}><Languages size={15} /> Create a translation…</Menu.Item>}
                </>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>

      <div className="topbar-group topbar-center">
        {designTrial && !previewing && (
          <div className="segmented" role="group" aria-label="Mode">
            <button aria-pressed={mode === 'simple'} onClick={() => void switchMode('simple', editor)}>Simple</button>
            <button aria-pressed={mode === 'design'} onClick={() => void switchMode('design', editor)}>Design</button>
          </div>
        )}
        <div className="segmented" role="group" aria-label="Screen size">
          {DEVICE_BUTTONS.map(({ id, label, icon: Icon, key }) => (
            <Tip key={id} label={design ? `${hiddenFrames.includes(id) ? 'Show' : 'Go to'} ${label}` : `${label} view`} keys={key}>
              <button aria-pressed={device === id} data-off={(design && hiddenFrames.includes(id)) || undefined} onClick={() => chooseDevice(id)}>
                <Icon size={15} /> {label}
              </button>
            </Tip>
          ))}
        </div>
        <Menu.Root>
          <Menu.Trigger asChild>
            <button className="btn ghost zoom-btn" aria-label="Zoom">{zoom}% <ChevronDown size={14} /></button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content className="menu" align="center" sideOffset={6}>
              <Menu.Item className="menu-item" onSelect={() => zoomStep(1)}>Zoom in <span className="menu-hint">{modKey}+=</span></Menu.Item>
              <Menu.Item className="menu-item" onSelect={() => zoomStep(-1)}>Zoom out <span className="menu-hint">{modKey}+-</span></Menu.Item>
              <Menu.Separator className="menu-sep" />
              {[50, 75, 100, 150].map((z) => (
                <Menu.Item key={z} className="menu-item" onSelect={() => setZoom(z)}>{z}%</Menu.Item>
              ))}
              <Menu.Item className="menu-item" onSelect={() => zoomToFit()}>Fit to window <span className="menu-hint">Shift+1</span></Menu.Item>
              {design && (
                <>
                  <Menu.Item className="menu-item" onSelect={() => zoomToSelection()}>Zoom to selection <span className="menu-hint">Shift+2</span></Menu.Item>
                  <Menu.Separator className="menu-sep" />
                  {DEVICE_BUTTONS.slice(1).map(({ id, label }) => (
                    <Menu.CheckboxItem
                      key={id}
                      className="menu-item"
                      checked={!hiddenFrames.includes(id)}
                      onCheckedChange={(on) => (on ? goToFrame(id) : void hideFrame(id))}
                    >
                      <span className="tick"><Menu.ItemIndicator><Check size={14} /></Menu.ItemIndicator></span> Show {label}
                    </Menu.CheckboxItem>
                  ))}
                </>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>

      <div className="topbar-group topbar-right">
        {previewing ? (
          <button className="btn primary" onClick={() => void showPreview(false)}><X size={16} /> Exit preview <span className="kbd">Esc</span></button>
        ) : (
          <>
            <Tip label="Undo" keys={`${modKey}+Z`}>
              <button className="icon-btn" disabled={!um.hasUndo()} onClick={() => { flushEdits(); um.undo(); }} aria-label="Undo"><Undo2 size={17} /></button>
            </Tip>
            <Tip label="Redo" keys={`${modKey}+Shift+Z`}>
              <button className="icon-btn" disabled={!um.hasRedo()} onClick={() => { flushEdits(); um.redo(); }} aria-label="Redo"><Redo2 size={17} /></button>
            </Tip>
            <span className="divider" />
            <Tip label="Preview without editing tools" keys={`${modKey}+P`}>
              <button className="btn ghost" onClick={() => void showPreview(true)}><Eye size={16} /> Preview</button>
            </Tip>
            <Tip label="Save pages as HTML files, to a folder or as a ZIP" keys={`${modKey}+E`}>
              <button className="btn primary" onClick={exportPage}><Download size={16} /> Export…</button>
            </Tip>
          </>
        )}
      </div>
    </header>
  );
}
