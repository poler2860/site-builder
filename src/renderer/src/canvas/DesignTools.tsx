import { Circle, Frame, Hand, Image, MousePointer2, Square, Type } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp, type DesignTool } from '../store/app';
import { Tip } from '../ui/Tip';

const TOOLS: { id: DesignTool; label: string; key?: string; hint: string; icon: LucideIcon }[] = [
  { id: 'select', label: 'Select', key: 'V', hint: 'Click to select, drag to move, drag the edges to resize', icon: MousePointer2 },
  { id: 'frame', label: 'Frame', key: 'F', hint: 'Draw a box that lines up what you put in it', icon: Frame },
  { id: 'text', label: 'Text', key: 'T', hint: 'Click to add text, or drag to set how wide it is', icon: Type },
  { id: 'image', label: 'Image', hint: 'Draw a picture; replace it in the Design panel', icon: Image },
  { id: 'rectangle', label: 'Rectangle', key: 'R', hint: 'Draw a rectangle', icon: Square },
  { id: 'ellipse', label: 'Ellipse', key: 'O', hint: 'Draw an ellipse or a circle', icon: Circle },
  { id: 'hand', label: 'Hand', key: 'H', hint: 'Drag to move around the canvas. Hold Space for a moment', icon: Hand },
];

/** The tools at the bottom of the canvas in Design mode. */
export function DesignTools() {
  const tool = useApp((s) => s.tool);
  return (
    <div className="design-tools" role="toolbar" aria-label="Tools">
      {TOOLS.map(({ id, label, key, hint, icon: Icon }) => (
        <Tip key={id} label={`${label}: ${hint}`} keys={key} side="top">
          <button type="button" className="icon-btn" aria-label={label} aria-pressed={tool === id} onClick={() => useApp.getState().setTool(id)}>
            <Icon size={18} />
          </button>
        </Tip>
      ))}
    </div>
  );
}
