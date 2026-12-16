// Runs the library's interactive parts (menus, tabs, slideshows…) on the canvas. While editing, clicks
// select things as usual; in Preview the parts work like in the exported page.

import type { Component, Editor } from 'grapesjs';
import { CANVAS_RUNTIME_JS } from '../library/runtime';
import { useApp } from '../store/app';

const docs = new Set<Document>();

export function attachCanvasRuntime(editor: Editor) {
  docs.clear();
  editor.on('canvas:frame:load:body', ({ window }: { window: Window }) => {
    const doc = window.document;
    docs.add(doc);
    doc.documentElement.classList.add('sb-live');
    doc.documentElement.classList.toggle('sb-editing', !useApp.getState().previewing);
    const script = doc.createElement('script');
    script.textContent = CANVAS_RUNTIME_JS;
    doc.head.append(script);
    // Links and forms must not leave the page being edited.
    doc.addEventListener('submit', (e) => e.preventDefault(), true);
    doc.addEventListener('click', (e) => {
      const editing = doc.documentElement.classList.contains('sb-editing');
      const el = e.target as Element;
      if (el.closest?.('a[href]') || (editing && el.closest?.('summary, label'))) e.preventDefault();
    });
  });
  editor.on('component:selected', (c: Component) => editor.Canvas.getFrames().forEach((f) => reveal(c.getEl(f))));
}

/** Switch all canvases between editing and Preview, and undo what was opened in Preview. */
export function setCanvasPreview(on: boolean) {
  for (const doc of docs) {
    if (!doc.defaultView) {
      docs.delete(doc);
      continue;
    }
    doc.documentElement.classList.toggle('sb-editing', !on);
    doc.querySelectorAll('dialog.sb-lightbox').forEach((d) => d.remove());
    doc.querySelectorAll('[data-sb-menu] [data-sb-open]').forEach((m) => m.removeAttribute('data-sb-open'));
    doc.querySelectorAll('.sb-menu-btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  }
}

/** Selecting something in a closed tab or another slide brings it into view; the buttons work too. */
function reveal(el: HTMLElement | undefined) {
  if (!el?.closest) return;
  const tabs = el.closest('[data-sb-tabs]');
  if (tabs) {
    const buttons = [...tabs.querySelectorAll('.sb-tab')];
    const panels = [...tabs.querySelectorAll('.sb-tab-panel')];
    const index = Math.max(buttons.findIndex((b) => b.contains(el)), panels.findIndex((p) => p.contains(el)));
    if (index >= 0) {
      panels.forEach((p, i) => p.toggleAttribute('data-sb-on', i === index));
      buttons.forEach((b, i) => b.setAttribute('aria-selected', String(i === index)));
    }
  }
  const track = el.closest('[data-sb-carousel]')?.querySelector<HTMLElement>('.sb-track');
  if (track) {
    const step = Number(el.closest('[data-sb-step]')?.getAttribute('data-sb-step') ?? 0);
    const count = track.children.length;
    const now = Math.round(track.scrollLeft / track.clientWidth);
    const slide = [...track.children].findIndex((s) => s.contains(el));
    const next = step ? (now + step + count) % count : slide;
    if (next >= 0) track.scrollLeft = next * track.clientWidth;
  }
}
