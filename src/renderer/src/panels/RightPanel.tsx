import { MousePointer2 } from 'lucide-react';
import { SiteStylesPanel } from './SiteStylesPanel';
import { useEditorEvents } from '../editor/hooks';
import { describe } from '../editor/names';
import { useApp, type RightTab } from '../store/app';

const TABS: { id: RightTab; label: string }[] = [
  { id: 'design', label: 'Design' },
  { id: 'site', label: 'Site styles' },
];

export function RightPanel() {
  const editor = useEditorEvents('component:toggled component:update:name');
  const tab = useApp((s) => s.rightTab);
  const setTab = useApp((s) => s.setRightTab);
  const sel = editor.getSelected();
  const info = sel ? describe(sel) : null;

  return (
    <aside className="right-panel">
      <div className="panel-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div className="panel-scroll">
        {tab === 'design' &&
          (sel && info ? (
            <>
              <div className="sel-card">
                <span className="tree-icon"><info.icon size={16} /></span>
                <div>
                  <div className="name">{info.name}</div>
                  <div className="kind">&lt;{String(sel.get('tagName') || 'div')}&gt;{sel.getClasses().length ? ` · ${sel.getClasses().join(' ')}` : ''}</div>
                </div>
              </div>
              <div className="coming">The friendly design controls (layout, size, spacing, text, colours) arrive in milestone 4.</div>
            </>
          ) : (
            <div className="prop-empty">
              <MousePointer2 size={28} style={{ color: 'var(--text-faint)', marginBottom: 8 }} />
              <div><b style={{ color: 'var(--text)' }}>Nothing selected</b></div>
              Click something on the page to change it.
            </div>
          ))}
        {tab === 'site' && <SiteStylesPanel />}
      </div>
    </aside>
  );
}
