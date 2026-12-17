import { useState } from 'react';
import { FileText, Home, Languages, Plus, Settings2, Trash2 } from 'lucide-react';
import { useEditorEvents } from '../editor/hooks';
import { linksTo } from '../editor/pageLinks';
import { pageFileName } from '../export/fileNames';
import { languageName, pageLang, translationsOf } from '../project/languages';
import { renamePage } from '../project/pageInfo';
import { useApp } from '../store/app';
import { addPage } from '../ui/editorActions';
import { Tip } from '../ui/Tip';

export function PagesPanel() {
  const editor = useEditorEvents('page');
  const pages = editor.Pages.getAll();
  const selected = editor.Pages.getSelected();
  const [editing, setEditing] = useState<string | null>(null);

  const rename = (id: string, name: string) => {
    const page = editor.Pages.get(id);
    setEditing(null);
    if (page) renamePage(editor, page, name);
  };

  const remove = (id: string) => {
    const page = editor.Pages.get(id);
    if (!page || pages.length <= 1) return;
    const links = linksTo(editor, page).filter((l) => l.from !== page).length;
    const warning = links ? `\n\n${links === 1 ? '1 link goes' : `${links} links go`} to this page and will stop working.` : '';
    if (!confirm(`Delete the page “${page.getName()}”?${warning}`)) return;
    if (page === selected) editor.Pages.select(pages.find((p) => p !== page)!);
    editor.Pages.remove(page);
  };

  return (
    <>
      <div className="panel-section" style={{ paddingBottom: 8 }}>
        <div className="panel-heading" style={{ margin: 0 }}>
          Pages
          <Tip label="Add page">
            <button className="icon-btn" onClick={() => addPage(editor)} aria-label="Add page"><Plus size={16} /></button>
          </Tip>
        </div>
      </div>
      <div className="panel-scroll tree">
        {pages.map((p, i) => {
          const id = p.getId();
          const isSel = p === selected;
          return (
            <div key={id} className={'tree-row page-row' + (isSel ? ' selected' : '')} onClick={() => editor.Pages.select(p)} onDoubleClick={() => setEditing(id)}>
              <span className="tree-icon">{i === 0 ? <Home size={15} /> : <FileText size={15} />}</span>
              {editing === id ? (
                <input
                  autoFocus
                  defaultValue={p.getName()}
                  className="tree-name"
                  style={{ border: '1px solid var(--accent)', borderRadius: 4, padding: '2px 4px', background: 'var(--bg-panel)', userSelect: 'text' }}
                  onBlur={(e) => rename(id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') rename(id, (e.target as HTMLInputElement).value);
                    if (e.key === 'Escape') setEditing(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span className="tree-name">{p.getName()}</span>
              )}
              {translationsOf(editor, p).length > 0 && (
                <span className="badge page-lang" title={`${languageName(pageLang(p))}. Also: ${translationsOf(editor, p).map((t) => `${t.getName()} (${languageName(pageLang(t))})`).join(', ')}`}>{pageLang(p)}</span>
              )}
              {i === 0 ? <span className="badge">Home</span> : <span className="page-file">{pageFileName(editor, p)}</span>}
              <button className="icon-btn tree-action" aria-label={`Settings of ${p.getName()}`} title="Page settings"
                onClick={(e) => { e.stopPropagation(); useApp.getState().openPageSettings(id); }} onDoubleClick={(e) => e.stopPropagation()}>
                <Settings2 size={14} />
              </button>
              <button className="icon-btn tree-action" aria-label={`Translate ${p.getName()}`} title="Create a translation"
                onClick={(e) => { e.stopPropagation(); useApp.getState().openTranslate(id); }} onDoubleClick={(e) => e.stopPropagation()}>
                <Languages size={14} />
              </button>
              {pages.length > 1 && i > 0 && (
                <button className="icon-btn tree-action" aria-label="Delete page" onClick={(e) => { e.stopPropagation(); remove(id); }}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          );
        })}
        <p className="empty" style={{ padding: '14px 12px', textAlign: 'left', fontSize: 12 }}>Double-click a page to rename it. Its settings hold the title, description, language and file name.</p>
      </div>
    </>
  );
}
