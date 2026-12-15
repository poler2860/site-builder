import { useApp, type LeftTab } from '../store/app';
import { InsertPanel } from './InsertPanel';
import { LayersPanel } from './LayersPanel';
import { PagesPanel } from './PagesPanel';

const TABS: { id: LeftTab; label: string }[] = [
  { id: 'pages', label: 'Pages' },
  { id: 'layers', label: 'Layers' },
  { id: 'insert', label: 'Insert' },
];

export function LeftPanel() {
  const tab = useApp((s) => s.leftTab);
  const setTab = useApp((s) => s.setLeftTab);
  return (
    <aside className="left-panel">
      <div className="panel-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'pages' && <PagesPanel />}
      {tab === 'layers' && <LayersPanel />}
      {tab === 'insert' && <InsertPanel />}
    </aside>
  );
}
