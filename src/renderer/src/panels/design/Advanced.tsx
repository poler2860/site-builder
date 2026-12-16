import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { parseDeclarations } from '../../editor/cssValues';
import { renameAnchor } from '../../editor/pageLinks';
import { anchorId } from '../../editor/styles';
import { DEVICES } from '../../editor/config';
import { Section, useDesign } from './context';

/** Text field that applies on Enter or when leaving it. `apply` returns an error message, or nothing. */
export function ApplyField({ label, value, apply, multiline, placeholder, hint }: {
  label: string; value: string; apply(v: string): string | void; multiline?: boolean; placeholder?: string; hint?: string;
}) {
  const [text, setText] = useState(value);
  const [error, setError] = useState('');
  useEffect(() => {
    setText(value);
    setError('');
  }, [value]);
  const commit = () => setError(text === value ? '' : (apply(text) ?? ''));
  const common = { 'aria-label': label, value: text, placeholder, spellCheck: false, onBlur: commit };
  return (
    <div className="adv-field">
      <span className="ctl-label">{label}</span>
      {multiline
        ? <textarea rows={5} {...common} onChange={(e) => setText(e.target.value)} />
        : <input {...common} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />}
      {error ? <p className="field-error" role="alert">{error}</p> : hint && <p className="panel-note tight">{hint}</p>}
    </div>
  );
}

/** Set elsewhere in the editor, or not allowed to be typed in. */
const HIDDEN = /^(id|class|style|src|href|target|rel|srcset|data-sb-.*|data-gjs.*)$/i;

export function Advanced({ page }: { page: boolean }) {
  const { editor, comp, device, snap, set } = useDesign();
  const attrs = (comp.get('attributes') ?? {}) as Record<string, string>;
  const shown = Object.entries(attrs).filter(([k]) => !HIDDEN.test(k));
  // Embedded pictures are long; keep them out of the text box and out of harm's way.
  const isPicture = (v: string) => v.includes('url("data:') || v.includes("url('data:") || v.includes('url(data:');
  const editable = Object.entries(snap.own).filter(([, v]) => !isPicture(v));
  const css = editable.map(([k, v]) => `${k}: ${v};`).join('\n');

  return (
    <Section title="Advanced">
      {!page && (
        <ApplyField label="Anchor ID" value={anchorId(comp)} placeholder="about-us" hint="Links to #this-name scroll here."
          apply={(v) => {
            const id = v.trim().replace(/^#/, '');
            if (!/^[a-z][\w-]*$/i.test(id)) return 'Use letters, numbers and dashes, starting with a letter.';
            if (!renameAnchor(editor, comp, id)) return 'Another element already uses this name.';
          }} />
      )}
      <ApplyField label="Class name" value={comp.getClasses().join(' ')} hint="Elements with the same class share its styles."
        apply={(v) => {
          const classes = v.split(/\s+/).filter(Boolean);
          if (classes.some((c) => !/^-?[a-z_][\w-]*$/i.test(c))) return 'Use letters, numbers and dashes, with spaces between names.';
          comp.setClass(classes);
        }} />
      <ApplyField label={device === 'desktop' ? 'Custom CSS' : `Custom CSS (${DEVICES[device].name})`} multiline value={css} placeholder="letter-spacing: 1px;"
        apply={(v) => {
          const { styles, bad } = parseDeclarations(v);
          if (bad.length) return `Not understood: ${bad[0].slice(0, 60)}`;
          const removed = Object.fromEntries(editable.filter(([k]) => !(k in styles)).map(([k]) => [k, '']));
          set({ ...removed, ...styles }, true);
        }} />
      <div className="adv-field">
        <span className="ctl-label">Attributes</span>
        {shown.map(([k, v]) => (
          <div className="attr-row" key={k}>
            <code title={`${k}="${v}"`}>{k}={String(v)}</code>
            <button type="button" className="icon-btn sm" aria-label={`Remove ${k}`} onClick={() => comp.removeAttributes(k)}><X size={13} /></button>
          </div>
        ))}
        <AddAttribute add={(k, v) => comp.addAttributes({ [k]: v })} />
      </div>
    </Section>
  );
}

function AddAttribute({ add }: { add(name: string, value: string): void }) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim().toLowerCase();
        if (!/^[a-z][\w:-]*$/.test(n)) return setError('Type a name like “title” or “aria-label”.');
        if (HIDDEN.test(n) || n.startsWith('on')) return setError(`“${n}” cannot be set here.`);
        add(n, value);
        setName('');
        setValue('');
        setError('');
      }}
    >
      <div className="attr-row">
        <input aria-label="Attribute name" placeholder="name" value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label="Attribute value" placeholder="value" value={value} onChange={(e) => setValue(e.target.value)} />
        <button className="icon-btn sm" aria-label="Add attribute"><Plus size={14} /></button>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </form>
  );
}
