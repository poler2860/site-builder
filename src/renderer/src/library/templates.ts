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
    id: 'business',
    name: 'Small business',
    description: 'What you offer, what customers say, prices, questions and a contact form.',
    sections: ['header-button', 'hero-split', 'features-icons', 'testimonials', 'pricing', 'faq', 'contact-form', 'footer-columns'],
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
