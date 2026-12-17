// Settings of what is inside an element: which icon, which video, where a form goes…

import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import type { Component } from 'grapesjs';
import { cleanLink } from '../../editor/links';
import { boxLinkProblem, isBoxLink, toBox, toBoxLink } from '../../editor/linkLook';
import { asOneStep } from '../../editor/undoStep';
import { LANGUAGES, languageName, pageLang, translationsOf } from '../../project/languages';
import { anchorOf, languageHref, pageHref, readLink, sectionsOf, type Link } from '../../editor/pageLinks';
import { CONTROLS } from '../../library/blocks';
import { importImage } from '../../editor/images';
import { useApp } from '../../store/app';
import { isDecoration, pictureProblem } from '../../export/checks';
import { MAP_ATTR, VIDEO_ATTR, parseVideo } from '../../library/components';
import { ICONS, ICON_GROUPS } from '../../library/iconData';
import { ICON_ATTR, iconSvg } from '../../library/icons';
import { NumberInput, Row, Switch } from '../../ui/controls';
import { px } from '../../editor/cssValues';
import { ApplyField } from './Advanced';
import { Section, StyleRow, useDesign } from './context';
import { SmartColor } from './SmartColor';

const attrsOf = (c: Component) => (c.get('attributes') ?? {}) as Record<string, string | boolean>;
const text = (v: unknown) => (typeof v === 'string' ? v : '');

export function Content() {
  const { comp } = useDesign();
  // A button's icon, or words inside a link: the link's settings show for them too.
  let link: Component | undefined = comp;
  while (link && link.get('tagName') !== 'a') link = link.parent();
  // A box can be made into a link (a card, a logo with its name), unless it holds links or buttons.
  const box = !link && !boxLinkProblem(comp) ? comp : undefined;
  return <>{(link ?? box) && <LinkContent key={(link ?? box)!.cid} link={(link ?? box)!} />}<SpecialContent /></>;
}

// ---- Link --------------------------------------------------------------------------

const LINK_KINDS: Record<Link['kind'], string> = { none: 'Nothing', page: 'A page of this site', language: 'This page in a language', web: 'Another website', email: 'An email address', phone: 'A phone number' };
const TYPED = {
  web: { label: 'Web address', placeholder: 'example.com', error: 'Type an address like example.com.' },
  email: { label: 'Email address', placeholder: 'name@example.com', error: 'Type an address like name@example.com.' },
  phone: { label: 'Phone number', placeholder: '+30 210 000 0000', error: 'Type a number like +30 210 000 0000.' },
};
const SCHEME = { web: /^https?:/i, email: /^mailto:/i, phone: /^tel:/i };

function LinkContent({ link: comp }: { link: Component }) {
  const { editor } = useDesign();
  const attrs = attrsOf(comp);
  const href = text(attrs.href);
  const link = readLink(editor, href);
  // "Another website" was picked, but there is no address yet. Forgotten once the link changes.
  const [picked, setPicked] = useState<{ kind: Link['kind']; href: string } | null>(null);
  const kind = picked?.href === href ? picked.kind : link.kind;
  const pages = editor.Pages.getAll();
  const here = editor.Pages.getSelected() ?? undefined;
  const ownLang = here ? pageLang(here) : 'en';
  // The languages of this site first.
  const languages = [...new Set([...pages.map(pageLang), ...(link.kind === 'language' ? [link.lang] : []), 'el', 'en', ...LANGUAGES])];
  const isLink = comp.get('tagName') === 'a';
  const go = (to: string) => asOneStep(editor, () => {
    if (!isLink) toBoxLink(comp);
    const { target, rel, ...rest } = comp.getAttributes({ noClass: true, noStyle: true }) as Record<string, string>;
    // An email or phone link has no tab to open.
    comp.setAttributes({ ...rest, ...(/^(mailto|tel):/.test(to) ? {} : { ...(target && { target }), ...(rel && { rel }) }), href: to });
  });
  const choose = (next: Link['kind']) => {
    if (next === link.kind) return setPicked(null);
    if (next === 'none') return void asOneStep(editor, () => (isBoxLink(comp) ? toBox(comp) : comp.removeAttributes(['href', 'target', 'rel'])));
    if (next === 'page') return go(pageHref(pages[0]));
    if (next === 'language') return go(languageHref(languages.find((l) => l !== ownLang)!));
    setPicked({ kind: next, href: text(attrsOf(comp).href) }); // read now: the panel may be a moment behind
  };
  const page = link.kind === 'page' ? link.page : undefined;
  const sections = page && kind === 'page' ? sectionsOf(page) : [];
  const section = link.kind === 'page' ? link.section : '';
  const at = sections.findIndex((s) => s.id === section && !!section);
  return (
    <Section title="Link">
      <Row label="Goes to">
        <select className="select wide" aria-label="Link goes to" value={kind} onChange={(e) => choose(e.target.value as Link['kind'])}>
          {Object.entries(LINK_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </Row>
      {kind === 'page' && (
        <Row label="Page">
          <select className="select wide" aria-label="Linked page" value={page?.getId() ?? ''} onChange={(e) => go(pageHref(editor.Pages.get(e.target.value)!))}>
            {!page && <option value="" disabled>Choose a page</option>}
            {pages.map((p) => <option key={p.getId()} value={p.getId()}>{p.getName()}</option>)}
          </select>
        </Row>
      )}
      {kind === 'page' && page && (
        <Row label="Section">
          <select className="select wide" aria-label="Linked section" value={section && at < 0 ? 'missing' : String(at)}
            onChange={(e) => go(pageHref(page, Number(e.target.value) < 0 ? '' : anchorOf(editor, sections[Number(e.target.value)])))}>
            <option value="-1">Top of the page</option>
            {section && at < 0 && <option value="missing" disabled>Not on the page: {section}</option>}
            {sections.map((s, i) => <option key={i} value={i}>{s.label}</option>)}
          </select>
        </Row>
      )}
      {link.kind === 'language' && kind === 'language' && (
        <>
          <Row label="Language">
            <select className="select wide" aria-label="Linked language" value={link.lang} onChange={(e) => go(languageHref(e.target.value))}>
              {languages.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}
            </select>
          </Row>
          {!link.page ? <p className="field-error">No page is in {languageName(link.lang)} yet. A page’s language is in its page settings.</p>
            : <p className="panel-note tight">{link.page === here ? `This page is in ${languageName(link.lang)}.`
              : here && translationsOf(editor, here).includes(link.page) ? `From here it goes to “${link.page.getName()}”.`
              : `This page has no version in ${languageName(link.lang)}, so it goes to “${link.page.getName()}”.`}</p>}
        </>
      )}
      {kind === 'page' && !page && <p className="field-error">The page this link went to does not exist.</p>}
      {kind === 'page' && page && section && at < 0 && <p className="field-error">There is no section named “{section}” on this page.</p>}
      {(kind === 'web' || kind === 'email' || kind === 'phone') && (
        <ApplyField key={kind} label={TYPED[kind].label} value={link.kind === kind ? link.address : ''} placeholder={TYPED[kind].placeholder}
          apply={(v) => {
            const to = cleanLink(kind === 'phone' ? v.replace(/\s/g, '') : v);
            if (!to || !SCHEME[kind].test(to)) return TYPED[kind].error;
            go(to);
          }} />
      )}
      {(kind === 'web' || kind === 'page') && link.kind === kind && (
        <Row label="Open in a new tab">
          <Switch label="Open in a new tab" checked={attrs.target === '_blank'}
            onChange={(on) => (on ? comp.addAttributes({ target: '_blank', rel: 'noopener' }) : comp.removeAttributes(['target', 'rel']))} />
        </Row>
      )}
      {kind === 'none' && <p className="panel-note tight">{isLink ? 'Clicking it does nothing yet.' : 'Pick where it goes to make the whole box a link.'}</p>}
    </Section>
  );
}

function SpecialContent() {
  const { comp } = useDesign();
  const attrs = attrsOf(comp);
  switch (comp.get('type')) {
    case 'sb-icon': return <IconContent />;
    case 'sb-video':
      return (
        <Section title="Video">
          <ApplyField label="Video address" value={text(attrs[VIDEO_ATTR])} placeholder="https://www.youtube.com/watch?v=…" hint="From YouTube or Vimeo, or the address of an .mp4 file. It plays in the exported page."
            apply={(v) => {
              if (v.trim() && !parseVideo(v)) return 'Paste a YouTube or Vimeo address, or an https address that ends in .mp4.';
              comp.addAttributes({ [VIDEO_ATTR]: v.trim() });
            }} />
        </Section>
      );
    case 'sb-map':
      return (
        <Section title="Map">
          <ApplyField label="Place" value={text(attrs[MAP_ATTR])} placeholder="Street 1, City" hint="An address or the name of a place. Preview and the exported page show it on Google Maps."
            apply={(v) => void comp.addAttributes({ [MAP_ATTR]: v.trim() })} />
        </Section>
      );
    case 'sb-code':
      return (
        <Section title="Embed code">
          <ApplyField multiline label="Code" value={text(comp.get('code'))} placeholder="<iframe …></iframe>" hint="Paste code from another website, such as a booking form. Only use code you trust. It runs in the exported page, not here."
            apply={(v) => void comp.set('code', v.trim())} />
        </Section>
      );
  }
  if (comp.get('tagName') === 'form') return <FormContent />;
  if (comp.get('tagName') === 'img') return <PictureContent />;
  // The label's words belong to the field, so its settings show for them too.
  const field = [comp, comp.parent()].find((c) => c?.getClasses().includes('sb-field'));
  if (field) return <FieldContent field={field} />;
  if ('data-sb-lightbox' in attrs || comp.getClasses().includes('sb-gallery')) {
    const on = 'data-sb-lightbox' in attrs;
    return (
      <Section title="Gallery">
        <Row label="Open large on click">
          <Switch label="Open large on click" checked={on} onChange={(v) => (v ? comp.addAttributes({ 'data-sb-lightbox': '' }) : comp.removeAttributes('data-sb-lightbox'))} />
        </Row>
      </Section>
    );
  }
  return null;
}

// ---- Picture ---------------------------------------------------------------------------

function PictureContent() {
  const { comp } = useDesign();
  const file = useRef<HTMLInputElement>(null);
  const decoration = isDecoration(comp);
  const problem = pictureProblem(comp);
  const load = async (f: File | undefined) => {
    if (!f) return;
    try {
      const url = await importImage(f);
      comp.set('src', url);
      comp.addAttributes({ src: url });
    } catch {
      useApp.getState().showToast('This picture could not be opened. Try a JPG, PNG or WebP file.');
    }
  };
  return (
    <Section title="Picture">
      <input ref={file} key={comp.getId()} type="file" accept="image/*" hidden aria-label="Picture file"
        onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
      <button type="button" className="btn full" onClick={() => file.current?.click()}><ImagePlus size={15} /> Replace picture…</button>
      {!decoration && (
        <ApplyField label="Description" value={text(attrsOf(comp).alt)} placeholder="What the picture shows"
          hint="Read aloud to people who cannot see it, and shown if the picture does not load."
          apply={(v) => void comp.addAttributes({ alt: v.replace(/\s+/g, ' ').trim() })} />
      )}
      <Row label="Decoration only" hint="Screen readers skip it, so it needs no description">
        <Switch label="Decoration only" checked={decoration}
          onChange={(on) => (on ? comp.addAttributes({ role: 'presentation', alt: '' }) : comp.removeAttributes(['role', 'aria-hidden']))} />
      </Row>
      {problem && <p className="field-error">{problem}.</p>}
    </Section>
  );
}

// ---- Icon --------------------------------------------------------------------------

function IconContent() {
  const { comp, snap, set } = useDesign();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const name = text(attrsOf(comp)[ICON_ATTR]);
  const q = query.trim().toLowerCase();
  const groups = Object.entries(ICON_GROUPS)
    .map(([group, names]) => [group, q ? names.filter((n) => ICONS[n][0].includes(q) || group.toLowerCase().includes(q)) : names] as const)
    .filter(([, names]) => names.length);
  return (
    <Section title="Icon">
      <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); setQuery(''); }}>
        <Popover.Trigger asChild>
          <button type="button" className="btn full icon-choice"><span dangerouslySetInnerHTML={{ __html: iconSvg(name) }} /> Change icon</button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="popover icon-popover" side="left" align="start" sideOffset={10} collisionPadding={12}>
            <input className="icon-search" autoFocus aria-label="Search icons" placeholder="Search icons" value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="icon-scroll">
              {!groups.length && <p className="panel-note">No icon found for “{query}”.</p>}
              {groups.map(([group, names]) => (
                <div key={group}>
                  <div className="menu-label flush">{group}</div>
                  <div className="icon-grid">
                    {names.map((n) => (
                      <button key={n} type="button" title={ICONS[n][0]} aria-label={ICONS[n][0]} aria-pressed={n === name}
                        onClick={() => { comp.addAttributes({ [ICON_ATTR]: n }); setOpen(false); }} dangerouslySetInnerHTML={{ __html: iconSvg(n) }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <StyleRow label="Size" props={['font-size']}>
        <NumberInput label="Icon size" value={px(snap.computed?.fontSize) ?? 28} min={8} max={400} unit="px" onChange={(v) => set({ 'font-size': `${v}px` })} />
      </StyleRow>
      <StyleRow label="Colour" props={['color']}>
        <SmartColor label="Icon colour" value={snap.declared('color')} shown={snap.computed?.color} onChange={(v, now) => set({ color: v }, now)}
          onClear={snap.own.color ? () => set({ color: '' }, true) : undefined} />
      </StyleRow>
    </Section>
  );
}

// ---- Forms ------------------------------------------------------------------------------

function FormContent() {
  const { comp } = useDesign();
  const action = text(attrsOf(comp).action);
  return (
    <Section title="Form">
      <ApplyField label="Send to" value={action.replace(/^mailto:/, '')} placeholder="name@example.com"
        hint={action.startsWith('mailto:')
          ? 'Opens the visitor’s email app with the answers filled in. For sending without it, use the address of a form service.'
          : 'Your email address, or the address a form service gave you (for example Formspree).'}
        apply={(v) => {
          if (!v.trim()) return void comp.removeAttributes(['action', 'enctype']);
          const to = cleanLink(v);
          if (!to || !/^(mailto:|https:)/.test(to)) return 'Type an email address or an https address.';
          if (to.startsWith('mailto:')) comp.addAttributes({ action: to, method: 'post', enctype: 'text/plain' });
          else {
            comp.removeAttributes('enctype');
            comp.addAttributes({ action: to, method: 'post' });
          }
        }} />
      {!action && <p className="field-error">The form does not send anything yet.</p>}
    </Section>
  );
}

type FieldKind = keyof typeof CONTROLS;
const FIELD_KINDS: Record<FieldKind, string> = { text: 'Short text', long: 'Long text', email: 'Email', tel: 'Phone', choice: 'Choice from a list', tick: 'Tick box' };

function kindOfControl(c: Component): FieldKind {
  const tag = c.get('tagName');
  if (tag === 'textarea') return 'long';
  if (tag === 'select') return 'choice';
  const type = text(attrsOf(c).type);
  return type === 'checkbox' ? 'tick' : type === 'email' || type === 'tel' ? type : 'text';
}

function FieldContent({ field: comp }: { field: Component }) {
  const control = comp.components().models.find((c) => c.get('type') === 'sb-control');
  if (!control) return null;
  const kind = kindOfControl(control);
  const attrs = attrsOf(control);
  const isRequired = 'required' in attrs;
  const setRequired = (c: Component, on: boolean) => (on ? c.addAttributes({ required: true }) : c.removeAttributes('required'));
  const change = (next: FieldKind) => {
    const at = control.index();
    control.remove();
    const added = comp.components().add(CONTROLS[next], { at }) as unknown as Component | Component[];
    const fresh = Array.isArray(added) ? added[0] : added;
    if (isRequired) setRequired(fresh, true);
    if (attrs.placeholder && !['choice', 'tick'].includes(next)) fresh.addAttributes({ placeholder: attrs.placeholder });
    if (next === 'tick') comp.addClass('sb-field-check');
    else comp.removeClass('sb-field-check');
  };
  const options = control.components().models.map((o) => {
    const box = document.createElement('div');
    box.innerHTML = o.getInnerHTML();
    return box.textContent ?? '';
  });
  return (
    <Section title="Field">
      <Row label="Answer">
        <select className="select wide" aria-label="Kind of answer" value={kind} onChange={(e) => change(e.target.value as FieldKind)}>
          {Object.entries(FIELD_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </Row>
      <Row label="Must be filled in"><Switch label="Must be filled in" checked={isRequired} onChange={(v) => setRequired(control, v)} /></Row>
      {kind === 'choice' && (
        <ApplyField multiline label="Choices" value={options.join('\n')} hint="One choice per line."
          apply={(v) => {
            const lines = v.split('\n').map((l) => l.trim()).filter(Boolean);
            if (!lines.length) return 'Type at least one choice.';
            control.components(lines.map((l) => ({ tagName: 'option', content: l.replace(/&/g, '&amp;').replace(/</g, '&lt;') })));
          }} />
      )}
      {kind !== 'choice' && kind !== 'tick' && (
        <ApplyField label="Example text" value={text(attrs.placeholder)} placeholder="Shown until something is typed"
          apply={(v) => void (v.trim() ? control.addAttributes({ placeholder: v.trim() }) : control.removeAttributes('placeholder'))} />
      )}
      <p className="panel-note tight">Double-click the label on the page to change its words.</p>
    </Section>
  );
}
