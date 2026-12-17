import * as Dialog from '@radix-ui/react-dialog';
import { Copy, Hand, MousePointerClick, MonitorSmartphone, Download, Layers3, Undo2 } from 'lucide-react';
import { useApp } from '../store/app';
import { modKey } from '../platform';

export function HelpDialog() {
  const open = useApp((s) => s.helpOpen);
  const setOpen = useApp((s) => s.setHelpOpen);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="dialog">
          <Dialog.Title asChild><h2>How to use Site Builder</h2></Dialog.Title>
          <Dialog.Description className="sub">The basics in one minute.</Dialog.Description>
          <ul className="help-list">
            <li><Hand size={18} /><span><b>Add content:</b> open <b>Insert</b> on the left. Drag a section onto the page, or click it to add it below the selected section.</span></li>
            <li><MousePointerClick size={18} /><span><b>Edit:</b> double-click text to type. Click anything to select it; the right panel shows its settings.</span></li>
            <li><Layers3 size={18} /><span><b>Layers</b> shows the page structure. Use it to pick items that are hard to click, or hide them.</span></li>
            <li><MonitorSmartphone size={18} /><span><b>Screen sizes:</b> switch between Desktop, Tablet and Mobile at the top. Changes made on Tablet or Mobile stay on that size and below; a dot marks them, and clicking it resets them.</span></li>
            <li><Copy size={18} /><span><b>Same header everywhere:</b> select a header or footer and choose <b>Use this header on every page</b>. <b>Save to My sections</b> keeps any section for reuse.</span></li>
            <li><Undo2 size={18} /><span><b>Undo:</b> <span className="kbd">{modKey}+Z</span>, redo: <span className="kbd">{modKey}+Shift+Z</span>.</span></li>
            <li><Download size={18} /><span><b>Export</b> (top right) saves this page or all pages to a folder, one HTML file each, or into one ZIP file, ready to upload.</span></li>
          </ul>
          <div className="dialog-actions">
            <Dialog.Close asChild><button className="btn primary">Got it</button></Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
