import type { ProjectData } from '@shared/ipc';
import { blockById } from './blocks';

export interface TemplateDef {
  id: string;
  name: string;
  description: string;
  sections: string[]; // block ids, top to bottom
}


export const TEMPLATES: TemplateDef[] = [
  {
    id: 'starter',
    name: 'Team website',
    description: 'Header, hero, services, story, call to action, contact and footer.',
    sections: ['header', 'hero', 'features', 'image-text', 'cta', 'contact', 'footer'],
  },
  {
    id: 'people',
    name: 'Meet the team',
    description: 'Introduce the people behind the work, with a contact section.',
    sections: ['header', 'hero', 'team', 'contact', 'footer'],
  },
  {
    id: 'blank',
    name: 'Blank page',
    description: 'Start from an empty page and drag in what you need.',
    sections: [],
  },
];

export function templateHtml(id: string) {
  const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0];
  return t.sections.map((s) => blockById(s).content).join('\n');
}

/** Project data for a new site made from a template. */
export function newProjectData(templateId: string): ProjectData {
  return {
    pages: [{ id: 'home', name: 'Home', fileName: 'index.html', title: 'Home', component: templateHtml(templateId) }],
  };
}

/** Small wireframe preview made from the section thumbnails. */
export function templateThumb(id: string) {
  const t = TEMPLATES.find((x) => x.id === id)!;
  if (!t.sections.length) return '';
  const rows = t.sections.slice(0, 5);
  const h = 300 / rows.length;
  return (
    `<svg class="thumb" viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">` +
    rows
      .map((s, i) => {
        const inner = blockById(s).thumb.replace(/^<svg[^>]*>|<\/svg>$/g, '');
        return `<svg x="0" y="${i * h}" width="400" height="${h}" viewBox="0 0 120 64" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;
      })
      .join('') +
    `</svg>`
  );
}
