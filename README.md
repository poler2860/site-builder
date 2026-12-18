# Site Builder

Desktop visual website editor (Electron) for non-coders. Pages are built from sections,
and each page exports as **one self-contained HTML file** (all CSS and JS inside), ready
to upload to Canva.

Status: **0.6.0**, milestone 6 (pages + export) done; see [CHANGELOG.md](CHANGELOG.md). Next: polish (7),
then Windows and macOS builds.

## Library

The **Insert** tab has 26 ready-made sections (headers, heroes, features, pictures, people, prices, questions,
contact, footers) shown as small live previews in the site's own theme, and 19 single elements such as icon,
video, card, form, map and embed code. Click to add, or drag onto the page. An element goes into the selected
box, or after the selected element.

- **Interactive parts** (mobile menu, tabs, questions, slideshow, gallery that opens large) work in Preview and in
  the exported page. A page gets only the script and styles of the parts it uses.
- **Icons:** 231 drawings, 224 from [Lucide](https://lucide.dev) (ISC licence) and 7 social networks. Placed as inline SVG in the theme colour.
- **Video, map and embed code** are placeholders in the editor, so nothing from the internet runs while editing. Preview
  loads the map from Google Maps. The exported page loads them all: from YouTube, Vimeo, Google Maps or the pasted
  code's source.
- **Forms** need a destination: an email address (opens the visitor's email app) or the address of a form service.
- **Shared header and footer:** select one and choose *Use this header on every page*. Edit it on any page and all
  follow; new pages get it too.
- **My sections:** *Save to My sections* keeps a section, with its styles, inside the `.site` file for reuse.

## Links

Select a button, a menu item or any other link and open **Design → Link**. It can go to a page of the site, a section on
it, another website, an email address or a phone number.

- A link points to the page itself, not to its file name, so renaming a page does not break it. The exported page gets
  the real file name (`about.html#contact`).
- File names are made from page names, Greek ones in Latin letters, and are never used twice.
- Preview follows links between pages. Links that leave the site only say where they go.
- Links between pages need all exported files in one folder, under the names the app gives them.
  **Export** writes this page, all pages or the ones you tick to a folder you choose, shows each file's size first,
  and asks before it replaces files already there. **Save as ZIP** puts the same files in one .zip named after the site.
  Before exporting it lists what visitors would notice (links that go nowhere or to a page left out, forms without
  “Send to”, sample pictures and pictures without a description), with a **Show** button for each. Warnings only.
- A picture's **Description** and **Decoration only** are in the Design tab, with **Replace picture…**.

## Design panel

Select something on the page and open the **Design** tab. Only the settings that fit the selection show:
layout (down, across, grid, gap, alignment, stack on mobile), size (**Hug / Fill / Fixed** and limits),
spacing, text, fill (colour, gradient, image with tint), border and corners, shadow, opacity, effects
(entrance animation, hover), and **Advanced** (anchor ID, class, custom CSS, attributes).

- **Screen sizes:** changes made on Tablet or Mobile apply to that size and smaller, never to Desktop.
  A dot marks them; click it to reset. Desktop is laid out at least 1200 px wide and zoomed out to fit small windows.
- **Site colours** come first in every colour picker. Picking one stores a link to it, so later changes in
  Site styles carry through.
- A font picked for a single element is embedded in the exported page too.

## Site styles

The **Site styles** tab (right panel) sets the look of the whole site: 10 ready-made themes,
8 colours, heading and body fonts, text sizes (desktop and mobile), corners, shadows, section
spacing, content width and button styles. Changes show at once and can be undone (Ctrl+Z).

The theme is saved in the `.site` file and becomes CSS variables (`--color-primary`,
`--font-heading`, `--fs-h1`, `--radius`, …) plus `.btn-primary` / `.btn-secondary` classes in
the canvas and in every exported page. Sections use these, so a theme change restyles everything.

Fonts: 19 open-licence fonts (SIL Open Font License) ship inside the app and work offline;
8 of them also cover Greek. An exported page embeds only the font files its text needs.
To change the font list, edit `scripts/build-fonts.mjs` and run `npm run fonts`. Icons work the same way:
`scripts/build-icons.mjs` and `npm run icons`.

## Project files

A site is saved as one `.site` file (a zip: `project.json`, images in `assets/`, and a
`thumb.png` preview). Double-clicking a `.site` file opens it in Site Builder; if the app is
already running, the file opens in the existing window.

- **Save** (Ctrl+S), **Save As** (Ctrl+Shift+S), **Open** (Ctrl+O), **File → Open Recent**.
- The start screen lists recent sites with a preview.
- Unsaved work is copied every 30 seconds to the app's data folder
  (`~/.config/Site Builder/recovery/` on Linux). After a crash, the start screen offers to restore it.
- Closing the window with unsaved changes asks to save first.

## Try the Linux build

Built files land in `release/`:

- **AppImage** (no install): `release/site-builder-<version>-x86_64.AppImage`
  ```bash
  chmod +x release/site-builder-*.AppImage && ./release/site-builder-*.AppImage
  ```
  Arch needs `fuse2` for AppImages (`sudo pacman -S fuse2`).
  Ubuntu 24.04 needs `libfuse2t64` (`sudo apt install libfuse2t64`). To run it without installing anything:
  ```bash
  APPIMAGE_EXTRACT_AND_RUN=1 ./release/site-builder-<version>-x86_64.AppImage
  ```
  Where the system blocks unprivileged user namespaces (the Ubuntu 24.04 default), the AppImage starts without
  Electron's sandbox. It works, but with one less layer of protection, so be careful with `.site` files from
  people you do not trust.
- **pacman package** (adds a menu entry, icon and `.site` file type):
  ```bash
  sudo pacman -U release/site-builder-*-x64.pacman
  ```
  Remove with `sudo pacman -R site-builder`.

The app runs natively on Wayland (`--ozone-platform-hint=auto`) and falls back to X11.

## Development

With [Nix](https://nixos.org), `nix-shell` provides everything needed (Node, the pinned Electron with its
libraries, packaging tools). When updating Electron in `package.json`, update `shell.nix` as well.

```bash
npm install          # also downloads the Electron binary
npm run dev          # app with hot reload
npm run typecheck
npm test             # builds, then runs Playwright tests against Electron
npm run test:hidden  # the same, on a screen you never see (X11, needs xvfb-run): keep working meanwhile
npm run dist:linux   # AppImage + pacman package in release/
```

Tests start the app with its own data folder (`SITE_BUILDER_USER_DATA`) and a 1-second
autosave (`SITE_BUILDER_AUTOSAVE_SECONDS`), so they never touch your real recent files.
`prototype-v1/` is the first browser prototype, kept for reference.

Test the packaged app instead of the dev build:

```bash
APP_EXECUTABLE=release/linux-unpacked/site-builder npx playwright test
```

### Layout

- `src/main/` – Electron main process: window, native menus, dialogs, IPC.
- `src/preload/` – the only bridge to the OS (`window.platform`, see `src/shared/ipc.ts`).
- `src/renderer/src/` – React UI around a headless GrapesJS editor:
  `ui/` (shell, top bar, start screen), `panels/` (pages, layers, insert, design),
  `panels/design/` (Design panel), `editor/` (GrapesJS config, hooks, per-screen styles and undo in `styles.ts`), `library/` (sections, elements, icons, templates, and `runtime.ts`, the script for exported pages), `export/`,
  `project/` (open, save, autosave).
- `src/renderer/src/editor/shared.ts` – shared headers and footers (GrapesJS symbols); `canvasRuntime.ts` – interactive parts on the canvas.
- Class rules in `library/blocks.ts` are copied into saved projects. Do not change the rules of an existing class; add a new one.
- `src/renderer/src/theme/` – theme model, presets, CSS generation, fonts, editor binding (undo).
- `resources/fonts/` – bundled font files and their licences (generated).
- `src/main/siteFile.ts` – the `.site` format; `recovery.ts` – autosave and crash recovery;
  `recent.ts` – recent files; `projectIpc.ts` – file dialogs and handlers.
- `tests/` – Playwright Electron tests.

Security: `contextIsolation`, `sandbox`, no `nodeIntegration`, CSP in `src/renderer/index.html`,
navigation and new windows blocked, external links open in the default browser.

Dependency versions are pinned exactly. New versions should be at least two weeks old.

## Security checks on GitHub

- **Dependabot** (`.github/dependabot.yml`) opens pull requests for outdated packages every Monday. New versions wait two
  weeks; security fixes do not. With an Electron update, change `shell.nix` too.
- **CodeQL** (`.github/workflows/codeql.yml`) scans our own code on every push and once a week. Results are in the
  repository's *Security* tab. Do not also switch on CodeQL's "default setup" in the settings: the two exclude each other.
