// Components in the Design panel: make one from the selected element, or see which one a copy belongs to.
import { useState } from 'react';
import { Component as ComponentIcon } from 'lucide-react';
import { cannotMake, componentRoot, copiesOf, mainOf, makeComponent } from '../../editor/components';
import { finishTyping } from '../../editor/flush';
import { describe } from '../../editor/names';
import { useApp } from '../../store/app';
import { useDesign } from './context';

const copies = (n: number) => (n === 1 ? '1 copy' : `${n} copies`);

export function ComponentActions() {
  const { editor, comp } = useDesign();
  const [name, setName] = useState<string | null>(null);
  const root = componentRoot(editor, comp);
  if (root) {
    const main = mainOf(editor, root);
    const n = main ? copiesOf(editor, main) : 1;
    return (
      <div className="section-actions">
        <p className="panel-note tight component-note">
          <ComponentIcon size={14} />
          <span>
            {root === comp ? <>Component <b>{describe(root).name}</b>, {copies(n)}.</> : <>Part of the component <b>{describe(root).name}</b>.</>}
            {' '}Changes to its parts and styles show in every copy.
          </span>
        </p>
      </div>
    );
  }
  if (comp.parent()?.get('type') === 'wrapper' || comp.get('type') === 'wrapper') return null; // sections: Save to My sections
  const why = cannotMake(editor, comp);
  const make = async (text: string) => {
    if (!text.trim()) return;
    await finishTyping(editor);
    makeComponent(editor, comp, text.trim());
    setName(null);
    useApp.getState().showToast('Made a component. Add copies from Insert, under Components.');
  };
  return (
    <div className="section-actions">
      {name === null ? (
        <button type="button" className="btn full" disabled={!!why} title={why ?? 'Make it once, place linked copies anywhere'}
          onClick={() => setName(describe(comp).name)}>
          <ComponentIcon size={14} /> Make a component
        </button>
      ) : (
        <form className="name-form" onSubmit={(e) => { e.preventDefault(); void make(name); }}>
          <input autoFocus aria-label="Component name" value={name} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setName(null)} />
          <button className="btn primary" disabled={!name.trim()}>Make</button>
        </form>
      )}
    </div>
  );
}
