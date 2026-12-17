// One command, one undo step, whatever happens around it.
//
// The engine makes everything until its next timer one undo step. The browser handles keys before timers, so two
// quick commands (Ctrl+G, then Ctrl+Shift+G) could become one step, and one Undo would take back both.

import type { Editor } from 'grapesjs';

interface Action {
  set(key: 'magicFusionIndex', value: number): void;
}

let next = 1e9; // far from the engine's own numbers, which count up from 0

/** Run `change`; everything it records is one undo step of its own. */
export function asOneStep<T>(editor: Editor, change: () => T): T {
  const stack = editor.UndoManager.getStack() as unknown as { models: Action[] };
  const before = new Set(stack.models);
  const result = change();
  const step = next++;
  for (const action of stack.models) if (!before.has(action)) action.set('magicFusionIndex', step);
  return result;
}
