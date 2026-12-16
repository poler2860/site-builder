// Settings of the whole site besides its theme: the site icon. Saved in the project; changes can be undone.

import Backbone from 'backbone';
import type { Editor } from 'grapesjs';
import { useApp } from '../store/app';

export interface SiteInfo {
  /** Small picture for browser tabs, as a PNG data URL. Empty when there is none. */
  icon: string;
}

const isIcon = (v: unknown): v is string => typeof v === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v);

let model: Backbone.Model | null = null;

export const getSiteInfo = (): SiteInfo => ({ icon: model?.get('icon') ?? '' });

export const setSiteIcon = (icon: string) => void model?.set('icon', icon);

export function attachSiteInfo(editor: Editor, raw: unknown) {
  const icon = (raw as Partial<SiteInfo> | undefined)?.icon;
  const m = new Backbone.Model({ icon: isIcon(icon) ? icon : '', _undo: true });
  model = m;
  editor.on('load', () => {
    editor.UndoManager.add(m);
    m.on('change:icon', () => useApp.getState().noteChange());
  });
}

const ICON_SIZE = 128;

/** Any picture → a square PNG, small enough to put in every page. Nothing is cut off. */
export async function iconFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth || ICON_SIZE, img.naturalHeight || ICON_SIZE];
    const scale = ICON_SIZE / Math.max(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = ICON_SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (ICON_SIZE - w * scale) / 2, (ICON_SIZE - h * scale) / 2, w * scale, h * scale);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
