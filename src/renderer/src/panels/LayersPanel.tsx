import { createContext, useContext, useEffect, useReducer, useRef, useState } from 'react';
import { DEVICES } from '../editor/config';
import { hiddenOn, toggleHidden } from '../editor/visibility';
import { useApp } from '../store/app';
import { accepts } from '../canvas/reorder';
import { placeFor, zoneAt, type Zone } from './treeDrop';
import { asOneStep } from '../editor/undoStep';
import type { Component, Editor } from 'grapesjs';
import { ChevronRight, Component as ComponentIcon, Eye, EyeOff, Layers3, Lock, LockOpen } from 'lucide-react';
import { isComponent } from '../editor/components';
import { useEditorEvents } from '../editor/hooks';
import { showElement } from '../ui/editorActions';
import { describe } from '../editor/names';

const EVENTS = 'component:add component:remove component:update:components component:toggled component:update:name component:update:locked layer:component page undo redo';

const visibleChildren = (c: Component) =>
  c.components().filter((ch: Component) => ch.get('type') !== 'textnode' && ch.get('layerable') !== false);

export function LayersPanel() {
  const editor = useEditorEvents(EVENTS);
  const wrapper = editor.getWrapper();
  const selected = editor.getSelectedAll();
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const drag = useRowDrag(editor, open);

  // Unfold the path to the selected item.
  useEffect(() => {
    const sel = editor.getSelected();
    if (!sel) return;
    setOpen((prev) => {
      const next = new Set(prev);
      let p = sel.parent();
      while (p) {
        next.add(p.cid);
        p = p.parent();
      }
      return next;
    });
  }, [editor, selected.map((s) => s.cid).join()]);

  if (!wrapper) return null;
  const roots = visibleChildren(wrapper);
  if (!roots.length) {
    return (
      <div className="empty">
        <Layers3 size={28} />
        <strong>This page is empty</strong>
        Add sections from the Insert tab.
      </div>
    );
  }
  const toggle = (cid: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      next.has(cid) ? next.delete(cid) : next.add(cid);
      return next;
    });

  return (
    <RowDrag.Provider value={drag}>
      <div className={'panel-scroll tree' + (drag.drop ? ' dragging' : '')} role="tree">
        {roots.map((c) => (
          <LayerRow key={c.cid} c={c} depth={0} editor={editor} open={open} toggle={toggle} selected={selected} />
        ))}
      </div>
    </RowDrag.Provider>
  );
}

// ---- Dragging rows -------------------------------------------------------------

interface Drop { row: Component; zone: Zone; parent: Component; index: number }
interface Drag {
  drop: Drop | null;
  start(c: Component, e: React.PointerEvent): void;
  /** A click that ends a drag is not a click. */
  justDragged(): boolean;
}
const RowDrag = createContext<Drag | null>(null);

/** Press a row and move: it goes before, after or into the row let go over. One undo step; Escape cancels. */
function useRowDrag(editor: Editor, open: Set<string>): Drag {
  const [drop, setDrop] = useState<Drop | null>(null);
  const ended = useRef(0);
  const byCid = (cid: string | undefined) => {
    let found: Component | undefined;
    const look = (c: Component) => {
      if (found) return;
      if (c.cid === cid) found = c;
      else c.components().forEach(look);
    };
    const w = editor.getWrapper();
    if (w && cid) look(w);
    return found;
  };
  const dropAt = (source: Component, x: number, y: number): Drop | null => {
    const rowEl = document.elementFromPoint(x, y)?.closest<HTMLElement>('[role="treeitem"][data-cid]');
    const row = byCid(rowEl?.dataset['cid']);
    if (!rowEl || !row || row === source) return null;
    const r = rowEl.getBoundingClientRect();
    const zone = zoneAt((y - r.top) / r.height, accepts(editor, row, source, row.components().length));
    const place = placeFor(zone, { index: row.index(), childCount: row.components().length, open: open.has(row.cid) });
    const parent = place.into === 'row' ? row : row.parent();
    if (!parent || !accepts(editor, parent, source, place.index)) return null;
    if (parent === source.parent() && (place.index === source.index() || place.index === source.index() + 1)) return null; // where it is
    return { row, zone, parent, index: place.index };
  };
  return {
    drop,
    justDragged: () => performance.now() - ended.current < 300,
    start(c, e) {
      if (e.button !== 0 || (e.target as Element).closest('button, input') || c.get('draggable') === false) return;
      const from = { x: e.clientX, y: e.clientY };
      let dragging = false;
      let last: Drop | null = null;
      const move = (m: PointerEvent) => {
        if (!dragging && Math.hypot(m.clientX - from.x, m.clientY - from.y) < 5) return;
        dragging = true;
        last = dropAt(c, m.clientX, m.clientY);
        setDrop(last);
      };
      const end = (cancel: boolean) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('keydown', key, true);
        setDrop(null);
        if (!dragging) return;
        ended.current = performance.now();
        if (cancel || !last) return;
        const { parent, index } = last;
        asOneStep(editor, () => c.move(parent, { at: index }));
        editor.select(c);
      };
      const up = () => end(false);
      const key = (k: KeyboardEvent) => {
        if (k.key !== 'Escape' || !dragging) return;
        k.preventDefault();
        k.stopPropagation();
        end(true);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('keydown', key, true);
    },
  };
}

function LayerRow({ c, depth, editor, open, toggle, selected }: {
  c: Component; depth: number; editor: Editor; open: Set<string>; toggle: (cid: string) => void; selected: Component[];
}) {
  const kids = visibleChildren(c);
  const isOpen = open.has(c.cid);
  const isSel = selected.includes(c);
  // The eye: shown or hidden on the screen size being edited (as Show on in the Design panel).
  const device = useApp((st) => st.device);
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const classes = c.classes;
    classes.on('add remove reset', bump); // class changes send no editor event
    return () => { classes.off('add remove reset', bump); };
  }, [c]);
  const visible = !hiddenOn(c).includes(device);
  const sizeName = DEVICES[device].name;
  const locked = c.get('locked') === true;
  const drag = useContext(RowDrag)!;
  const dropHere = drag.drop?.row === c ? drag.drop.zone : undefined;
  const { name, icon: Plain } = describe(c);
  const copy = isComponent(editor, c); // a copy of a component: its own icon and colour
  const Icon = copy ? ComponentIcon : Plain;
  const [renaming, setRenaming] = useState(false);
  /** A new name; empty goes back to the usual one ("Box", "Heading"). */
  const rename = (value: string) => {
    setRenaming(false);
    const next = value.trim();
    if (next === (c.get('name') ?? '') || (!next && !c.get('name'))) return;
    asOneStep(editor, () => (next ? c.set('name', next) : c.unset('name')));
  };
  // Hovering a row shows the element on the canvas.
  const hover = (on: boolean) => editor.getModel().set('componentHovered', on ? c : undefined);
  return (
    <>
      <div
        role="treeitem"
        aria-selected={isSel}
        aria-expanded={kids.length ? isOpen : undefined}
        data-cid={c.cid}
        className={'tree-row' + (isSel ? ' selected' : '') + (visible ? '' : ' hidden-layer') + (dropHere ? ` drop-${dropHere}` : '') + (copy ? ' is-component' : '')}
        onPointerDown={(e) => drag.start(c, e)}
        style={{ paddingLeft: 4 + depth * 14 }}
        onClick={(e) => !drag.justDragged() && (e.shiftKey ? editor.selectToggle(c) : editor.select(c))}
        onDoubleClick={() => showElement(c)}
        onMouseEnter={() => hover(true)}
        onMouseLeave={() => hover(false)}
      >
        {kids.length ? (
          <button className={'tree-caret' + (isOpen ? ' open' : '')} aria-label={isOpen ? 'Collapse' : 'Expand'} onClick={(e) => { e.stopPropagation(); toggle(c.cid); }}>
            <ChevronRight size={13} />
          </button>
        ) : (
          <span className="tree-caret" />
        )}
        <span className="tree-icon"><Icon size={14} /></span>
        {renaming ? (
          <input
            autoFocus
            aria-label="Name"
            defaultValue={name}
            className="tree-name tree-rename"
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => rename(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation(); // the canvas shortcuts (Delete, arrows) are not for this field
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setRenaming(false);
            }}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="tree-name" title="Double-click to rename"
            onDoubleClick={(e) => { e.stopPropagation(); setRenaming(true); }}>{name}</span>
        )}
        <button
          className={'icon-btn tree-action' + (locked ? ' on' : '')}
          aria-label={locked ? 'Unlock' : 'Lock'}
          aria-pressed={locked}
          title={locked ? 'Unlock: select and move it on the canvas again' : 'Lock: clicks on the canvas go through it'}
          onClick={(e) => { e.stopPropagation(); asOneStep(editor, () => (locked ? c.unset('locked') : c.set('locked', true))); }}
        >
          {locked ? <Lock size={14} /> : <LockOpen size={14} />}
        </button>
        <button
          className={'icon-btn tree-action' + (visible ? '' : ' on')}
          aria-label={visible ? `Hide on ${sizeName}` : `Show on ${sizeName}`}
          aria-pressed={!visible}
          title={visible ? `Hide on ${sizeName}: visitors on ${sizeName} do not see it` : `Hidden on ${sizeName}: show it there again`}
          onClick={(e) => { e.stopPropagation(); toggleHidden(editor, c, device); }}
        >
          {visible ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
      </div>
      {isOpen && kids.map((k) => <LayerRow key={k.cid} c={k} depth={depth + 1} editor={editor} open={open} toggle={toggle} selected={selected} />)}
    </>
  );
}
