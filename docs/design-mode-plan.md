# Design mode: plan

Status: **phases 0 to 5 done**. Their checks pass since 18 December 2026: phase 3's, the reference site's header from an empty page, and phase 4's, its area card photo placed by hand. Phase 6 (components): update 1 of 5 done. Milestone 6 is released as 0.6.0 and merged in. Try it with `SITE_BUILDER_DESIGN_MODE=1 npm run dev`. Branch: `canvas`. Written 16 December 2026 against version 0.5.0. "The reference site" is a real, finished site of the size this app is for, rebuilt as the test of each phase.

## Goal

A design-tool way to work on the same site: all screen sizes side by side on a large canvas, direct dragging and
resizing, drawing tools and shortcuts. The result is still a responsive web page exported as one HTML file.

**Done means:** the reference site's research page can be rebuilt from its design using only Design mode, without custom
CSS, and it exports correctly at 1440, 768 and 390 px.

### Not in this plan
Pen tool and vector editing, live collaboration, comments, prototyping links, importing designs from other tools.

## Principles

1. **One document, two ways to edit.** Simple mode stays as it is. Design mode edits the same pages and `.site` file.
2. **Real layout first.** Elements live in stacks and grids. Free positioning is a choice for single elements.
3. **What you see is what you export.** No Design mode data or markup ends up in the exported page.
4. **Simple mode never gets worse.** Its 50 tests must pass unchanged after every phase.

## What was tested

A throwaway page outside the project: GrapesJS 0.22.16 with the reference site's home page in three linked frames.

| Question | Result |
|---|---|
| Can one page show in three frames? | Yes, with the engine's `refFrame`. Each frame follows its own screen-size rules. |
| Do edits reach all frames? | Yes: text, styles, and typing in the phone frame. Mobile-only styles stay in the phone frame. |
| Is it fast enough? | Promising. Load 249 ms with one frame, 288 ms with three. 100 style changes across all frames: 48 ms in total. |
| Does the export stay single? | Yes, the page content comes out once. |
| Pan and zoom | Panning works. Zoom is far too coarse: one scroll step went from 30% to 90%. **Needs our own.** |
| Select in any frame | Works, and the engine knows which frame was clicked. The action toolbar still showed on the desktop frame. **Needs our own overlay.** |
| Shift+click | Selects everything in between, not one more item as in design tools. **Needs changing.** |
| Free dragging | Follows the mouse correctly at 50% zoom in "translate" mode. "Absolute" mode was not settled: the test reused an already moved element. It also wrote a fixed width and height. **Needs our own.** |
| Saving | The two extra frames were written to the project data. **Must be removed on save.** |

Not tested yet: several pages, sites much larger than the reference site, the app's own panels with three frames, undo across
frames, and switching modes without losing undo. Phase 0 covers these.

## Design

### Screen
- **Switch** in the top bar: *Simple | Design*. The app remembers the choice. New users start in Simple.
- **Canvas:** Desktop 1440, Tablet 768 and Mobile 390, each with its name above it. Tablet and Mobile can be hidden.
- **Toolbar** at the bottom: Select, Frame, Text, Image, Shape, Hand.
- **Left and right panels** stay: Pages, Layers, Insert; Design, Site styles.

### Which screen size am I changing?
The most important rule, because design tools have no equivalent:
- Clicking in a frame makes it the **active** one. It gets a coloured name, and the Design panel says which sizes change.
- Style changes follow today's rule: Desktop reaches all sizes, Tablet reaches Tablet and Mobile, Mobile only Mobile.
- Words, pictures, order, adding and deleting always apply to **all** sizes. "Hide on this size" covers the exceptions.

### Moving things
- **Inside a stack or grid:** dragging shows a line where the element will land. Letting go reorders it.
- **Free position:** a switch on the element. It is placed relative to its box and pinned left, right or centre, and top
  or bottom, so it behaves when the width changes. On smaller sizes it can return to the normal flow.
- Frames drawn with the tool are stacks from the start. `Shift+A` wraps the selection in a stack.

### Shortcuts
`V` select · `H` or `Space`+drag pan · `F` frame · `T` text · `R` rectangle · `O` ellipse · `Ctrl`+scroll zoom ·
`Shift+1` fit all · `Shift+2` fit selection · `Ctrl+D` duplicate · `Ctrl+G` group · `Shift+A` stack ·
arrow keys move in the order, or by 1 px (10 with `Shift`) when free. None act while typing.

## Technical approach

| Part | Approach |
|---|---|
| Frames | Main frame plus two `refFrame` frames, added without an undo step and removed from saved and recovery data. |
| Pan and zoom | Our own camera (`canvas/geometry.ts`), which drives the engine's zoom and position. |
| Overlay | One React layer above the canvas for outlines, handles, distances and guides. The engine's own is off in this mode. |
| Active size | `device` in `store/app.ts` follows the clicked frame, so `editor/styles.ts` and the Design panel keep working. |
| Writing styles | Always through `setStyles()`, which already gives per-size rules and one undo step per drag. |
| New code | `src/renderer/src/canvas/` (view, overlay, tools, drag, snap). Geometry is plain functions with their own tests. |

Existing code that assumes one frame and must change: `readStyles` and font loading in `editor/styles.ts`, the thumbnail in
`project/actions.ts`, zoom and fit in `EditorScreen.tsx` and `editorActions.ts`, `reveal` in `canvasRuntime.ts`,
computed values in the Design panel, and scrolling to an element from Layers.

**File format:** phases 0 to 5 need no new format. Free positions are ordinary styles. Milestone 6 links will raise the
format version on their own.

## Phases

Each phase ends with something to try, passing tests, and a decision to continue.

### Phase 0: prove it in the app (small)
Three frames inside the real app behind a hidden setting, with theme, fonts, Design panel, undo and save working.
**Continue only if:** the reference site pans and zooms smoothly; a change shows in all frames within 50 ms; undo takes one step; a
saved file has no extra frames; switching modes keeps undo. If one fails, stop and choose a fallback below.

**Result (16 December 2026): continue.**

| Condition | Measured |
|---|---|
| Smooth pan and zoom | The reference site, and a page five times as long: a new picture every 10 ms, 95% of the time within 10.1 ms |
| A change shows in all frames within 50 ms | 0.5 ms typical, 1.2 ms at most; 1.9 ms at most on the long page |
| One undo step | Yes, also after switching modes |
| No extra frames in saved files | Yes |
| Switching keeps undo | Yes; switching takes about half a second on the reference site |

Memory rises from about 605 to 660 MB with the reference site.

What we learned:
- The experimental infinite canvas is **not needed**. Frames are placed with CSS; pan and zoom are ours (`src/renderer/src/canvas/`).
- The engine keeps one "main" and one "current" frame. Both must point at the active frame, or dropping and measuring go wrong.
- Pages with parts as tall as the window (`vh`) get a 900 px frame that scrolls.
- Preview always shows one screen size, as in Simple mode.

### Phase 1: canvas and frames (medium)
Mode switch, frames with names, smooth pan and zoom, fit, active frame, hide frames, switch pages.
**Done when** a site can be viewed and edited with today's panels in all three frames.

**Result (16 December 2026): done.** Tests: `tests/frames.spec.ts`.
- Names above the frames choose the screen size and stay in sight while the page scrolls by.
- Tablet and Mobile can be hidden (eye on the name, or the zoom menu). Their button in the top bar shows them again.
- Zoom from 5% to 400% in even steps. `Shift+1` fits all, `Shift+2` fits the selection; neither acts while typing.
- The screen size buttons bring their frame into view. Part of the frames always stays on the screen.
- Each page keeps its own view while the site is open. The app remembers the mode and the hidden frames.

### Phase 2: select and resize (medium)
Own overlay, Shift+click, box select, resize handles, distances with `Alt`, duplicate, arrow keys.
**Done when** a drag is one undo step and works between 10% and 400% zoom.

**Result (16 December 2026): done.** Tests: `tests/select.spec.ts`. Reference site: a new picture every 10 ms while resizing.
- Outlines, handles and distances are drawn over the canvas (`canvas/overlay.ts`), equally thick at any zoom.
- The edge follows the mouse, also for centred elements. Edges that could not follow have no handle.
- Sizes stay real layout: dragging to the full width gives *Fill*, and a box with content gets a *least* height, so
  longer words on a phone still fit. `Shift` keeps the proportions (pictures always do at a corner), `Esc` cancels.
- `Shift`+click adds or removes one element. A box is dragged from beside the pages, or with `Shift` on a page.
- `Alt` shows distances, `Ctrl+D` duplicates (also in Simple mode), arrow keys move an element among its neighbours.
- The engine's small toolbar stays until phase 3 replaces its move button.

### Phase 3: tools and layout dragging (large)
Frame, Text, Image and Shape tools, drop line, moving between boxes, wrap in stack, group.
**Done when** the reference site's research header can be made from an empty page without custom CSS.

In four small updates:
1. **Toolbar with Select and Hand.** Done (17 December 2026), tests: `tests/tools.spec.ts`. The toolbar sits at the
   bottom of the canvas. `V` and `H` pick a tool from anywhere but never while typing; Space is the Hand tool for as
   long as it is held. With Hand, a drag anywhere moves the canvas and nothing gets selected. Design mode always
   starts with Select. The engine's small toolbar stays until update 2 can move elements.
2. **Drag to reorder.** Done (17 December 2026), tests: `tests/reorder.spec.ts`, rules in `canvas/reorder.ts`. Drag
   an element (after 5 screen pixels) and a line shows where it lands: between its neighbours in a stack, row or
   grid, or inside another box. The box it goes into gets a dashed outline, and the element fades in all three
   sizes. Neighbours of the same kind are solid, so dragging over them only changes the order (hold `Ctrl` to put it
   inside one); a box of another kind takes it in.
   Nothing goes inside text, shared headers and footers keep their own parts, and the engine's rules apply.
   Escape cancels, letting go in place changes nothing, and a move is one undo step. The engine's move button is
   hidden in Design mode; its other buttons stay (select parent, duplicate, delete) until there is a menu for them.
3. **Drawing tools.** Done (17 December 2026), tests: `tests/draw.spec.ts`, elements in `canvas/draw.ts`. Frame
   (`F`, a stack from the start), Text (`T`), Image, Rectangle (`R`) and Ellipse (`O`). Press in a page and drag:
   the element goes into the order where the press was (the same place a dragged element would land, but always
   inside the box drawn in), at the drawn size, never wider than its box. A click gives a usual size; Text then
   starts typing with its word selected, and a drawn width makes it wrap there. The new element is selected and the
   tool goes back to Select. Escape cancels a drawing, and puts the tool away. One undo step each.
4. **Wrap and group.** Done (17 December 2026), tests: `tests/wrap.spec.ts`, rules in `canvas/wrapRules.ts`.
   `Shift+A` wraps the selection in a stack that runs the way the elements already sit (side by side or under each
   other) with the gap measured between them. Cards side by side each keep about their width and go under each other
   when a phone is too narrow; other rows are centred across and keep each element's size. `Ctrl+G` groups: the group lays out its elements the way their old box did, read from
   each size's own frame, so nothing moves at any size (in a grid it takes as many columns as they did).
   `Ctrl+Shift+G` ungroups, in place. Also in the Edit menu. Only in Design mode, only elements of one box, not
   inside text or shared headers and footers. Each is one undo step, also when two come right after each other
   (`editor/undoStep.ts`; drag to reorder and drawing use it too).

**The check** (17 December 2026), on a copy of the reference site, with the tools and the panel only. What works: the bar
(Frame tool; across, centred, 32 gap, wrap, fill width, 88 high, 64 sides, background), the logo (Image tool, 40 ×
44, show all), the name and group name (Text tool, size, weight, colour), the brand (`Shift+A` twice), the menu
words (Text tool, 15 px medium, links to pages through the text toolbar), the languages, and the Contact button
(Insert, dragged into the bar). At desktop size it looks like the real header. The check found three problems,
fixed on its own branch:
- A row made with `Shift+A` from a logo and its name wrapped, stretched and shrank them. Now only elements that grew
  to share their row (cards) are made to share and wrap; any other row is centred across and keeps each element's
  own size.
- Dragging onto a box of another kind (a button onto a header) only changed the order next to it. Now only
  neighbours of the same kind (the same tag, type and classes, like cards) are solid; another box takes it in.
- Drawing on an empty page did nothing, as there was no element under the mouse. Now it goes on the page.

What is missing, as five more small updates before phase 3 is done:
5. **A line on one side.** Done (17 December 2026), tests: `tests/design.spec.ts`. Under Border and corners, Sides
   has four buttons, one for each side, shown once there is a line. A side turned on gets the same line, thickness
   and colour as the others; the last side turned off is the same as None. A new line goes all round. Each is one
   undo step.
6. **Hide on a screen size.** Done (17 December 2026), tests: `tests/visibility.spec.ts`. Show on, near the top of
   the panel, has a button for each screen size. Hidden is a class per size (`sb-hide-desktop`, `-tablet`, `-mobile`)
   with a rule in the site's CSS for that size's own width range, so the element keeps its layout on the other sizes
   and hiding on Tablet does not hide on Mobile. While editing a size it is hidden on, a note says so. One undo
   step each; the exported page hides it at the same widths.
7. **Links that look like the menu.** Done (17 December 2026), tests: `tests/link-look.spec.ts`, classes in
   `editor/linkLook.ts`. Text with links (and a box holding them) has Links under Text: Underlined, as before, or
   Plain: the text colour, no line, the main colour when pointed at. Set on a box (a menu), every link in it follows.
   A box that holds no links, buttons or forms has Link too: picking where it goes makes the whole box a link (an
   `a` that is still a box, its words keep their look), and Nothing makes it a box again. One undo step each.
8. **Push to the end.** Done (18 December 2026), tests: `tests/spacing-auto.spec.ts`. The Outside boxes take a
   number or `auto`, and show `auto` when it is set: it takes all the room left on that side, so `auto` on the left
   pushes the menu to the right end of the bar, and on both sides centres an element. Inside stays numbers only.
9. **A menu that folds.** Done (18 December 2026), tests: `tests/menu-element.spec.ts`. Insert > Elements > Menu: links
   in a row, only as wide as they need. On tablets and phones (992 pixels and less, like the Header sections) they
   fold into a menu button, which opens them as a panel under it, over what is below; near the left edge of the
   screen it opens to the right. Escape, a click elsewhere or a link closes it. While it is selected in the editor,
   the links show, to be edited.

**The check again** (18 December 2026), on a new copy of the reference site, with the tools, the panel and Insert only,
no custom CSS. The header has the same size as the real one at all three sizes (1440 × 88, 768 × 65, 390 × 65) and
looks the same on desktop: the bar with a line along the bottom, the brand as a link, the Menu with plain links
pushed to the right, the languages with the chosen one underlined, the outlined Contact button. On tablets and phones
the group name and Contact are hidden and the menu folds. It found three more things, fixed:
- Text drawn with the Text tool had the site's paragraph spacing (1em below); it now has none, as in a stack the gap
  keeps texts apart.
- `auto` typed in one Outside box went on all four sides while they were linked; it now goes on its own side only,
  and unlinks them.
- A background from a style class (a button's) showed as None, so None could not take it away. It now shows as a
  colour, as it looks, and None removes it.

Left over: on phones the real header has the menu button after the languages; here it comes before them, as the
order cannot change with the screen size. A later update: **order on a screen size** (for example "last on phones").

**Order on a screen size.** Done (18 December 2026), tests: `tests/item-order.spec.ts`. An element in a row, stack or
grid has Order, under Show on: First, Normal or Last, for the screen size being edited (CSS `order`). Last on Tablet
holds on phones too, unless Mobile has its own; Normal on a smaller size undoes a larger size's choice there.

### Phase 4: free position (medium)
Free switch, pins, snap guides, align and distribute, stacking order, return to flow on small sizes.
**Done when** the reference site's area card photo can be placed by hand and holds at all three sizes.

In five small updates:
1. **Free and pins.** Done (18 December 2026), tests: `tests/free-position.spec.ts`, rules in `canvas/freeRules.ts`.
   Position: In the flow, or Free. Free keeps it exactly where it was (absolute, in its box, which becomes relative),
   with its width, never wider than its box; its neighbours close up. Pin across (left, centre, right) and down (top,
   centre, bottom), each with its distance; changing a pin does not move it. Centred uses both sides and auto margins,
   not translate (hover effects use that). Written for the screen size being edited, so In the flow on Mobile puts it
   back in the layout on phones only. Sections stay in the page's flow. One undo step each.
2. **Moving by hand.** Done (18 December 2026), tests: `tests/free-position.spec.ts`, in `canvas/freeMove.ts`.
   Dragging a free element moves it instead of reordering it: its distances from its pins follow the mouse (pinned
   right, moving right makes the distance smaller), on the screen size of the frame it is dragged in. One undo step;
   Escape puts it back. The arrow keys move it 1 pixel (10 with `Shift`) instead of in the order; quick presses are
   one undo step. Seen while testing: pinned right at a desktop distance, it can leave a phone's narrow box, which is
   what update 5 warns about.
3. **Snap guides.** Done (18 December 2026), tests: `tests/free-position.spec.ts`, rules in `canvas/snap.ts`.
   While a free element is dragged, its edges and centre catch on its box (the edges of its padding area and of its
   content, and the centre) and on the elements next to it, within 6 screen pixels at any zoom; the nearest line wins
   on each axis. Red lines show every line it sits on, from it to what it caught on. Ctrl (pressed once the drag has
   started: Ctrl at the press selects) lets it go anywhere. What is under the mouse is not outlined meanwhile.
4. **Align, distribute and stacking order.** Done (18 December 2026), tests: `tests/free-arrange.spec.ts`, rules in
   `canvas/align.ts`. A free element's Position section has Align: six buttons (left, centres across, right, top,
   middles, bottom) that line it up in its box, or, with several free elements of one box selected, with each other;
   and Even gaps across and down for three or more (the outer ones stay). Stacking: Back, Normal or Front; Front goes
   over the neighbours already in front, Back under the other elements of its box, which gets `isolation: isolate`
   so the element stays above the box's background. `Ctrl+]` and `Ctrl+[` step it, by key position (any keyboard
   layout). One undo step each. Order is hidden for a free element: it has no place in the order.
5. **Off the page.** Done (18 December 2026), tests: `tests/free-warning.spec.ts`. At the top of Position, a warning
   lists the screen sizes where a free element is off the page (visitors cannot see all of it), cut off by its box,
   or only sticks out of it; for Tablet and Mobile where part of it is lost, "In the flow on …" puts it back in the
   layout there. In Design mode every frame is checked (the main frame is Desktop). It looks again a moment after
   drawing, as the frames apply an undo a little later. Then the check.

**The check passes (18 December 2026).** In a copy of the reference site, the area card photo lost its placement
(it sat in the card's layout). Placed by hand: selected from Layers (the card's link covers it), Free, pinned right and
bottom at 0; on Tablet, In the flow and Order First. Its place and size match the real card at all three sizes, to the
pixel, with no warnings. It found two things, both fixed:
- Free wrote the element's width even when the width was its own (the photo's style: 208 on Desktop, full width on
  smaller sizes), which then held on every size. Now the width is written only when taking it out of the layout
  would change it (a card stretched by its grid).
- In the flow on a smaller size wrote `static`, so a layer placed inside the photo covered the whole card. Now it
  writes `relative` with the distances set to `auto`: in the layout, still holding what is placed inside it.
Known limit: Free sets the side margins to 0 (or auto when centred), and In the flow on a smaller size keeps that.

### Phase 5: layers (small)
Rename, lock, drag to reorder, show the hovered element on the canvas, hide per size.

In four small updates:
1. **Hover and rename.** Done (18 December 2026), tests: `tests/layers.spec.ts`. Hovering a row outlines the element
   on the canvas in every frame that shows it, with its name in the frame being edited. Double-click a name to rename
   it (Enter or leaving the field keeps it, Escape does not, empty goes back to the usual name); one undo step; keys
   typed there do not reach the canvas. Double-clicking elsewhere on the row still shows the element.
2. **Lock.** Done (18 December 2026), tests: `tests/layers.spec.ts`, in `editor/lock.ts`. A lock button on each
   row (shown all the time while locked). Locked, clicks on the canvas go through it to what is under it, in every
   frame, and the same for what it holds; box selection skips it. Its row still selects it, to change it in the
   panel: then it has no handles and the arrow keys leave it. Saved with the site; the exported page is the same.
   One undo step (undo also brings back the selection of the time, as the engine does).
3. **Drag to reorder.** Done (18 December 2026), tests: `tests/layers.spec.ts`, rules in `panels/treeDrop.ts`.
   Press a row and move: over a row that can hold it, its top quarter is before, its bottom quarter after and the
   middle inside (a highlighted row); over one that cannot, the top half before and the bottom half after (a line).
   Below an open row, after means first inside it. The canvas's rules decide what may go where (nothing into itself,
   shared headers and footers stay apart). One undo step; Escape cancels; the dragged element is selected after.
4. **Hide per size.** Done (18 December 2026), tests: `tests/layers.spec.ts`. The eye hides the element on the screen
   size being edited, with the same classes as Show on (saved and exported; copies of a shared header or footer too),
   instead of only in the editor. A row hidden there is dimmed and its eye shows all the time; the eye and Show on in
   the Design panel always agree. One undo step.

### Phase 6: components (large)
Reusable pieces with linked copies and own words per copy, built on the symbols behind shared headers.

**What we know (spike, 18 December 2026).** The engine's symbols do most of it. A card made into a component, with
three linked copies: words changed in one copy reach the others; a part of a copy marked as its own (the engine's
"symbol override" for `components`) keeps its words while the others change, also when typed on the canvas; a part
added to any copy reaches all of them, including the one with its own words; undo takes a change back from all
copies at once; the marks survive saving and reopening. Styles belong to element IDs, so `styles.ts` writes every
style to each linked copy (as for shared headers and footers today); every style change in the app goes through it.

**How it works for the person using it.**
- Any element except a whole section can become a component: "Make a component", with a name. It stays where it is,
  as the first copy. Headers and footers stay as they are (shared on every page of a language).
- Insert has a Components list: placing one adds a linked copy. A copy is marked in Layers and on the selection card
  ("Component: Card, 3 copies").
- Structure and styles are the same in every copy: change one copy, all follow.
- Words and pictures are each copy's own, as people expect when they fill in a row of cards. A part can be set to
  "Same in every copy" (and back), and "Use in every copy" sends this copy's words to all of them.
- A style can be set as "Only this copy" (the area cards' top line colours). Such a style is kept on that copy; the
  others still follow each other.
- "Unlink this copy" makes it an ordinary element. Removing a component from the list unlinks all its copies.

**Rules.** A component does not hold another component, yet. Copies on a translated page get their own component
per language, as shared headers do. The exported page is plain HTML, as now. Each action is one undo step.

**In small updates**, each with its own tests:
1. **Make a component and place copies.** Done (18 December 2026), tests: `tests/components.spec.ts`, in
   `editor/components.ts`. "Make a component" in the Design panel (not for a whole section, what is part of one or of
   a shared header or footer, or what holds one; the button says why), with a name; one undo step. Insert has a
   Components tab: a preview with its styles and the number of copies; a click places a copy as Elements are placed,
   after the copy when the selection is inside one. Copies have their own icon and colour in Layers, and the
   selection card says "Component, 3 copies". Copies are plain HTML in the exported page. Dragging from the list is
   for later; for now a click places it. Words are still shared until update 2.
2. **Own words and pictures.** Per copy by default; Same in every copy; Use in every copy.
3. **Own styles.** "Only this copy" per style: `styles.ts` skips copies that keep that style as their own (a list
   saved on the element), and Reset puts it back in step.
4. **Unlink and manage.** Unlink a copy; rename and remove a component; components on other pages and languages.
5. **The check:** the reference site's three area cards rebuilt as one component with three copies (own words,
   photo and top line colour each), matching the real ones at all three sizes, with no custom CSS.

### Phase 7: release (medium)
Full reference site test, help and README, old files, Linux packages. Ships as **beta** in 0.7.0.

## Risks

| Risk | What we do |
|---|---|
| We use some inner parts of GrapesJS (main frame, view list) | Version is pinned; `canvas.spec.ts` covers each use. |
| Very large pages slow down with three frames | Measured in phase 0. Fallback: only the active frame is live, the others refresh after an edit. |
| Switching modes loses undo | Tested in phase 0. Fallback: show the mode on one editor and only change the view. |
| People change the wrong size by accident | Active frame marking, the panel note, and "Reset" as today. |
| Free positions break on phones | Pins, return to flow, and a warning when something leaves the page. |
| Tall frames distort heights based on the window (`vh`) | No library section uses them. Custom CSS may; checked in phase 0. |
| The branch drifts from `master` | Merge `master` in after every milestone 6 step. Phases 0 to 2 can merge back early, switched off. |

## Order with milestone 6

Milestone 6 continues on `master`; both modes need links, pages and export. Suggested order:

1. Phase 0 here, to know early whether this works.
2. Milestone 6 step 1 (links) on `master`, then merge it here.
3. Phases 1 and 2 here, then the rest of milestone 6 (release 0.6.0).
4. Phases 3 to 7 (release 0.7.0).

## Testing

- All Simple mode tests stay and run unchanged.
- New `canvas.spec.ts`: frames, active size, zoom, drag, resize, undo, each at 50% and 100% zoom.
- Round trip: open, edit in Design mode, save, reopen in Simple mode, export. No leftovers.
- Speed check on the reference site and on a page five times as long.

## Decisions

| # | Question | Decision |
|---|---|---|
| 1 | Real layout with optional free position, or free drawing everywhere? | Real layout (agreed 16 December 2026) |
| 2 | Separate Design mode, or replace today's editor? | Separate mode (agreed 16 December 2026) |
| 3 | Phase 0 before milestone 6 links? | Yes (agreed 16 December 2026) |
| 4 | Components in 0.7.0, or later? | In 0.7.0 (agreed 18 December 2026) |
| 5 | Words in a copy of a component: its own, or the same in every copy? | Its own by default; headers and footers stay the same everywhere (agreed 18 December 2026) |
