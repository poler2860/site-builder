// Small form controls shared by the Site styles and Design panels.

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { HexColorInput, HexColorPicker } from 'react-colorful';

/**
 * Label + control. `stacked` puts the label above (for wide controls like segmented buttons).
 * `reset` marks a value changed for this screen size only, with a button to undo that.
 */
export function Row({ label, hint, children, stacked, reset }: {
  label: string; hint?: string; children: ReactNode; stacked?: boolean; reset?: { title: string; onReset(): void };
}) {
  return (
    <div className={'ctl-row' + (stacked ? ' stacked' : '')} title={hint}>
      <span className="ctl-label">
        {label}
        {reset && <ResetDot label={label} {...reset} />}
      </span>
      <div className="ctl-value">{children}</div>
    </div>
  );
}

export function ResetDot({ label, title, onReset }: { label: string; title: string; onReset(): void }) {
  return <button type="button" className="reset-dot" title={title} aria-label={`${label}: ${title}`} onClick={onReset} />;
}

const CATCH_UP = 120; // ms; new values reach the panels on the next frame

/**
 * Text of a number field: what is being typed, otherwise the real value.
 * An entered value stays visible until the real one has caught up. Showing the old number for that
 * moment would make the next typing add to it, or be ignored when it is the same number.
 */
function useDraft(shown: string) {
  const ref = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [draft, setDraft] = useState<{ text: string; typing: boolean } | null>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Changed from elsewhere (undo) while focused: select again, so typing still replaces it.
  useLayoutEffect(() => {
    if (!draft && ref.current && ref.current === document.activeElement) ref.current.select();
  }, [shown]);
  return {
    ref,
    text: draft?.text ?? shown,
    /** Null when the field was only looked at. */
    typed: draft?.typing ? draft.text : null,
    type(text: string) {
      window.clearTimeout(timer.current);
      setDraft({ text, typing: true });
    },
    /** Typing ended with this text; null goes back to the real value. */
    finish(text: string | null) {
      window.clearTimeout(timer.current);
      setDraft(text === null ? null : { text, typing: false });
      if (text !== null) timer.current = window.setTimeout(() => setDraft(null), CATCH_UP);
    },
  };
}

/** Number input that accepts typing freely and reports valid values only. */
export function NumberInput({
  value, onChange, min, max, step = 1, unit, label, width = 64,
}: {
  value: number; onChange(v: number): void; min: number; max: number; step?: number; unit?: string; label: string; width?: number;
}) {
  const { ref, text, typed, type, finish } = useDraft(String(value));
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const round = (n: number) => Math.round(n / step) * step;
  const commit = (n: number) => {
    const v = Number(clamp(round(n)).toFixed(3));
    if (v !== value) onChange(v);
    return String(v);
  };
  return (
    <span className="num-input" style={{ width }}>
      <input
        aria-label={label}
        inputMode="decimal"
        value={text}
        ref={ref}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          if (typed === null) return;
          const n = parseFloat(typed);
          finish(Number.isFinite(n) ? commit(n) : null);
        }}
        onChange={(e) => {
          type(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n) && n >= min && n <= max) onChange(Number(round(n).toFixed(3)));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            type(commit((parseFloat(text) || value) + delta));
          }
        }}
      />
      {unit && <span className="unit">{unit}</span>}
    </span>
  );
}

/** Number input that may be empty (no value). */
export function OptionalNumber({
  value, onChange, label, min = 0, max = 4000, unit = 'px', placeholder = '–', width = 72, className = '', auto, onAuto, title,
}: {
  value: number | null; onChange(v: number | null): void; label: string; min?: number; max?: number; unit?: string;
  placeholder?: string; width?: number | string; className?: string;
  /** "auto" is set (shown in place of a number), and typing "auto" calls onAuto. */
  auto?: boolean; onAuto?(): void; title?: string;
}) {
  const shown = auto ? 'auto' : value === null ? '' : String(value);
  const { ref, text, typed, type, finish } = useDraft(shown);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const valid = (raw: string) => !!raw.trim() && Number.isFinite(Number(raw)) && clamp(Number(raw)) === Number(raw);
  return (
    <span className={`num-input ${className}`} style={{ width }}>
      <input
        aria-label={label}
        inputMode="decimal"
        placeholder={placeholder}
        value={text}
        ref={ref}
        onFocus={(e) => e.currentTarget.select()}
        title={title}
        onBlur={() => {
          if (typed === null) return;
          if (onAuto && typed.trim().toLowerCase() === 'auto') {
            onAuto();
            return finish('auto');
          }
          if (valid(typed)) return finish(typed); // already reported while typing
          const n = typed.trim() ? parseFloat(typed) : null;
          if (n !== null && !Number.isFinite(n)) return finish(null);
          const v = n === null ? null : clamp(n);
          onChange(v);
          finish(v === null ? '' : String(v));
        }}
        onChange={(e) => {
          type(e.target.value);
          if (valid(e.target.value)) onChange(Number(e.target.value));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const n = clamp((parseFloat(text) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1));
            type(String(n));
            onChange(n);
          }
        }}
      />
      {unit && <span className="unit">{unit}</span>}
    </span>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange(v: boolean): void; label: string }) {
  return <button type="button" role="switch" className="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><i /></button>;
}

export function Segmented<T extends string>({
  value, options, onChange, label,
}: {
  /** Null when none of the options applies. */
  value: T | null; options: { value: T; label: ReactNode; title?: string }[]; onChange(v: T): void; label: string;
}) {
  return (
    <div className="segmented full" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} title={o.title} aria-label={o.title && typeof o.label !== 'string' ? o.title : undefined} onClick={() => onChange(o.value)}>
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
