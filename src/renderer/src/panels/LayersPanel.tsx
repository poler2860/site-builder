import { useEffect, useState } from 'react';
import { asOneStep } from '../editor/undoStep';
import type { Component, Editor } from 'grapesjs';
import { ChevronRight, Eye, EyeOff, Layers3, Lock, LockOpen } from 'lucide-react';
import { useEditorEvents } from '../editor/hooks';
import { showElement } from '../ui/editorActions';
import { describe } from '../editor/names';

const EVENTS = 'component:add component:remove component:update:components component:toggled component:update:name component:update:locked layer:component page';

const visibleChildren = (c: Component) =>
  c.components().filter((ch: Component) => ch.get('type') !== 'textnode' && ch.get('layerable') !== false);

export function LayersPanel() {
  const editor = useEditorEvents(EVENTS);
  const wrapper = editor.getWrapper();
  const selected = editor.getSelectedAll();
  const [open, setOpen] = useState<Set<string>>(() => new Set());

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
    <div className="panel-scroll tree" role="tree">
      {roots.map((c) => (
        <LayerRow key={c.cid} c={c} depth={0} editor={editor} open={open} toggle={toggle} selected={selected} />
      ))}
    </div>
  );
}

function LayerRow({ c, depth, editor, open, toggle, selected }: {
  c: Component; depth: number; editor: Editor; open: Set<string>; toggle: (cid: string) => void; selected: Component[];
}) {
  const kids = visibleChildren(c);
  const isOpen = open.has(c.cid);
  const isSel = selected.includes(c);
  const visible = editor.Layers.isVisible(c);
  const locked = c.get('locked') === true;
  const { name, icon: Icon } = describe(c);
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
        className={'tree-row' + (isSel ? ' selected' : '') + (visible ? '' : ' hidden-layer')}
        style={{ paddingLeft: 4 + depth * 14 }}
        onClick={(e) => (e.shiftKey ? editor.selectToggle(c) : editor.select(c))}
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
          aria-label={visible ? 'Hide' : 'Show'}
          onClick={(e) => { e.stopPropagation(); editor.Layers.setVisible(c, !visible); }}
        >
          {visible ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
      </div>
      {isOpen && kids.map((k) => <LayerRow key={k.cid} c={k} depth={depth + 1} editor={editor} open={open} toggle={toggle} selected={selected} />)}
    </>
  );
}
