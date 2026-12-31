// Writes src/renderer/src/library/iconData.ts: the icons people can place on a page.
// Drawings come from the installed lucide-react package (ISC licence); social networks are drawn here.
//
// Run after changing the list or the package version:  npm run icons

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Group → icon names. "name:extra words" adds words the search also finds.
const GROUPS = {
  Basics: 'star heart check circle-check:tick circle-x x:close plus minus arrow-right arrow-left arrow-up arrow-down arrow-up-right chevron-right chevron-left chevron-down external-link link menu search house:home info triangle-exclamation-point:warning:alert bell eye lock shield shield-check:safe key settings:gear sliders-horizontal refresh-cw download upload share-2 printer bookmark flag tag circle square triangle hexagon quote sparkles',
  'Contact and places': 'phone:call mail:email mail-open message-circle:chat message-square messages-square send:paper-plane at-sign contact map-pin:location:address map navigation compass globe:web:world earth headphones:support',
  Business: 'briefcase:work building building-complex:office store:shop warehouse factory landmark:bank handshake:deal award trophy medal crown gem badge-check target trending-up:growth chart-bar chart-column chart-line chart-pie clipboard-check list-checks file-text:document files folder scale:law gavel languages credit-card:pay wallet banknote:money coins receipt piggy-bank:save percent shopping-cart shopping-bag shopping-basket gift package:delivery',
  People: 'user:person users:team user-plus user-check hand-heart:care face-slightly-smiling:smile thumbs-up baby accessibility party-popper:celebrate',
  Technology: 'monitor laptop smartphone tablet wifi cloud database server code terminal cpu plug zap:power:fast battery-charging rocket:launch layers layout-grid puzzle blocks',
  'Creative and media': 'camera image images play circle-play eighth-notes:music film mic video pen pencil brush palette scissors ruler wand-sparkles lightbulb:idea book book-open library newspaper school graduation-cap:education gamepad-2 ticket',
  'Home and trades': 'hammer:build wrench:repair paint-roller drill lamp bed bath sofa door-open shirt glasses watch',
  'Food and drink': 'utensils:restaurant chef-hat coffee:cafe cup-soda wine beer pizza cake cake-slice apple carrot',
  'Nature and travel': 'sun moon cloud-sun umbrella snowflake flame droplets:water leaf:eco tree-pine sprout flower mountain waves-horizontal:sea:water bird dog cat paw-print:pets fish recycle truck car bus bike train-front plane:flight ship anchor fuel tent:camping luggage binoculars',
  'Health and time': 'dumbbell:gym activity heart-pulse stethoscope:doctor pill hospital volleyball:sport clock:hours alarm-clock hourglass timer calendar calendar-check:booking calendar-days rotate-ccw-clock:history',
};

const SOCIAL = {
  facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
  instagram: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4.2"/><path d="M17.5 6.5h.01"/>',
  linkedin: '<path d="M9 21V9h4v2a5 5 0 0 1 8 4v6h-4v-6a2 2 0 0 0-4 0v6z"/><path d="M3 9h3v12H3z"/><circle cx="4.5" cy="4.5" r="1.8"/>',
  youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
  x: '<path d="M4 3h4l12 18h-4z"/><path d="m4 21 6.6-7.2M19.5 3l-6.2 6.8"/>',
  tiktok: '<path d="M14 3v12a4 4 0 1 1-4-4"/><path d="M14 3a5 5 0 0 0 5 5"/>',
  whatsapp: '<path d="M3 21l1.6-5A9 9 0 1 1 8 19.5z"/><path d="M9 8.5c0 4 2.5 6.5 6.5 6.5l.5-2-2-1-1 1a5 5 0 0 1-2-2l1-1-1-2z"/>',
};

const draw = (node) => node.map(([tag, { key, ...attrs }]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');

/** A drawing by name. An icon that Lucide renamed is found through its old name, so our names stay the same. */
async function iconData(name) {
  const file = join(root, `node_modules/lucide-react/dist/esm/icons/${name}.mjs`);
  const { __iconData } = await import(file);
  if (__iconData) return __iconData;
  const renamed = readFileSync(file, 'utf8').match(/from '\.\/([\w-]+)\.mjs'/)?.[1];
  if (!renamed) throw new Error(`No drawing for ${name}`);
  return iconData(renamed);
}

const icons = {};
const groups = { Social: [] };
for (const [name, body] of Object.entries(SOCIAL)) {
  icons[`social-${name}`] = [name, body];
  groups.Social.push(`social-${name}`);
}
for (const [group, list] of Object.entries(GROUPS)) {
  groups[group] = [];
  for (const entry of list.split(' ')) {
    const [name, ...words] = entry.split(':');
    const __iconData = await iconData(name);
    if (icons[name]) throw new Error(`${name} is listed twice`);
    icons[name] = [[name.replace(/-\d$/, '').replaceAll('-', ' '), ...words].join(' '), draw(__iconData.node)];
    groups[group].push(name);
  }
}

writeFileSync(
  join(root, 'src/renderer/src/library/iconData.ts'),
  `// Generated by scripts/build-icons.mjs (npm run icons). Do not edit.
// Icons from Lucide, https://lucide.dev — ISC License, Copyright (c) Lucide Icons and Contributors.
// Parts derived from Feather, MIT License, Copyright (c) 2013-present Cole Bemis.

/** Icon name → [search words, SVG drawing on a 24×24 grid]. */
export const ICONS: Record<string, [string, string]> = {
${Object.entries(icons).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}
};

export const ICON_GROUPS: Record<string, string[]> = ${JSON.stringify(groups, null, 2)};
`
);
console.log(`${Object.keys(icons).length} icons`);
