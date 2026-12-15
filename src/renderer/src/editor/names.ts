import type { Component } from 'grapesjs';
import {
  Box, Heading, Image, Link2, List, MousePointerClick, PanelBottom, PanelTop, Play, Rows3, SquareDashed, Type,
  LayoutTemplate, FormInput, CircleQuestionMark, Code, MapPin, Star, Minus, type LucideIcon,
} from 'lucide-react';

const TAG_NAMES: Record<string, [string, LucideIcon]> = {
  header: ['Header', PanelTop],
  footer: ['Footer', PanelBottom],
  nav: ['Menu', Rows3],
  section: ['Section', LayoutTemplate],
  h1: ['Heading', Heading], h2: ['Heading', Heading], h3: ['Heading', Heading],
  h4: ['Heading', Heading], h5: ['Heading', Heading], h6: ['Heading', Heading],
  p: ['Text', Type], span: ['Text', Type], b: ['Text', Type], strong: ['Text', Type],
  img: ['Image', Image],
  ul: ['List', List], ol: ['List', List], li: ['List item', List],
  form: ['Form', FormInput], input: ['Field', FormInput], textarea: ['Field', FormInput], button: ['Button', MousePointerClick],
  video: ['Video', Play], iframe: ['Embed', Play],
  hr: ['Divider', Minus], details: ['Question', CircleQuestionMark], summary: ['Text', Type], label: ['Field', FormInput],
};

function isButtonLike(c: Component) {
  const cls = c.getClasses().join(' ');
  const style = c.getStyle() as Record<string, string>;
  return /btn|button/i.test(cls) || style['display'] === 'inline-block';
}

const TYPE_NAMES: Record<string, [string, LucideIcon]> = {
  'sb-icon': ['Icon', Star], 'sb-video': ['Video', Play], 'sb-map': ['Map', MapPin], 'sb-code': ['Embed code', Code],
};

const HINTS: Record<string, string> = {
  Page: 'The page background and edges', Section: 'A full-width part of the page', Box: 'Holds and arranges other items',
  Heading: 'Double-click to edit the words', Text: 'Double-click to edit the words', Button: 'Double-click to edit the words', Link: 'Double-click to edit the words',
  Image: 'Double-click to replace the picture', Icon: 'A small drawing', Video: 'Plays in the exported page', Map: 'Shows in the exported page',
  Form: 'Visitors fill it in and send it', Field: 'One question in a form', Question: 'Opens and closes when clicked',
  'Embed code': 'Code from another website',
};

/** Friendly name and icon for a component, for the layers list and selection card. */
export function describe(c: Component): { name: string; icon: LucideIcon; hint: string } {
  const tag = String(c.get('tagName') || '').toLowerCase();
  const custom = c.get('name') as string | undefined;
  let entry = TAG_NAMES[tag];
  if (tag === 'a') entry = isButtonLike(c) ? ['Button', MousePointerClick] : ['Link', Link2];
  if (!entry && c.get('type') === 'text') entry = ['Text', Type];
  if (!entry && c.get('type') === 'wrapper') entry = ['Page', SquareDashed];
  entry = TYPE_NAMES[String(c.get('type'))] ?? entry ?? ['Box', Box];
  return { name: custom || entry[0], icon: entry[1], hint: HINTS[entry[0]] ?? entry[0] };
}
