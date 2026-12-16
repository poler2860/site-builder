import { EyeOff } from 'lucide-react';
import { DEVICES } from '../editor/config';
import { useApp } from '../store/app';
import { Tip } from '../ui/Tip';
import { goToFrame, hideFrame, shownFrames } from './designMode';
import { FRAME_WIDTHS, frameX } from './geometry';

/**
 * The name above each frame. It stays at the top of the canvas while its page scrolls by, so it is always clear
 * which screen size is being changed. CSS places it from the camera variables set in designMode.ts.
 */
export function FrameLabels() {
  const active = useApp((s) => s.device);
  const shown = shownFrames(useApp((s) => s.hiddenFrames));
  return (
    <div className="frame-labels" role="group" aria-label="Frames">
      {shown.map((d) => {
        const { name } = DEVICES[d];
        return (
          <div
            key={d}
            className="frame-label"
            data-active={d === active || undefined}
            style={{ '--x': frameX(d, shown), '--w': FRAME_WIDTHS[d] } as React.CSSProperties}
          >
            <button type="button" className="frame-name" aria-pressed={d === active} onClick={() => goToFrame(d)}>
              {name} <span className="px">{FRAME_WIDTHS[d]}</span>
            </button>
            {d !== 'desktop' && (
              <Tip label={`Hide ${name}`}>
                <button type="button" className="frame-hide" aria-label={`Hide ${name}`} onClick={() => void hideFrame(d)}><EyeOff size={13} /></button>
              </Tip>
            )}
          </div>
        );
      })}
    </div>
  );
}
