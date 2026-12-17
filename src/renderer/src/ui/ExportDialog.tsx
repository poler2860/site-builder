import { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { Editor, Page } from 'grapesjs';
import { CheckCircle2, FileArchive, FileText, Image, Link2 } from 'lucide-react';
import type { ExportFile } from '@shared/ipc';
import { useEditorEvents } from '../editor/hooks';
import { checkPages, fixFor, groupProblems, showPlace, type CheckKind, type ProblemGroup } from '../export/checks';
import { buildExportFile, fileBytes, formatSize, writeExport } from '../export/exportPage';
import { useApp } from '../store/app';
import { Tip } from './Tip';

export function ExportDialog() {
  const open = useApp((s) => s.exportOpen);
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && useApp.getState().setExportOpen(false)}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        {/* Keys stay here: Delete on a button must not delete what is selected on the page. */}
        <Dialog.Content className="dialog export-dialog" onKeyDown={(e) => e.stopPropagation()}>
          {open && <Form />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type Choice = 'this' | 'all' | 'some';

/** Build the pages' files one after another, so sizes appear as they are ready. */
function useBuiltFiles(editor: Editor, pages: Page[]) {
  const [files, setFiles] = useState<Record<string, ExportFile>>({});
  useEffect(() => {
    let stop = false;
    void (async () => {
      for (const p of pages) {
        const file = await buildExportFile(editor, p);
        if (stop) return;
        setFiles((f) => ({ ...f, [p.getId()]: file }));
      }
    })();
    return () => {
      stop = true;
    };
  }, [editor, pages]);
  return files;
}

function Form() {
  const editor = useEditorEvents('page');
  // The pages as they were when the dialog opened (nothing changes them while it is open).
  const pages = useMemo(() => editor.Pages.getAll().slice(), [editor]);
  const current = editor.Pages.getSelected() ?? pages[0];
  const files = useBuiltFiles(editor, pages);
  const [choice, setChoice] = useState<Choice>(pages.length > 1 ? 'all' : 'this');
  const [some, setSome] = useState<Set<string>>(() => new Set([current.getId()]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const chosen = pages.filter((p) =>
    choice === 'all' ? true : choice === 'this' ? p === current : some.has(p.getId())
  );
  const ready = chosen.every((p) => files[p.getId()]);
  const total = chosen.reduce((n, p) => n + (files[p.getId()] ? fileBytes(files[p.getId()].content) : 0), 0);

  const chosenKey = chosen.map((p) => p.getId()).join(' ');
  const problems = useMemo(() => groupProblems(checkPages(editor, chosen)), [editor, chosenKey]);

  const toggle = (p: Page, on: boolean) => {
    const next = new Set(choice === 'some' ? some : chosen.map((c) => c.getId()));
    if (on) next.add(p.getId());
    else next.delete(p.getId());
    setSome(next);
    setChoice('some');
  };

  const run = async (as: 'folder' | 'zip') => {
    if (!chosen.length || !ready || busy) return;
    setBusy(true);
    setError('');
    const res = await writeExport(chosen.map((p) => files[p.getId()]), as);
    setBusy(false);
    if (res === 'done') useApp.getState().setExportOpen(false);
    else if (res !== 'cancelled') setError(res.error);
  };

  const options: [Choice, string][] = [
    ['this', `This page (${current.getName() || 'Page'})`],
    ['all', `All pages (${pages.length})`],
    ['some', 'Choose pages'],
  ];

  return (
    <form onSubmit={(e) => { e.preventDefault(); void run('folder'); }}>
      <Dialog.Title asChild><h2>Export</h2></Dialog.Title>
      <Dialog.Description className="sub">Each page becomes one HTML file with its pictures, fonts and effects inside, ready to upload.</Dialog.Description>
      {pages.length > 1 && (
        <div className="export-choice" role="radiogroup" aria-label="Pages to export">
          {options.map(([value, label]) => (
            <label key={value} className="radio">
              <input type="radio" name="export-choice" value={value} checked={choice === value} onChange={() => setChoice(value)} />
              {label}
            </label>
          ))}
        </div>
      )}
      <ul className="export-list" aria-label="Files">
        {pages.map((p) => {
          const file = files[p.getId()];
          const on = chosen.includes(p);
          return (
            <li key={p.getId()} className={on ? '' : 'off'}>
              <label className="check">
                {pages.length > 1 && <input type="checkbox" checked={on} onChange={(e) => toggle(p, e.target.checked)} />}
                <span className="export-name">{p.getName() || 'Page'}</span>
              </label>
              <span className="export-file">{file?.name ?? '…'}</span>
              <span className="export-size">{file ? formatSize(fileBytes(file.content)) : 'Measuring…'}</span>
            </li>
          );
        })}
      </ul>
      <p className="export-total" aria-live="polite">
        {!chosen.length
          ? 'Choose at least one page.'
          : `${chosen.length} ${chosen.length === 1 ? 'file' : 'files'}${ready ? `, ${formatSize(total)} in all` : ''}`}
      </p>
      {chosen.length > 0 && chosen.length < pages.length && (
        <p className="field-hint export-left-out">Links to pages you leave out only work if those pages are already in the folder.</p>
      )}
      {chosen.length > 0 && <Checks groups={problems} pages={pages.length} />}
      {error && <p className="export-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <Dialog.Close asChild><button type="button" className="btn">Cancel</button></Dialog.Close>
        <Tip label="One file to upload or send. Unpack it to get the pages.">
          <button type="button" className="btn" disabled={!chosen.length || !ready || busy} onClick={() => void run('zip')}>
            <FileArchive size={15} /> Save as ZIP…
          </button>
        </Tip>
        <button type="submit" className="btn primary" disabled={!chosen.length || !ready || busy}>
          {busy ? 'Exporting…' : 'Choose folder and export'}
        </button>
      </div>
    </form>
  );
}

const KIND_ICON: Record<CheckKind, typeof Link2> = { link: Link2, form: FileText, picture: Image };

const list = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** Where a problem is: "On Home and About us · 4 times". */
function where(g: ProblemGroup, pageCount: number) {
  const pages = [...new Set(g.places.map((p) => p.page))];
  const names = pages.length > 1 && pages.length === pageCount ? 'every page' : list(pages.map((p) => `“${p.getName() || 'Page'}”`));
  return `On ${names}${g.places.length > pages.length ? ` · ${g.places.length} times` : ''}`;
}

/** Things visitors would notice. Warnings only: exporting still works. */
function Checks({ groups, pages }: { groups: ProblemGroup[]; pages: number }) {
  const editor = useEditorEvents('page');
  if (!groups.length)
    return <p className="export-ok"><CheckCircle2 size={15} /> No problems found: links, forms and pictures are ready.</p>;
  const count = groups.reduce((n, g) => n + g.places.length, 0);
  const show = (g: ProblemGroup) => {
    const app = useApp.getState();
    app.setExportOpen(false);
    app.setRightTab('design'); // where it is fixed
    showPlace(editor, g.places[0].page, g.places[0].comp);
  };
  return (
    <section className="export-checks" aria-label="Things to check">
      <h3>{count === 1 ? '1 thing to check' : `${count} things to check`}</h3>
      <p className="field-hint">Visitors would notice these. You can still export.</p>
      <ul>
        {groups.map((g) => {
          const Icon = KIND_ICON[g.kind];
          return (
            <li key={`${g.kind} ${g.message}`}>
              <Icon size={15} aria-hidden />
              <div>
                <span className="export-problem">{g.message}</span>
                <span className="export-where">{where(g, pages)}. {fixFor(g.kind, g.message)}</span>
              </div>
              <button type="button" className="btn small" onClick={() => show(g)} aria-label={`Show: ${g.message}`}>Show</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
