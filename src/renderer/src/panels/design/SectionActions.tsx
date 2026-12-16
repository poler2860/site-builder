// Actions for a whole section: use a header or footer on every page, keep a section for reuse.

import { useState } from 'react';
import { BookmarkPlus, Copy, Link2Off } from 'lucide-react';
import { finishTyping, flushEdits } from '../../editor/flush';
import { describe } from '../../editor/names';
import { canShare, isShared, shareOnAllPages, sharedRoot, sharingPages, stopSharing } from '../../editor/shared';
import { languageName, pageLang } from '../../project/languages';
import { saveSection } from '../../library/saved';
import { useApp } from '../../store/app';
import { useDesign } from './context';

const TAGS = new Set(['header', 'footer', 'section']);

export function SectionActions() {
  const { editor, comp } = useDesign();
  const [name, setName] = useState<string | null>(null);
  const tag = String(comp.get('tagName') || '').toLowerCase();
  const root = sharedRoot(editor, comp);
  const top = comp.parent()?.get('type') === 'wrapper';
  const toast = useApp.getState().showToast;
  if (!root && !top) return null;

  const kind = tag === 'footer' ? 'footer' : 'header';
  const here = editor.Pages.getSelected();
  // On a site in several languages a header is shared per language.
  const inLanguage = here && sharingPages(editor, here).length < editor.Pages.getAll().length ? ` in ${languageName(pageLang(here))}` : '';
  const save = async (text: string) => {
    if (!text.trim()) return;
    await finishTyping(editor);
    flushEdits();
    saveSection(editor, comp, text.trim());
    setName(null);
    useApp.getState().setLeftTab('insert');
    useApp.getState().setInsertTab('sections');
    toast('Saved. Find it under My sections in Insert.');
  };

  return (
    <div className="section-actions">
      {root && root !== comp && (
        <p className="panel-note tight">Part of the shared {String(root.get('tagName'))}. Changes show on every page that uses it.</p>
      )}
      {canShare(comp) && (isShared(editor, comp) ? (
        <>
          <p className="panel-note tight"><b>Shared {kind}.</b> Changes here show on every page that uses it. New pages get it too.</p>
          <button type="button" className="btn full" onClick={() => { stopSharing(editor, comp); toast(`The ${kind} on this page is now separate.`); }}>
            <Link2Off size={14} /> Make this one separate
          </button>
        </>
      ) : (
        <button type="button" className="btn full" title={`Puts this ${kind} on all pages${inLanguage}, in place of the one they have`}
          onClick={() => { shareOnAllPages(editor, comp); toast(`All pages${inLanguage} now use this ${kind}. Edit it on any page.`); }}>
          <Copy size={14} /> Use this {kind} on every page{inLanguage}
        </button>
      ))}
      {top && TAGS.has(tag) && (name === null ? (
        <button type="button" className="btn full" onClick={() => setName(describe(comp).name)}><BookmarkPlus size={14} /> Save to My sections</button>
      ) : (
        <form className="name-form" onSubmit={(e) => { e.preventDefault(); void save(name); }}>
          <input autoFocus aria-label="Section name" value={name} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setName(null)} />
          <button className="btn primary" disabled={!name.trim()}>Save</button>
        </form>
      ))}
    </div>
  );
}
