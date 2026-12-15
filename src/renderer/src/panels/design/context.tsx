import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Component, Editor } from 'grapesjs';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { readStyles, setStyles, type Styles, type StyleSnapshot } from '../../editor/styles';
import type { DeviceId } from '../../store/app';
import { ResetDot, Row } from '../../ui/controls';

export interface Design {
  editor: Editor;
  comp: Component;
  device: DeviceId;
  snap: StyleSnapshot;
  /** Change styles on the current screen size. */
  set(patch: Styles, immediate?: boolean): void;
}

const Ctx = createContext<Design | null>(null);
export const useDesign = () => useContext(Ctx)!;

export function DesignProvider({ editor, comp, device, children }: { editor: Editor; comp: Component; device: DeviceId; children: ReactNode }) {
  const value: Design = {
    editor, comp, device,
    snap: readStyles(editor, comp, device),
    set: (patch, immediate) => setStyles(editor, comp, device, patch, immediate),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Dot + "Reset to …" for values changed on Tablet or Mobile only. */
export function useReset(props: string[]) {
  const { editor, comp, device, snap, set } = useDesign();
  if (device === 'desktop' || !props.some((p) => p in snap.own)) return undefined;
  const tablet = device === 'mobile' ? readStyles(editor, comp, 'tablet').own : {};
  return {
    title: props.some((p) => p in tablet) ? 'Reset to tablet' : 'Reset to desktop',
    onReset: () => set(Object.fromEntries(props.map((p) => [p, ''])), true),
  };
}

/** A row that knows which CSS properties it controls. */
export function StyleRow({ props, ...row }: { label: string; props: string[]; hint?: string; stacked?: boolean; children: ReactNode }) {
  return <Row {...row} reset={useReset(props)} />;
}

export function GroupLabel({ label, props, children }: { label: string; props: string[]; children?: ReactNode }) {
  const reset = useReset(props);
  return <div className="group-label"><span>{label}{reset && <ResetDot label={label} {...reset} />}</span>{children}</div>;
}

const closed = new Set(['Limits', 'Effects', 'Advanced']);

/** Collapsible section; remembers open or closed while the app runs. */
export function Section({ title, children, nested }: { title: string; children: ReactNode; nested?: boolean }) {
  const [open, setOpen] = useState(!closed.has(title));
  useEffect(() => {
    if (open) closed.delete(title);
    else closed.add(title);
  }, [open, title]);
  return (
    <section className={nested ? 'design-sub' : 'panel-section design-section'} aria-label={title}>
      <button type="button" className="section-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {title}{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}
