// Elements that are more than plain HTML: icon, video, map, embed code and form fields.
// The page stores only the choice (an icon name, an address); the real content is made on export.
// On the canvas a video, map or embed is a placeholder, so nothing from the internet runs while editing.
// Preview loads the real map. Videos (YouTube refuses to play inside an app) and embed code need the exported page.

import type { Component, Editor } from 'grapesjs';
import { useApp } from '../store/app';
import { ICON_ATTR, iconSvg } from './icons';

/** Preview was opened or closed. */
export const PREVIEW_EVENT = 'sb:preview';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const VIDEO_ATTR = 'data-sb-video';
export const MAP_ATTR = 'data-sb-map';

/** Player address for a YouTube or Vimeo page, or the file itself. Null when it is not a video address. */
export function parseVideo(input: string): { kind: 'player' | 'file'; src: string } | null {
  const v = input.trim();
  const yt = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/i.exec(v);
  if (yt) return { kind: 'player', src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  const vimeo = /^(?:https?:\/\/)?(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)/i.exec(v);
  if (vimeo) return { kind: 'player', src: `https://player.vimeo.com/video/${vimeo[1]}` };
  if (/^https:\/\/[^\s"<>]+\.(mp4|webm)(\?[^\s"<>]*)?$/i.test(v)) return { kind: 'file', src: v };
  return null;
}

const videoHtml = (address: string) => {
  const v = parseVideo(address);
  if (!v) return '';
  return v.kind === 'file'
    ? `<video src="${esc(v.src)}" controls preload="metadata"></video>`
    : `<iframe src="${esc(v.src)}" title="Video" loading="lazy" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>`;
};

const mapHtml = (address: string) =>
  address.trim() &&
  `<iframe src="https://www.google.com/maps?q=${encodeURIComponent(address.trim())}&amp;output=embed" title="Map" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;

const card = (iconName: string, title: string, detail: string) =>
  `<span class="sb-placeholder"><span class="sb-icon">${iconSvg(iconName)}</span><b>${esc(title)}</b><small>${esc(detail)}</small></span>`;

const attr = (c: Component, name: string) => String((c.get('attributes') ?? {})[name] ?? '');

interface Special {
  type: string;
  match(el: HTMLElement): boolean;
  /** Inside of the element in the exported page. */
  output(c: Component): string;
  /** Inside of the element on the canvas. */
  canvas(c: Component): string;
  /** Preview shows the exported content, from the internet. */
  online?: boolean;
}

const SPECIAL: Special[] = [
  {
    type: 'sb-icon',
    match: (el) => el.hasAttribute(ICON_ATTR),
    output: (c) => iconSvg(attr(c, ICON_ATTR)),
    canvas: (c) => iconSvg(attr(c, ICON_ATTR)),
  },
  {
    type: 'sb-video',
    match: (el) => el.hasAttribute(VIDEO_ATTR),
    output: (c) => videoHtml(attr(c, VIDEO_ATTR)),
    canvas: (c) => card('circle-play', 'Video', attr(c, VIDEO_ATTR) || 'Add its address in the Design tab'),
  },
  {
    type: 'sb-map',
    online: true,
    match: (el) => el.hasAttribute(MAP_ATTR),
    output: (c) => mapHtml(attr(c, MAP_ATTR)),
    canvas: (c) => card('map-pin', 'Map', attr(c, MAP_ATTR) || 'Add an address in the Design tab'),
  },
  {
    type: 'sb-code',
    match: (el) => el.hasAttribute('data-sb-code'),
    output: (c) => String(c.get('code') ?? ''),
    canvas: (c) => card('code', 'Embed code', c.get('code') ? 'Runs in the exported page' : 'Paste the code in the Design tab'),
  },
];

export const isSpecial = (c: Component) => SPECIAL.some((s) => s.type === c.get('type'));

/** Library content as it looks on the canvas, for previews outside the editor. */
export function fillSpecial(html: string) {
  const box = document.createElement('template');
  box.innerHTML = html;
  box.content.querySelectorAll<HTMLElement>(`[${ICON_ATTR}]`).forEach((el) => (el.innerHTML = iconSvg(el.getAttribute(ICON_ATTR)!)));
  box.content.querySelectorAll<HTMLElement>(`[${VIDEO_ATTR}]`).forEach((el) => (el.innerHTML = card('circle-play', 'Video', '')));
  box.content.querySelectorAll<HTMLElement>(`[${MAP_ATTR}]`).forEach((el) => (el.innerHTML = card('map-pin', 'Map', '')));
  return box.innerHTML;
}

const CONTROL_TAGS = ['input', 'textarea', 'select'];

/** GrapesJS plugin: registers the element types. */
export function libraryComponents(editor: Editor) {
  for (const { type, match, output, canvas, online } of SPECIAL) {
    editor.Components.addType(type, {
      isComponent: (el) => !!el.hasAttribute && match(el),
      model: {
        defaults: { droppable: false, editable: false, code: '' },
        init(this: Component) {
          if (this.components().length) this.components('');
        },
        getInnerHTML(this: Component, opts?: { withProps?: boolean }) {
          return opts?.withProps ? '' : output(this);
        },
      },
      view: {
        init({ model }: { model: Component }) {
          this.listenTo(model, 'change:attributes change:code', () => (this as unknown as { onRender(): void }).onRender());
          if (online) this.listenTo(editor.getModel(), PREVIEW_EVENT, () => (this as unknown as { onRender(): void }).onRender());
        },
        onRender(this: { el: HTMLElement; model: Component }) {
          const live = online && useApp.getState().previewing && navigator.onLine;
          this.el.innerHTML = (live && output(this.model)) || canvas(this.model);
        },
      },
    });
  }
  // Form fields: the answer is sent under the label's words, unless a name was set by hand.
  editor.Components.addType('sb-control', {
    isComponent: (el) => CONTROL_TAGS.includes(el.tagName?.toLowerCase()),
    model: {
      defaults: { droppable: false, editable: false, selectable: false, hoverable: false, layerable: false, draggable: false, highlightable: false },
      getAttrToHTML(this: Component, opts?: unknown) {
        const attrs = { ...(this.constructor as unknown as { __super__: { getAttrToHTML(o?: unknown): Record<string, unknown> } }).__super__.getAttrToHTML.call(this, opts) };
        attrs.name ||= fieldLabel(this) || 'Answer';
        return attrs;
      },
    },
  });
}

/** Words of the label a form control belongs to. */
export function fieldLabel(control: Component) {
  const label = control.parent()?.components().models.find((c) => c.getClasses().includes('sb-field-label'));
  const box = document.createElement('div');
  box.innerHTML = label?.toHTML() ?? '';
  return (box.textContent ?? '').replace(/[*:\s]+$/, '').trim();
}

/** Canvas-only CSS for library parts while editing. */
export const EDITING_CSS = `
.sb-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;height:100%;min-height:110px;padding:16px;background:rgba(127,127,140,.16);font:14px/1.4 system-ui,sans-serif;text-align:center;color:inherit;}
.sb-placeholder small{opacity:.7;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:12px;}
.sb-editing .sb-field :is(input,textarea,select){pointer-events:none;}
.sb-editing details::details-content{content-visibility:visible!important;block-size:auto!important;opacity:1!important;}
.sb-editing [data-sb-lightbox] img{cursor:default!important;}
@media (max-width:992px){.sb-editing [data-sb-menu]:is(.gjs-selected,:has(.gjs-selected)) .sb-menu:not([data-sb-open]){display:flex!important;}}
`;
