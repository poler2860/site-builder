// A small live picture of a section in the site's own theme, for the Insert panel and start screen.

import { useEffect, useRef } from 'react';
import { themeCss, themeFontIds } from '../theme/css';
import { loadFontsInto } from '../theme/fonts';
import type { SiteTheme } from '../theme/model';
import { fillSpecial } from './components';
import { CANVAS_RUNTIME_CSS } from './runtime';

const WIDTH = 1200; // the sections are laid out this wide, then scaled down

/** Previews always show the desktop layout, whatever the size of the app window. */
const withoutMedia = (css: string) => css.replace(/@media[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');

const sheets = new Map<string, CSSStyleSheet>();
/** One style sheet per theme, shared by all previews on screen. */
function themeSheet(theme: SiteTheme) {
  const css = withoutMedia(themeCss(theme)).replace(/(^|\n):root\{/g, '$1:host{').replace(/(^|\n)body\{/g, '$1.page{');
  let sheet = sheets.get(css);
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css + withoutMedia(CANVAS_RUNTIME_CSS) + `.page{width:${WIDTH}px;transform-origin:0 0;}.sb-placeholder{display:grid;place-content:center;justify-items:center;height:100%;min-height:300px;background:rgba(127,127,140,.16);font-size:40px;}`);
    if (sheets.size > 4) sheets.delete(sheets.keys().next().value!);
    sheets.set(css, sheet);
  }
  return sheet;
}

export function LivePreview({ html, theme, maxHeight }: { html: string; theme: SiteTheme; /** Be as high as the section, up to this. Otherwise fill the box. */ maxHeight?: number }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    root.innerHTML = `<div class="page sb-live" inert>${withoutMedia(fillSpecial(html))}</div>`;
    const page = root.firstElementChild as HTMLElement;
    const fit = () => {
      const scale = el.clientWidth / WIDTH;
      if (maxHeight) el.style.height = `${Math.min(maxHeight, Math.ceil(page.offsetHeight * scale))}px`;
      const room = el.clientHeight - page.offsetHeight * scale;
      page.style.transform = `translateY(${Math.max(0, room / 2)}px) scale(${scale})`;
    };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    observer.observe(page);
    return () => observer.disconnect();
  }, [html, maxHeight]);

  useEffect(() => {
    host.current!.shadowRoot!.adoptedStyleSheets = [themeSheet(theme)];
    void loadFontsInto(document, themeFontIds(theme), (s) => s.name === 'latin');
  }, [theme]);

  return <div className="live-preview" ref={host} aria-hidden="true" />;
}
