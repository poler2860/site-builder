import { Component as ComponentIcon, MousePointer2 } from 'lucide-react';
import { copiesOf, isComponent, mainOf } from '../editor/components';
import { DesignPanel } from './design/DesignPanel';
import { SiteStylesPanel } from './SiteStylesPanel';
import { useEditorEvents } from '../editor/hooks';
import { describe } from '../editor/names';
import { useApp, type RightTab } from '../store/app';

const TABS: { id: RightTab; label: string }[] = [
  { id: 'design', label: 'Design' },
  { id: 'site', label: 'Site styles' },
];

export function RightPanel() {
  const editor = useEditorEvents('component:toggled component:update:name component:add component:remove');
  const tab = useApp((s) => s.rightTab);
  const setTab = useApp((s) => s.setRightTab);
  const sel = editor.getSelected();
  const info = sel ? describe(sel) : null;
  // A copy of a component says so, with how many copies there are.
  const main = sel && isComponent(editor, sel) ? mainOf(editor, sel) : undefined;
  if (info && main) {
    const n = copiesOf(editor, main);
    Object.assign(info, { icon: ComponentIcon, hint: `Component, ${n === 1 ? '1 copy' : `${n} copies`}` });
  }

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
                  <div className="kind">{info.hint}</div>
                </div>
              </div>
              <DesignPanel comp={sel} />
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
