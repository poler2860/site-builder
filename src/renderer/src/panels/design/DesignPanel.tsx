import { useEffect, useReducer } from 'react';
import type { Component } from 'grapesjs';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useEditorEvents } from '../../editor/hooks';
import { STYLE_EVENT, ownStyles, setStyles } from '../../editor/styles';
import { DEVICES } from '../../editor/config';
import { isSpecial } from '../../library/components';
import { activeWindow } from '../../canvas/frames';
import { useApp } from '../../store/app';
import { useTheme } from '../../theme/state';
import { Advanced } from './Advanced';
import { Content } from './Content';
import { SectionActions } from './SectionActions';
import { ComponentActions } from './ComponentActions';
import { ShowOn } from './ShowOn';
import { Order } from './Order';
import { Position } from './Position';
import { DesignProvider } from './context';
import { Layout, Size, Spacing } from './layout';
import { Border, Effects, FillSection, ShadowOpacity, Text } from './looks';

type Kind = 'page' | 'icon' | 'text' | 'media' | 'line' | 'box';

const TEXT_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'span', 'a', 'button', 'li', 'b', 'strong', 'i', 'em', 'small', 'label', 'blockquote', 'input', 'textarea']);
const INLINE_TAGS = new Set(['', 'span', 'a', 'b', 'strong', 'i', 'em', 'u', 'small', 'br', 'sub', 'sup', 'mark']);

/** What sort of element this is, to show only the settings that fit. */
function kindOf(comp: Component): Kind {
  const tag = String(comp.get('tagName') || '').toLowerCase();
  if (comp.get('type') === 'wrapper') return 'page';
  if (comp.get('type') === 'sb-icon') return 'icon';
  if (isSpecial(comp)) return 'media';
  if (['img', 'video', 'iframe'].includes(tag)) return 'media';
  if (tag === 'hr') return 'line';
  const onlyText = comp.components().models.every((c) => c.get('type') === 'textnode' || INLINE_TAGS.has(String(c.get('tagName') || '').toLowerCase()));
  if (onlyText && (comp.get('type') === 'text' || TEXT_TAGS.has(tag))) return 'text';
  return 'box';
}

/** The Design tab for the selected element. */
export function DesignPanel({ comp }: { comp: Component }) {
  const editor = useEditorEvents(`page component:update component:styleUpdate rule:update undo redo device:select canvas:frame:load ${STYLE_EVENT}`);
  const device = useApp((s) => s.device);
  const mode = useApp((s) => s.mode);
  useTheme((s) => s.theme); // computed values change with the theme
  const [, measure] = useReducer((n: number) => n + 1, 0);

  // The canvas width animates when the screen size changes; read the values again as it settles.
  const view = activeWindow(editor);
  useEffect(() => {
    view?.addEventListener('resize', measure);
    return () => view?.removeEventListener('resize', measure);
  }, [view]);
  // Class changes (Show on, plain links) send no editor event: listen to the element's classes themselves.
  useEffect(() => {
    const classes = comp.classes;
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    classes.on('add remove reset', later);
    return () => {
      cancelAnimationFrame(frame);
      classes.off('add remove reset', later);
    };
  }, [comp]);
  // The change itself shows after the browser has applied the theme or the new screen size.
  useEffect(() => {
    const t = setTimeout(measure, 60);
    return () => clearTimeout(t);
  }, [device, comp]);

  const kind = kindOf(comp);
  return (
    <DesignProvider editor={editor} comp={comp} device={device}>
      {device !== 'desktop' ? <DeviceNote comp={comp} /> : mode === 'design' && (
        <div className="device-note"><Monitor size={15} /><span>Changes here show on all screen sizes, unless a smaller one has its own.</span></div>
      )}
      <div className="design-panel" key={comp.cid}>
        <SectionActions />
        {kind !== 'page' && <ComponentActions />}
        <Content />
        {kind !== 'page' && <ShowOn />}
        {kind !== 'page' && <Order />}
        {kind !== 'page' && <Position />}
        {kind === 'box' && <Layout />}
        {kind !== 'page' && kind !== 'line' && kind !== 'icon' && <Size media={kind === 'media'} />}
        <Spacing margin={kind !== 'page'} />
        {(kind === 'text' || kind === 'box') && <Text container={kind === 'box'} />}
        {kind !== 'media' && kind !== 'line' && <FillSection />}
        {kind !== 'page' && <Border />}
        {kind !== 'page' && <ShadowOpacity shadow={kind !== 'line'} />}
        {kind !== 'page' && <Effects />}
        <Advanced page={kind === 'page'} />
      </div>
    </DesignProvider>
  );
}

function DeviceNote({ comp }: { comp: Component }) {
  const editor = useEditorEvents(STYLE_EVENT);
  const device = useApp((s) => s.device);
  const own = ownStyles(editor, comp, device);
  const changed = Object.keys(own).length > 0;
  const Icon = device === 'mobile' ? Smartphone : Tablet;
  return (
    <div className="device-note">
      <Icon size={15} />
      <span>{device === 'mobile' ? 'Changes here show on phones only.' : 'Changes here show on tablets and phones, not on desktop.'}</span>
      {changed && (
        <button type="button" className="link-btn" onClick={() => setStyles(editor, comp, device, Object.fromEntries(Object.keys(own).map((k) => [k, ''])), true)}>
          Reset all {DEVICES[device].name} changes
        </button>
      )}
    </div>
  );
}
