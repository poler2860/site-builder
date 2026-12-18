// Design mode, drawing tools: what Frame, Text, Image, Rectangle and Ellipse make.
//
// A drawn element is real layout, like everything else: it goes into the order where it was drawn (the same place a
// dragged element would land), and the drawn size becomes its width and height, never wider than its box.

import type { ComponentDefinition } from 'grapesjs';
import { placeholder } from '../library/blocks';
import type { DesignTool } from '../store/app';

export type DrawTool = 'frame' | 'text' | 'image' | 'rectangle' | 'ellipse';

export const DRAW_TOOLS: DrawTool[] = ['frame', 'text', 'image', 'rectangle', 'ellipse'];
export const isDrawTool = (tool: DesignTool): tool is DrawTool => (DRAW_TOOLS as string[]).includes(tool);

/** The size a click makes, without dragging. Text: as wide as its words. */
export const CLICK_SIZE: Record<DrawTool, { width: number; height: number } | null> = {
  frame: { width: 320, height: 160 },
  text: null,
  image: { width: 320, height: 200 },
  rectangle: { width: 160, height: 100 },
  ellipse: { width: 120, height: 120 },
};

/** Smaller than this (in page pixels) is not worth a box of its own. */
export const MIN_SIZE = 8;

const sized = (size: { width: number; height: number }, height: 'height' | 'min-height' = 'height') => ({
  width: `${Math.max(MIN_SIZE, Math.round(size.width))}px`,
  'max-width': '100%', // never wider than its box, also on a phone
  [height]: `${Math.max(MIN_SIZE, Math.round(size.height))}px`,
});

/** The element a tool makes; `size` is the drawn size in page pixels, or null for a click. */
export function drawnElement(tool: DrawTool, size: { width: number; height: number } | null): ComponentDefinition {
  const box = size ?? CLICK_SIZE[tool];
  switch (tool) {
    case 'frame':
      // A stack from the start: what goes inside lines up under each other.
      return {
        tagName: 'div',
        name: 'Frame',
        style: {
          display: 'flex', 'flex-direction': 'column', 'align-items': 'flex-start', gap: '16px', padding: '16px',
          'box-sizing': 'border-box', ...sized(box!, 'min-height'),
        },
      };
    case 'text':
      // Words decide the height; a drawn width is kept so lines wrap there. No paragraph spacing: in a stack the gap
      // keeps texts apart, as with every other drawn element.
      return { type: 'text', tagName: 'p', components: 'Text', style: { margin: '0', ...(size ? { width: sized(size).width, 'max-width': '100%' } : {}) } };
    case 'image':
      return {
        type: 'image',
        tagName: 'img',
        attributes: { src: placeholder(800, 500, 'Image'), alt: '' },
        style: { display: 'block', ...sized(box!), 'object-fit': 'cover', 'border-radius': 'var(--radius)' },
      };
    case 'rectangle':
    case 'ellipse':
      return {
        tagName: 'div',
        name: tool === 'rectangle' ? 'Rectangle' : 'Ellipse',
        style: {
          'flex-shrink': '0', ...sized(box!), background: 'var(--color-border)',
          ...(tool === 'ellipse' ? { 'border-radius': '50%' } : {}),
        },
      };
  }
}
