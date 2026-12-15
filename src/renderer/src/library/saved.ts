// "My sections": sections a person keeps for reuse. They are saved inside the project,
// shown as blocks in the Insert panel, and adding or removing one can be undone.

import Backbone from 'backbone';
import type { Block, Component, Editor } from 'grapesjs';
import { create } from 'zustand';
import { useApp } from '../store/app';

export interface SavedSection {
  id: string;
  name: string;
  /** HTML with GrapesJS properties, followed by a <style> with the rules it uses. */
  content: string;
}

export const MY_SECTIONS = 'My sections';

export const useSaved = create<{ items: SavedSection[] }>(() => ({ items: [] }));

let model: Backbone.Model | null = null;

const isSection = (x: unknown): x is SavedSection =>
  !!x && typeof x === 'object' && ['id', 'name', 'content'].every((k) => typeof (x as Record<string, unknown>)[k] === 'string');

export const getSaved = (): SavedSection[] => model?.get('items') ?? [];

export function attachSaved(editor: Editor, raw: unknown) {
  const m = new Backbone.Model({ items: Array.isArray(raw) ? raw.filter(isSection) : [], _undo: true });
  model = m;
  const show = () => {
    const items = m.get('items') as SavedSection[];
    useSaved.setState({ items });
    const blocks = editor.Blocks;
    for (const b of blocks.getAll().filter((b: Block) => b.getCategoryLabel() === MY_SECTIONS)) blocks.remove(b);
    for (const s of items) blocks.add(s.id, { label: s.name, category: MY_SECTIONS, content: s.content });
  };
  editor.on('load', () => {
    show();
    editor.UndoManager.add(m);
    m.on('change:items', () => {
      show();
      useApp.getState().noteChange();
    });
  });
}

/** A copy of an element with its styles, ready to insert on any page. */
export function saveSection(editor: Editor, comp: Component, name: string) {
  const css = editor.getCss({ component: comp }) ?? '';
  const content = `${comp.toHTML({ withProps: true, altQuoteAttr: true })}\n<style>${css}</style>`;
  const id = `my-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  model?.set('items', [...getSaved(), { id, name, content }]);
}

export const removeSaved = (id: string) => model?.set('items', getSaved().filter((s) => s.id !== id));
