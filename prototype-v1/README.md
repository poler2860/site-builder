# Site Builder

A visual website editor for people who do not write code. Build pages by dragging
sections, edit text and images directly, then download each page as **one HTML file**
with all CSS and JavaScript inside it, ready to upload to Canva.

## For the team (non-coders)

1. Open **`dist/Site Builder.html`** in Chrome, Edge or Firefox (double-click it).
   It works offline; that one file is the whole editor.
2. Build pages:
   - The **+** icon (top right) shows the blocks. Drag **Sections** onto the page.
   - Double-click text to edit it. Double-click an image to replace it.
   - The **paint brush** changes colours, fonts, sizes and spacing.
   - The screen icons (top left) switch to tablet and mobile. Changes made there apply only to that screen size.
   - **New page** adds a page. It copies the header and footer from the current page.
   - To link pages: select a link or button, click the **gear** icon, pick a page in **Go to page**.
3. Publish:
   - **Download page** saves the current page as one `.html` file. Upload it.
   - **All pages (.zip)** saves every page. Unzip it, then upload the files.
   - Keep the file names (`index.html`, `about-us.html`, …): links between pages use them.

### Saving your work

- Work is saved automatically **in this browser on this computer only**.
- Click **Save project** often to keep a backup `.json` file (for example in a shared drive).
- To continue on another computer, or to share with a teammate, use **Open project** with that file.
- Clearing browser data deletes the automatic save. The project file is your real backup.

### Good to know

- Big photos are shrunk automatically when you add them, so pages stay small.
- Pages use Google Fonts when you pick one of the fonts Inter, Poppins, Montserrat, Roboto, Open Sans, Lora or Playfair Display. Visitors' browsers load them from Google. Pick Arial, Georgia, Times New Roman, Courier New or System default for a page with no outside requests at all.
- Contact forms cannot send anything by themselves (no server). Select the form, open the gear panel, and set **Action** to a form service address (for example Formspree).
- **Import HTML** (hover the icons in the toolbar above the page to find it) replaces the current page with pasted HTML. A developer can use it to bring in pages converted from a design tool.

## For maintainers

- Source: `index.html`, `src/app.js` (editor setup, pages, export), `src/blocks.js` (ready-made sections), `src/app.css`.
- Libraries are in `vendor/` (GrapesJS 0.23.9 and plugins), so nothing loads from a CDN.
- After changing anything, rebuild the single file:

  ```bash
  python3 build.py
  ```

- To add a section block, add an entry to `SB_SECTION_BLOCKS` in `src/blocks.js` (HTML plus a `<style>` tag), then rebuild.
