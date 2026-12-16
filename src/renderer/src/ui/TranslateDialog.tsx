import { useId, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { Page } from 'grapesjs';
import { finishTyping } from '../editor/flush';
import { useEditorEvents } from '../editor/hooks';
import { LANGUAGES, languageName, pageLang, translationsOf } from '../project/languages';
import { createTranslation, translationName } from '../project/translate';
import { useApp } from '../store/app';

export function TranslateDialog() {
  const editor = useEditorEvents('page');
  const id = useApp((s) => s.translatePage);
  const page = id ? editor.Pages.get(id) : undefined;
  return (
    <Dialog.Root open={!!page} onOpenChange={(open) => !open && useApp.getState().openTranslate(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        {/* Keys stay here: Delete on a button must not delete what is selected on the page. */}
        <Dialog.Content className="dialog narrow" onKeyDown={(e) => e.stopPropagation()}>
          {page && <Form key={id} page={page} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Form({ page }: { page: Page }) {
  const editor = useEditorEvents('page');
  const langId = useId();
  const nameId = useId();
  const taken = [page, ...translationsOf(editor, page)].map(pageLang);
  // The languages of this site first.
  const free = [...new Set([...editor.Pages.getAll().map(pageLang), 'el', 'en', ...LANGUAGES])].filter((l) => !taken.includes(l));
  const [lang, setLang] = useState(free[0]);
  const [name, setName] = useState('');
  const create = async () => {
    await finishTyping(editor);
    const made = createTranslation(editor, page, lang, name);
    const app = useApp.getState();
    app.openTranslate(null);
    if (made) app.showToast(`Created “${made.getName()}”. Now replace its words.`);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void create(); }}>
      <Dialog.Title asChild><h2>Create a translation</h2></Dialog.Title>
      <Dialog.Description className="sub">Copies “{page.getName()}” with its design and pairs the two pages. Then replace the words in the copy.</Dialog.Description>
      <div className="field">
        <label htmlFor={langId}>Language</label>
        <select id={langId} className="select" value={lang} onChange={(e) => setLang(e.target.value)}>
          {free.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor={nameId}>Name of the new page</label>
        <input id={nameId} value={name} placeholder={translationName(page, lang)} onChange={(e) => setName(e.target.value)} autoFocus />
        <p className="field-hint">Its title and description are in its page settings.</p>
      </div>
      <div className="dialog-actions">
        <Dialog.Close asChild><button type="button" className="btn">Cancel</button></Dialog.Close>
        <button type="submit" className="btn primary">Create</button>
      </div>
    </form>
  );
}
