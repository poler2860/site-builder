# Site Builder

Desktop visual website editor (Electron) for non-coders. Pages are built from sections,
and each page exports as **one self-contained HTML file** (all CSS and JS inside), ready
to upload to Canva.

Status: **milestone 3** (site styles). Next: design panel (4), library (5),
pages + export (6), polish (7), then Windows and macOS builds.

## Site styles

The **Site styles** tab (right panel) sets the look of the whole site: 10 ready-made themes,
8 colours, heading and body fonts, text sizes (desktop and mobile), corners, shadows, section
spacing, content width and button styles. Changes show at once and can be undone (Ctrl+Z).

The theme is saved in the `.site` file and becomes CSS variables (`--color-primary`,
`--font-heading`, `--fs-h1`, `--radius`, …) plus `.btn-primary` / `.btn-secondary` classes in
the canvas and in every exported page. Sections use these, so a theme change restyles everything.

Fonts: 19 open-licence fonts (SIL Open Font License) ship inside the app and work offline;
8 of them also cover Greek. An exported page embeds only the font files its text needs.
To change the font list, edit `scripts/build-fonts.mjs` and run `npm run fonts`.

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
- **pacman package** (adds a menu entry, icon and `.site` file type):
  ```bash
  sudo pacman -U release/site-builder-*-x64.pacman
  ```
  Remove with `sudo pacman -R site-builder`.

The app runs natively on Wayland (`--ozone-platform-hint=auto`) and falls back to X11.

## Development

```bash
npm install          # also downloads the Electron binary
npm run dev          # app with hot reload
npm run typecheck
npm test             # builds, then runs Playwright tests against Electron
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
  `editor/` (GrapesJS config and hooks), `library/` (sections, templates), `export/`,
  `project/` (open, save, autosave).
- `src/renderer/src/theme/` – theme model, presets, CSS generation, fonts, editor binding (undo).
- `resources/fonts/` – bundled font files and their licences (generated).
- `src/main/siteFile.ts` – the `.site` format; `recovery.ts` – autosave and crash recovery;
  `recent.ts` – recent files; `projectIpc.ts` – file dialogs and handlers.
- `tests/` – Playwright Electron tests.

Security: `contextIsolation`, `sandbox`, no `nodeIntegration`, CSP in `src/renderer/index.html`,
navigation and new windows blocked, external links open in the default browser.

Dependency versions are pinned exactly. New versions should be at least two weeks old.
