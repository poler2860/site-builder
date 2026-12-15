import * as Popover from '@radix-ui/react-popover';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { rgbToHexString } from '../../editor/cssValues';
import { COLOR_KEYS, COLOR_LABELS } from '../../theme/model';
import { useTheme } from '../../theme/state';

const themeVar = (k: string) => `var(--color-${k})`;

/**
 * Colour field that puts the site colours first. Picking a site colour stores a link to it
 * (`var(--color-primary)`), so the element follows later changes in Site styles.
 */
export function SmartColor({ label, value, shown, onChange, onClear, clearLabel = 'Use default' }: {
  label: string;
  /** The value as written, if any. */
  value?: string;
  /** Computed colour, used when nothing (or something unusual) is written. */
  shown?: string;
  onChange(v: string, immediate?: boolean): void;
  onClear?(): void;
  clearLabel?: string;
}) {
  const colors = useTheme((s) => s.theme.colors);
  const key = COLOR_KEYS.find((k) => value === themeVar(k));
  const written = /^#[0-9a-f]{6}$/i.test(value ?? '') ? value! : null;
  const hex = key ? colors[key] : (written ?? rgbToHexString(shown ?? ''));
  const name = key ? COLOR_LABELS[key].label : written ? written.toUpperCase() : hex ? 'Default' : 'None';
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className="color-field boxed" aria-label={label}>
          <span className={'swatch' + (hex ? '' : ' empty-swatch')} style={hex ? { background: hex } : undefined} />
          <span className="color-name">{name}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover color-popover" side="left" align="start" sideOffset={10} collisionPadding={12}>
          <div className="popover-title">{label}</div>
          <div className="menu-label flush">Site colours</div>
          <div className="swatch-grid">
            {COLOR_KEYS.map((k) => (
              <button key={k} type="button" className="swatch" style={{ background: colors[k] }} title={COLOR_LABELS[k].label}
                aria-label={COLOR_LABELS[k].label} aria-pressed={k === key} onClick={() => onChange(themeVar(k), true)} />
            ))}
          </div>
          <p className="panel-note tight">These follow your Site styles.</p>
          <div className="menu-label flush">Custom colour</div>
          <HexColorPicker color={hex ?? '#ffffff'} onChange={(v) => onChange(v)} />
          <div className="hex-row"><span>#</span><HexColorInput color={hex ?? ''} onChange={(v) => /^#[0-9a-f]{6}$/i.test(v) && onChange(v)} aria-label={`${label} hex code`} /></div>
          {onClear && value && <button type="button" className="btn full" onClick={onClear}>{clearLabel}</button>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
