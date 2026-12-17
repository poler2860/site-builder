import { useEffect } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import type { MenuCommand } from '@shared/ipc';
import { getEditor } from './editor/instance';
import { openExport } from './export/exportPage';
import { duplicate } from './canvas/arrange';
import { group, ungroup, wrapInStack } from './canvas/wrap';
import { flushEdits, isTyping as isTypingOnPage } from './editor/flush';
import { platform } from './platform';
import { useApp } from './store/app';
import { EditorScreen } from './ui/EditorScreen';
import { HelpDialog } from './ui/HelpDialog';
import { StartScreen } from './ui/StartScreen';
import { Toast } from './ui/Toast';
import { chooseDevice, showPreview, zoomStep, zoomToFit, zoomToSelection } from './ui/editorActions';
import { autosaveTick, leaveToStart, openProjectDialog, openProjectFile, saveProject, saveThenClose } from './project/actions';


function runCommand(command: MenuCommand) {
  const s = useApp.getState();
  const editor = getEditor();
  switch (command) {
    case 'new-site':
      void leaveToStart();
      return;
    case 'help':
      s.setHelpOpen(true);
      return;
    case 'open':
      void openProjectDialog();
      return;
  }
  if (s.screen !== 'editor' || !editor) return;
  switch (command) {
    case 'save': void saveProject(false); break;
    case 'save-as': void saveProject(true); break;
    case 'export': void openExport(); break;
    case 'undo': flushEdits(); editor.UndoManager.undo(); break;
    case 'redo': flushEdits(); editor.UndoManager.redo(); break;
    case 'duplicate': if (!s.previewing) duplicate(editor); break;
    case 'wrap-stack': if (!s.previewing) wrapInStack(editor); break;
    case 'group': if (!s.previewing) group(editor); break;
    case 'ungroup': if (!s.previewing) ungroup(editor); break;
    case 'zoom-in': zoomStep(1); break;
    case 'zoom-out': zoomStep(-1); break;
    case 'zoom-100': s.setZoom(100); break;
    case 'zoom-fit': zoomToFit(); break;
    case 'zoom-selection': zoomToSelection(); break;
    case 'preview': void showPreview(!s.previewing); break;
    case 'device-desktop': chooseDevice('desktop'); break;
    case 'device-tablet': chooseDevice('tablet'); break;
    case 'device-mobile': chooseDevice('mobile'); break;
  }
}

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

export default function App() {
  const screen = useApp((s) => s.screen);
  const sessionId = useApp((s) => s.session?.id);
  const projectName = useApp((s) => s.projectName);
  const dirty = useApp((s) => s.dirty);

  useEffect(() => platform.onMenuCommand(runCommand), []);

  // Files opened from outside: double-click, a second launch, File > Open Recent.
  useEffect(() => {
    const off = platform.onOpenFile((path) => void openProjectFile(path));
    platform.takeLaunchFile().then((path) => {
      if (path) void openProjectFile(path);
    });
    const offClose = platform.onSaveBeforeClose(() => void saveThenClose());
    return () => {
      off();
      offClose();
    };
  }, []);

  // Copy unsaved work to the recovery file every few seconds.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    platform.getAppInfo().then((info) => {
      useApp.getState().allowDesignMode(info.designMode);
      timer = setInterval(() => void autosaveTick(), info.autosaveSeconds * 1000);
    });
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    platform.setWindowTitle(screen === 'editor' ? projectName : 'Start', screen === 'editor' && dirty);
  }, [screen, projectName, dirty]);

  // Shortcuts the page handles itself (menus show them but do not grab the keys).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      if (e.key === 'Escape' && s.previewing) return s.setPreviewing(false);
      if (e.key === 'F1') return s.setHelpOpen(true);
      const mod = e.ctrlKey || e.metaKey;
      // Shift+1 also types "!", so only while nothing is being typed.
      const editor = getEditor();
      if (e.shiftKey && !mod && !e.altKey && editor && !isTyping(document.activeElement) && !isTypingOnPage(editor)) {
        if (e.code === 'Digit1') return runCommand('zoom-fit');
        if (e.code === 'Digit2') return runCommand('zoom-selection');
        if (e.code === 'KeyA' && s.mode === 'design') { e.preventDefault(); return runCommand('wrap-stack'); }
      }
      if (!mod || isTyping(document.activeElement)) return;
      if (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y') flushEdits(); // the editor's own undo key follows
      if (e.key === '=' || e.key === '+') { e.preventDefault(); runCommand('zoom-in'); }
      else if (e.key === '-') { e.preventDefault(); runCommand('zoom-out'); }
      else if (e.key.toLowerCase() === 'd' && !e.shiftKey && editor && !isTypingOnPage(editor)) { e.preventDefault(); runCommand('duplicate'); }
      else if (e.key === '0') { e.preventDefault(); runCommand('zoom-100'); }
      else if (e.code === 'KeyG' && !e.altKey && editor && !isTypingOnPage(editor)) { e.preventDefault(); runCommand(e.shiftKey ? 'ungroup' : 'group'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <Tooltip.Provider>
      {screen === 'editor' && sessionId ? <EditorScreen key={sessionId} /> : <StartScreen />}
      <HelpDialog />
      <Toast />
    </Tooltip.Provider>
  );
}
