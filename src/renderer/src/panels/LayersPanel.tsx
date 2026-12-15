import { useEffect, useState } from 'react';
import type { Component, Editor } from 'grapesjs';
import { ChevronRight, Eye, EyeOff, Layers3 } from 'lucide-react';
import { useEditorEvents } from '../editor/hooks';
import { describe } from '../editor/names';

const EVENTS = 'component:add component:remove component:update:components component:toggled component:update:name layer:component page';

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
  const { name, icon: Icon } = describe(c);
  return (
    <>
      <div
        role="treeitem"
        aria-selected={isSel}
        aria-expanded={kids.length ? isOpen : undefined}
        className={'tree-row' + (isSel ? ' selected' : '') + (visible ? '' : ' hidden-layer')}
        style={{ paddingLeft: 4 + depth * 14 }}
        onClick={(e) => (e.shiftKey ? editor.selectToggle(c) : editor.select(c))}
        onDoubleClick={() => c.getEl()?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
      >
        {kids.length ? (
          <button className={'tree-caret' + (isOpen ? ' open' : '')} aria-label={isOpen ? 'Collapse' : 'Expand'} onClick={(e) => { e.stopPropagation(); toggle(c.cid); }}>
            <ChevronRight size={13} />
          </button>
        ) : (
          <span className="tree-caret" />
        )}
        <span className="tree-icon"><Icon size={14} /></span>
        <span className="tree-name">{name}</span>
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
