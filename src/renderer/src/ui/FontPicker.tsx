import { useEffect, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, ChevronDown, Search } from 'lucide-react';
import { FONT_GROUPS, FONTS, fontById, fontScripts, loadFontsInto, type FontInfo } from '../theme/fonts';

/** Previews in the editor UI only need the Latin files. */
export const latinOnly = (s: { name: string }) => s.name === 'latin';

export const WEIGHT_NAMES: Record<number, string> = {
  100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black',
};

/** Weights a font offers. */
export const fontWeights = ({ weights: [min, max] }: Pick<FontInfo, 'weights'>) =>
  Object.keys(WEIGHT_NAMES).map(Number).filter((w) => w >= min && w <= max);

/** Searchable font list. `extra` adds choices at the top (the Design panel offers the site fonts there). */
export function FontPicker({ value, onChange, label, extra = [] }: {
  value: string; onChange(id: string): void; label: string; extra?: { id: string; name: string; stack: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = extra.find((f) => f.id === value) ?? fontById(value);
  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
  };
  useEffect(() => {
    if (open) void loadFontsInto(document, FONTS.map((f) => f.id), latinOnly);
  }, [open]);
  const q = query.trim().toLowerCase();
  const list = FONTS.filter((f) => !q || f.name.toLowerCase().includes(q));
  return (
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(''); }}>
      <Popover.Trigger asChild>
        <button className="select-btn" aria-label={label}>
          <span style={{ fontFamily: current.stack }}>{current.name}</span>
          <ChevronDown size={14} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover font-popover" side="left" align="start" sideOffset={10} collisionPadding={12}>
          <label className="search" style={{ margin: '0 0 6px' }}>
            <Search size={14} />
            <input autoFocus placeholder="Search fonts" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="font-list" role="listbox" aria-label={label}>
            {!q && extra.length > 0 && (
              <div>
                <div className="menu-label">Site fonts</div>
                {extra.map((f) => (
                  <button key={f.id} role="option" aria-selected={f.id === value} className="font-option" onClick={() => pick(f.id)}>
                    <span className="font-sample" style={{ fontFamily: f.stack }}>{f.name}</span>
                    {f.id === value && <Check size={14} className="font-check" />}
                  </button>
                ))}
              </div>
            )}
            {FONT_GROUPS.map((g) => {
              const items = list.filter((f) => f.category === g.category);
              if (!items.length) return null;
              return (
                <div key={g.category}>
                  <div className="menu-label">{g.label}</div>
                  {items.map((f) => {
                    const scripts = fontScripts(f);
                    return (
                      <button
                        key={f.id}
                        role="option"
                        aria-selected={f.id === value}
                        className="font-option"
                        onClick={() => pick(f.id)}
                      >
                        <span className="font-sample" style={{ fontFamily: f.stack }}>{f.name}</span>
                        {scripts.length > 0 && <span className="font-tag" title={`Also covers ${scripts.join(' and ')} letters`}>{scripts.join(' · ')}</span>}
                        {f.id === value && <Check size={14} className="font-check" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {!list.length && <div className="empty">No font matches “{query}”.</div>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
