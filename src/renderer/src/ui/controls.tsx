// Small form controls shared by the Site styles panel and (later) the Design panel.

import { useEffect, useId, useState, type ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { HexColorInput, HexColorPicker } from 'react-colorful';

/** Label + control. `stacked` puts the label above (for wide controls like segmented buttons). */
export function Row({ label, hint, children, stacked }: { label: string; hint?: string; children: ReactNode; stacked?: boolean }) {
  return (
    <div className={'ctl-row' + (stacked ? ' stacked' : '')} title={hint}>
      <span className="ctl-label">{label}</span>
      <div className="ctl-value">{children}</div>
    </div>
  );
}

/** Number input that accepts typing freely and reports valid values only. */
export function NumberInput({
  value, onChange, min, max, step = 1, unit, label, width = 64,
}: {
  value: number; onChange(v: number): void; min: number; max: number; step?: number; unit?: string; label: string; width?: number;
}) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const round = (n: number) => Math.round(n / step) * step;
  const commit = (n: number) => {
    const v = Number(clamp(round(n)).toFixed(3));
    setText(String(v));
    if (v !== value) onChange(v);
  };
  return (
    <span className="num-input" style={{ width }}>
      <input
        aria-label={label}
        inputMode="decimal"
        value={text}
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          const n = parseFloat(text);
          if (Number.isFinite(n)) commit(n);
          else setText(String(value));
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n) && n >= min && n <= max) onChange(Number(round(n).toFixed(3)));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            commit((parseFloat(text) || value) + delta);
          }
        }}
      />
      {unit && <span className="unit">{unit}</span>}
    </span>
  );
}

export function Segmented<T extends string>({
  value, options, onChange, label,
}: {
  value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange(v: T): void; label: string;
}) {
  return (
    <div className="segmented full" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} title={o.title} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  value, onChange, min, max, step = 1, label,
}: {
  value: number; onChange(v: number): void; min: number; max: number; step?: number; label: string;
}) {
  return (
    <input
      className="slider"
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ ['--fill' as string]: `${((value - min) / (max - min)) * 100}%` }}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

/** Colour swatch that opens a picker. */
export function ColorField({
  label, value, onChange, swatches = [], hint,
}: {
  label: string; value: string; onChange(v: string): void; swatches?: { name: string; value: string }[]; hint?: string;
}) {
  const id = useId();
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="color-field" aria-describedby={id} title={hint}>
          <span className="swatch" style={{ background: value }} />
          <span className="color-name">{label}</span>
          <span className="color-hex" id={id}>{value.toUpperCase()}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover color-popover" side="left" align="start" sideOffset={10} collisionPadding={12}>
          <div className="popover-title">{label}</div>
          <HexColorPicker color={value} onChange={onChange} />
          <div className="hex-row">
            <span>#</span>
            <HexColorInput color={value} onChange={onChange} aria-label={`${label} hex code`} />
          </div>
          {swatches.length > 0 && (
            <div className="swatch-row" aria-label="Site colours">
              {swatches.map((s) => (
                <button key={s.name} className="swatch" style={{ background: s.value }} title={s.name} aria-label={s.name} onClick={() => onChange(s.value)} />
              ))}
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
