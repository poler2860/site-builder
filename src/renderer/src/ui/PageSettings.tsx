import { useId, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Globe, ImagePlus } from 'lucide-react';
import type { Page } from 'grapesjs';
import { useEditorEvents } from '../editor/hooks';
import { flushEdits } from '../editor/flush';
import { cleanFileName } from '../export/fileNames';
import { LANGUAGES, languageName, pageLang } from '../project/languages';
import { checkPageInfo, cleanAddress, isHomePage, pageInfo, savePageInfo, type PageErrors, type PageInfo } from '../project/pageInfo';
import { getSiteInfo, iconFromFile, setSiteIcon } from '../project/siteInfo';
import { useApp } from '../store/app';

/** Search engines show about this much of a description. */
const DESCRIPTION_LENGTH = 160;

export function PageSettings() {
  const editor = useEditorEvents('page');
  const id = useApp((s) => s.pageSettings);
  const close = () => useApp.getState().openPageSettings(null);
  const page = id ? editor.Pages.get(id) : undefined;
  return (
    <Dialog.Root open={!!page} onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        {/* Keys stay here: Delete on a button must not delete what is selected on the page. */}
        <Dialog.Content className="dialog page-settings" aria-describedby={undefined} onKeyDown={(e) => e.stopPropagation()}>
          {page && <Form key={id} page={page} close={close} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children(props: { id: string; 'aria-describedby': string; 'aria-invalid': boolean }): ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': `${id}-hint`, 'aria-invalid': !!error })}
      <p id={`${id}-hint`} className={error ? 'field-error' : 'field-hint'} role={error ? 'alert' : undefined}>{error ?? hint}</p>
    </div>
  );
}

function Form({ page, close }: { page: Page; close(): void }) {
  const editor = useEditorEvents('page');
  const home = isHomePage(editor, page);
  const [info, setInfo] = useState<PageInfo>(() => pageInfo(editor, page));
  const [icon, setIcon] = useState(() => getSiteInfo().icon);
  const [iconError, setIconError] = useState('');
  const [errors, setErrors] = useState<PageErrors>({});
  const file = useRef<HTMLInputElement>(null);

  const set = (key: keyof PageInfo) => (e: { target: { value: string } }) => {
    setInfo({ ...info, [key]: e.target.value });
    // A language problem shows at the translation, and either of the two can solve it.
    setErrors({ ...errors, [key]: undefined, ...(key === 'lang' ? { translationOf: undefined } : {}) });
  };
  const save = () => {
    const found = checkPageInfo(editor, page, info);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    flushEdits();
    savePageInfo(editor, page, info);
    if (icon !== getSiteInfo().icon) setSiteIcon(icon);
    close();
  };
  const pickIcon = async (f: File | undefined) => {
    if (!f) return;
    setIconError('');
    try {
      setIcon(await iconFromFile(f));
    } catch {
      setIconError('This picture could not be read. Try a PNG, JPG or SVG file.');
    }
  };

  const title = info.title.trim() || info.name.trim() || 'Page';
  const fileName = home ? 'index.html' : cleanFileName(info.fileName);
  const description = info.description.trim();
  const others = editor.Pages.getAll().filter((p) => p !== page);
  const languages = LANGUAGES.includes(info.lang) ? LANGUAGES : [info.lang, ...LANGUAGES];

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
      <Dialog.Title asChild><h2>Page settings</h2></Dialog.Title>
      <div className="page-settings-body">
        <div className="search-preview" role="group" aria-label="In search results">
          <span className="search-site">{icon ? <img src={icon} alt="" /> : <Globe size={16} />}<span>{cleanAddress(info.address) || fileName}</span></span>
          <b>{title}</b>
          <span className={description ? '' : 'none'}>{description ? (description.length > DESCRIPTION_LENGTH ? `${description.slice(0, DESCRIPTION_LENGTH)}…` : description) : 'Add a description to choose what is shown here.'}</span>
        </div>

        <Field label="Page name" hint="For you: shown in the Pages list." error={errors.name}>
          {(p) => <input {...p} value={info.name} onChange={set('name')} autoFocus />}
        </Field>
        <Field label="Title" hint="Shown in the browser tab and in search results.">
          {(p) => <input {...p} value={info.title} placeholder={info.name} onChange={set('title')} />}
        </Field>
        <Field label="Description" hint={`One or two sentences for search results. ${description.length} of about ${DESCRIPTION_LENGTH} letters.`}>
          {(p) => <textarea {...p} rows={3} value={info.description} onChange={set('description')} />}
        </Field>
        <div className="field-pair">
          <Field label="Language" hint="Helps screen readers and translation.">
            {(p) => (
              <select {...p} className="select" value={info.lang} onChange={set('lang')}>
                {languages.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}
              </select>
            )}
          </Field>
          <Field label="File name" error={errors.fileName} hint={home ? 'The home page is always index.html.' : `Exported as ${fileName}`}>
            {(p) => <input {...p} value={info.fileName} onChange={set('fileName')} disabled={home} spellCheck={false} />}
          </Field>
        </div>
        {others.length > 0 && (
          <Field label="Translation of" hint="The same page in another language, if there is one." error={errors.translationOf}>
            {(p) => (
              <select {...p} className="select" value={info.translationOf} onChange={set('translationOf')}>
                <option value="">No other page</option>
                {others.map((o) => <option key={o.getId()} value={o.getId()}>{`${o.getName()} (${languageName(pageLang(o))})`}</option>)}
              </select>
            )}
          </Field>
        )}
        <Field label="Published address (optional)" error={errors.address} hint="Only if your host gives the page another address. Links to this page then use it instead of the file name.">
          {(p) => <input {...p} value={info.address} placeholder="https://…" onChange={set('address')} spellCheck={false} />}
        </Field>

        <div className="field site-icon" role="group" aria-label="Site icon">
          <label>Site icon</label>
          <div className="site-icon-row">
            <span className="site-icon-box">{icon ? <img src={icon} alt="Site icon" /> : <Globe size={20} />}</span>
            <button type="button" className="btn" onClick={() => file.current?.click()}><ImagePlus size={15} /> {icon ? 'Replace' : 'Choose picture'}</button>
            {icon && <button type="button" className="btn ghost" onClick={() => setIcon('')}>Remove</button>}
            <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/svg+xml,image/webp" aria-label="Site icon file"
              onChange={(e) => { void pickIcon(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <p className={iconError ? 'field-error' : 'field-hint'}>{iconError || 'The small picture in the browser tab, on every page of the site. A square picture works best.'}</p>
        </div>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button type="submit" className="btn primary">Save</button>
      </div>
    </form>
  );
}
