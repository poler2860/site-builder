// The small toolbar shown while typing in a text: bold, italic, underline, strike, link, style words.
// GrapesJS's own link button inserts an empty link without asking for an address, so we replace it.

import type { Editor } from 'grapesjs';
import { useApp } from '../store/app';
import { pageFileName } from '../export/fileNames';
import { isTyping } from './flush';
import { sectionsOf, shownHref, typedHref } from './pageLinks';

interface Rte {
  el: HTMLElement;
  doc: Document;
  selection(): Selection | null;
  insertHTML(html: string, opts?: { select?: boolean }): void;
  updateActiveActions(): void;
}

/** Double-click selects the word, like everywhere else; also used when a button needs words to act on. */
function selectWord(rte: Rte) {
  const sel = rte.doc.getSelection();
  if (!sel?.isCollapsed || !sel.anchorNode || !rte.el.contains(sel.anchorNode)) return;
  const { anchorNode: node, anchorOffset: at } = sel;
  if (node.nodeType !== Node.TEXT_NODE) return;
  const text = node.textContent ?? '';
  const start = at - (/[\p{L}\p{N}_'’-]*$/u.exec(text.slice(0, at))?.[0].length ?? 0);
  const end = at + (/^[\p{L}\p{N}_'’-]*/u.exec(text.slice(at))?.[0].length ?? 0);
  if (end > start) sel.setBaseAndExtent(node, start, node, end);
}

/** The link around the cursor, if any. */
function linkAt(rte: Rte): HTMLAnchorElement | null {
  const node = rte.doc.getSelection()?.anchorNode;
  const el = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement;
  const link = el?.closest('a') ?? null;
  return link && link !== rte.el && rte.el.contains(link) ? link : null;
}

let closeForm: (() => void) | null = null;

/** Address box under the toolbar. It lives inside the toolbar, so clicking in it does not end the editing. */
function openLinkForm(editor: Editor, rte: Rte) {
  if (closeForm) return closeForm();
  let link = linkAt(rte);
  if (!link) selectWord(rte);
  const sel = rte.doc.getSelection();
  if (!link && (!sel || sel.isCollapsed)) return useApp.getState().showToast('Select the words to turn into a link first.');
  const range = sel!.getRangeAt(0).cloneRange();

  const form = document.createElement('form');
  form.className = 'link-form';
  const input = document.createElement('input');
  input.placeholder = 'Web address, email or page';
  input.setAttribute('aria-label', 'Link address');
  input.setAttribute('list', 'sb-link-targets');
  const stored = link?.getAttribute('href') ?? '';
  const shown = shownHref(editor, stored);
  input.value = shown;
  const targets = document.createElement('datalist');
  targets.id = 'sb-link-targets';
  for (const page of editor.Pages.getAll()) targets.append(new Option(page.getName(), pageFileName(editor, page)));
  const here = editor.Pages.getSelected();
  for (const s of here ? sectionsOf(here) : []) if (s.id) targets.append(new Option(`On this page: ${s.label}`, `#${s.id}`));
  const button = (text: string, type: 'submit' | 'button') => Object.assign(document.createElement('button'), { textContent: text, type });
  const ok = button(link ? 'Update' : 'Add link', 'submit');
  form.append(input, targets, ok);

  const close = () => {
    form.remove();
    closeForm = null;
    editor.refresh();
  };
  const backToText = () => {
    close();
    rte.el.focus();
    const s = rte.doc.getSelection();
    s?.removeAllRanges();
    s?.addRange(range);
    rte.updateActiveActions();
  };
  if (link) {
    const remove = button('Remove', 'button');
    remove.onclick = () => {
      const a = link!;
      range.selectNodeContents(a);
      const first = a.firstChild;
      const last = a.lastChild;
      a.replaceWith(...a.childNodes);
      if (first && last) {
        range.setStartBefore(first);
        range.setEndAfter(last);
      }
      backToText();
    };
    form.append(remove);
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    // Not changed: keep what is stored, as "lang:el" shows as the file name it goes to from this page.
    if (link && stored && input.value === shown) return backToText();
    const href = typedHref(editor, input.value);
    if (!href) {
      input.setAttribute('aria-invalid', 'true');
      return useApp.getState().showToast('Type an address like example.com or name@example.com.');
    }
    if (link) link.setAttribute('href', href);
    else {
      rte.el.focus();
      const s = rte.doc.getSelection()!;
      s.removeAllRanges();
      s.addRange(range);
      rte.doc.execCommand('createLink', false, href);
      link = linkAt(rte);
      if (s.rangeCount) range.setStart(s.getRangeAt(0).startContainer, s.getRangeAt(0).startOffset);
      if (s.rangeCount) range.setEnd(s.getRangeAt(0).endContainer, s.getRangeAt(0).endOffset);
    }
    backToText();
  };
  form.onkeydown = (e) => {
    e.stopPropagation(); // Delete, Escape etc. are for the box, not for the page
    if (e.key === 'Escape') backToText();
  };
  input.oninput = () => input.removeAttribute('aria-invalid');
  editor.RichTextEditor.getToolbarEl().append(form);
  closeForm = close;
  editor.refresh(); // the toolbar is taller now: move it up, off the text
  input.focus();
  input.select();
}

/** Toolbar buttons, for the editor options. */
export const textToolbar = (getEditor: () => Editor | null) =>
  [
    'bold', 'italic', 'underline', 'strikethrough',
    {
      name: 'link',
      attributes: { title: 'Link', style: '' },
      result: (rte: unknown) => {
        const editor = getEditor();
        if (editor) openLinkForm(editor, rte as Rte);
      },
      state: (rte: unknown) => (linkAt(rte as Rte) ? 1 : 0),
    },
    {
      name: 'wrap',
      attributes: { title: 'Style these words' },
      // Puts the words in their own element and selects it, so the Design tab styles only them.
      result: (arg: unknown) => {
        const rte = arg as Rte;
        selectWord(rte);
        const sel = rte.doc.getSelection();
        if (!sel || sel.isCollapsed) return useApp.getState().showToast('Select the words to style first.');
        const holder = rte.doc.createElement('div');
        holder.append(sel.getRangeAt(0).cloneContents());
        useApp.getState().setRightTab('design');
        rte.insertHTML(`<span data-selectme>${holder.innerHTML}</span>`, { select: true });
      },
    },
  ] as unknown as string[]; // GrapesJS also accepts action objects; its types only list names

export function attachTextToolbar(editor: Editor) {
  // GrapesJS may render the text again when editing starts, which loses the cursor. So remember
  // where the double-click was and select the word there.
  let click: { x: number; y: number; time: number } | null = null;
  editor.on('canvas:frame:load:body', ({ window }: { window: Window }) => {
    window.document.addEventListener('dblclick', (e) => (click = { x: e.clientX, y: e.clientY, time: Date.now() }), true);
    // On a zoomed page GrapesJS uses the space bar to move the canvas, also while typing in a link or button.
    window.addEventListener('keypress', (e) => e.key === ' ' && isTyping(editor) && e.stopImmediatePropagation(), true);
  });
  editor.on('rte:enable', (_view: unknown, arg: unknown) => {
    const rte = arg as Rte;
    if (!click || Date.now() - click.time > 1000) return;
    const range = rte.doc.caretRangeFromPoint(click.x, click.y);
    click = null;
    if (!range || !rte.el.contains(range.startContainer)) return;
    rte.doc.getSelection()?.setPosition(range.startContainer, range.startOffset);
    selectWord(rte);
    rte.updateActiveActions();
  });
  editor.on('rte:disable', () => closeForm?.());
}
