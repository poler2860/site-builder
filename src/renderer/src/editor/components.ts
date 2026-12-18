// Components: a piece made once and placed as linked copies. Built on the engine's symbols, like shared headers and
// footers (shared.ts): a hidden main plus the copies; structure keeps in step, and styles.ts writes each style to
// every copy. Marked with COMPONENT, which the main and every copy carry, so headers and footers stay apart.
import type { Component, Editor } from 'grapesjs';
import { flushEdits } from './flush';
import { asOneStep } from './undoStep';
import { sharedRoot } from './shared';

export const COMPONENT = 'sbComponent';

const symbols = (editor: Editor) => editor.Components;

/** A copy (or the hidden main) of a component; not a shared header or footer. */
export const isComponent = (editor: Editor, c: Component) => !!c.get(COMPONENT) && symbols(editor).getSymbolInfo(c).isRoot;

/** The component an element is (part of), if any: its copy on the page. */
export function componentRoot(editor: Editor, c: Component): Component | null {
  const root = sharedRoot(editor, c);
  return root && root.get(COMPONENT) ? root : null;
}

/** Why an element cannot become a component, or null when it can. */
export function cannotMake(editor: Editor, c: Component): string | null {
  const type = c.get('type') || 'default';
  if (type === 'wrapper' || type === 'textnode' || !c.parent()) return 'The page itself cannot be a component.';
  if (c.parent()!.get('type') === 'wrapper') return 'A whole section cannot be a component; save it to My sections instead.';
  if (sharedRoot(editor, c)) return 'It is part of a component or of a shared header or footer already.';
  if (c.find('*').some((k) => symbols(editor).getSymbolInfo(k).isSymbol)) return 'It holds a component: a component does not hold another one, yet.';
  return null;
}

/** Make an element a component; it stays where it is as the first copy. One undo step. Returns the hidden main. */
export function makeComponent(editor: Editor, c: Component, name: string): Component | undefined {
  flushEdits();
  return asOneStep(editor, () => {
    c.set({ name, [COMPONENT]: true });
    return symbols(editor).addSymbol(c) ?? undefined;
  });
}

/** The components of the site (their hidden mains), in the order they were made. */
export const componentsOf = (editor: Editor): Component[] => symbols(editor).getSymbols().filter((m) => !!m.get(COMPONENT));

/** The main of a copy (or the main itself). */
export const mainOf = (editor: Editor, c: Component): Component | undefined => {
  const info = symbols(editor).getSymbolInfo(c);
  return info.isMain ? c : info.main;
};

/** How many copies a component has on all pages. */
export const copiesOf = (editor: Editor, main: Component): number => symbols(editor).getSymbolInfo(main).instances.length;

/**
 * Place a new copy: after the selected element, or into the selected box, as Elements are; never inside another
 * component (it goes after that one). One undo step; the copy is selected.
 */
export function placeCopy(editor: Editor, main: Component, where: { parent: Component; at: number }): Component | undefined {
  flushEdits();
  let { parent, at } = where;
  const inside = sharedRoot(editor, parent);
  if (inside && inside.parent()) [parent, at] = [inside.parent()!, inside.index() + 1];
  const copy = asOneStep(editor, () => {
    const made = symbols(editor).addSymbol(main);
    if (made) parent.append(made, { at });
    return made ?? undefined;
  });
  if (copy) editor.select(copy);
  return copy;
}
