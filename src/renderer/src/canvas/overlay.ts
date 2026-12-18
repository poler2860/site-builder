// Design mode: outlines, handles, distances and box selection, drawn over the canvas instead of inside the pages.
//
// Everything is placed in screen pixels from the camera and the real position of the elements, so it looks the same
// at any zoom. It is drawn again for half a second after something happens, which also follows animations.

import type { Component, Editor, Frame } from 'grapesjs';
import { isTyping } from '../editor/flush';
import { describe } from '../editor/names';
import { STYLE_EVENT, endStyleDrag, setStyles, startStyleDrag } from '../editor/styles';
import { useApp } from '../store/app';
import { moveInOrder, type Arrow } from './arrange';
import { CANVAS_EVENT, getCamera, shownFrames } from './designMode';
import { activeFrame, frameDevice } from './frames';
import { boxBetween, distances, encloses, frameX, overlap, type Box, type Point } from './geometry';
import { canResize, handlesFor, measureEdges, startResize, type Handle } from './resize';
import { componentAt, findDrop, type Drop } from './reorder';
import { drawnElement, isDrawTool, type DrawTool } from './draw';
import { flushEdits } from '../editor/flush';
import { asOneStep } from '../editor/undoStep';
import { isLocked } from '../editor/lock';
import { boxOf, freeMover, isFree, layerIn, setLayer, snapLinesFor } from './freeMove';
import { stepLayer } from './align';
import { snapMove, type Guide, type Lines } from './snap';

const HANDLES: Handle[] = ['n', 'e', 's', 'w', 'nw', 'ne', 'sw', 'se']; // corners last: on top

const docOf = (f: Frame) => f.view?.getWindow()?.document as Document | undefined;

/** Where an element of a frame is on the canvas area, in screen pixels. */
function screenBox(f: Frame, el: HTMLElement): Box {
  const { zoom, x, y } = getCamera();
  const r = el.getBoundingClientRect();
  return { x: (frameX(frameDevice(f), shownFrames()) + r.left) * zoom + x, y: r.top * zoom + y, width: r.width * zoom, height: r.height * zoom };
}

export function attachOverlay(editor: Editor, area: HTMLElement, layer: HTMLElement) {
  const em = editor.getModel();
  const offs: (() => void)[] = [];
  const listen = (target: EventTarget, type: string, fn: (e: never) => void, options: AddEventListenerOptions = {}) => {
    target.addEventListener(type, fn as EventListener, options);
    const off = () => target.removeEventListener(type, fn as EventListener, options);
    offs.push(off);
    return off;
  };
  const div = (className: string) => {
    const el = document.createElement('div');
    el.className = className;
    return el;
  };
  const place = (el: HTMLElement, b: Box) => {
    el.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px`;
  };

  const marks = div('ov-marks');
  const frameOfHandles = div('ov-handles');
  const handles = new Map(HANDLES.map((h) => {
    const el = div(`ov-handle ov-${h}`);
    el.dataset['handle'] = h;
    frameOfHandles.append(el);
    return [h, el] as const;
  }));
  layer.replaceChildren(marks, frameOfHandles);

  let altKey = false;
  let resizing = false;
  /** An element being dragged to another place, and where it would land. */
  let moving: { comp: Component; frame: Frame; drop: Drop | null } | null = null;
  /** An element being drawn: where it goes, and the box drawn so far (page pixels), if big enough to count. */
  let drawing: { frame: Frame; drop: Drop | null; box: Box | null } | null = null;
  let selectBox: Box | null = null;
  /** Snap guides of a free element being dragged, in its frame's pixels. */
  let guides: { frame: Frame; lines: Guide[] } | null = null;

  // ---- Drawing ---------------------------------------------------------------

  let used = 0;
  /** The next element of the drawing. The ones from the last time are used again. */
  const mark = (className: string, at: Box | Point, text = '') => {
    const el = (marks.children[used] as HTMLElement | undefined) ?? marks.appendChild(div(''));
    used++;
    if (el.className !== className) el.className = className;
    if (el.textContent !== text) el.textContent = text;
    if ('width' in at) place(el, at);
    else el.style.cssText = `left:${at.x}px;top:${at.y}px`;
  };

  let edgesKey = '';
  let offered: Handle[] = [];
  /** Which handles make sense; measured again only when the element or its size changed. */
  const handlesOf = (comp: Component, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const key = [comp.cid, useApp.getState().device, r.width, r.height, r.left, el.parentElement?.clientWidth].join('|');
    if (key !== edgesKey && !resizing) {
      edgesKey = key;
      offered = handlesFor(measureEdges(el, 'width'), measureEdges(el, 'height'));
    }
    return offered;
  };

  /** A box in a frame's own coordinates, on the screen. */
  const frameToScreen = (f: Frame, b: Box): Box => {
    const { zoom, x, y } = getCamera();
    return { x: (frameX(frameDevice(f), shownFrames()) + b.x) * zoom + x, y: b.y * zoom + y, width: b.width * zoom, height: b.height * zoom };
  };

  const drawDistances = (f: Frame, selected: Component, hovered: Component | undefined) => {
    const other = hovered && hovered !== selected ? hovered : selected.parent();
    const a = selected.getEl(f) as HTMLElement | undefined;
    const b = other?.getEl(f) as HTMLElement | undefined;
    if (!a || !b) return;
    const [from, to] = [screenBox(f, a), screenBox(f, b)];
    const { zoom } = getCamera();
    mark('ov-outline ov-measured', to);
    for (const d of distances(from, to)) {
      mark(`ov-distance ${d.height ? 'down' : 'across'}`, d);
      mark('ov-number', { x: d.x + d.width / 2, y: d.y + d.height / 2 }, String(Math.round((d.width + d.height) / zoom)));
    }
  };

  const draw = () => {
    used = 0;
    const active = activeFrame(editor);
    const frames = editor.Canvas.getFrames();
    const all = editor.getSelectedAll();
    const typing = isTyping(editor);
    for (const f of frames) {
      for (const c of all) {
        const el = c.getEl(f) as HTMLElement | undefined;
        if (!el?.isConnected) continue;
        const box = screenBox(f, el);
        if (box.width + box.height) mark(`ov-outline ${f === active ? 'ov-selected' : 'ov-echo'}`, box);
      }
    }
    const hovered = em.get('componentHovered') as Component | undefined;
    const under = em.getCurrentFrame()?.model as Frame | undefined;
    // Hovered on the canvas: in the frame under the mouse. From elsewhere (a Layers row): in every frame showing it.
    const fromOutside = !area.matches(':hover');
    if (hovered && (under || fromOutside) && !typing && !resizing && !moving && !guides && !drawing && !selectBox && !all.includes(hovered) && hovered.get('type') !== 'wrapper') {
      for (const f of fromOutside ? frames : [under!]) {
        const el = hovered.getEl(f) as HTMLElement | undefined;
        if (!el?.isConnected || !el.getClientRects().length) continue;
        const box = screenBox(f, el);
        mark('ov-outline ov-hovered', box);
        if (f === (fromOutside ? active : under)) mark('ov-name', { x: box.x, y: box.y }, describe(hovered).name);
      }
    }
    const one = all.length === 1 ? all[0] : undefined;
    const el = one && active && (one.getEl(active) as HTMLElement | undefined);
    let shown: Handle[] = [];
    if (drawing) {
      const { frame, drop, box } = drawing;
      const target = drop && (drop.parent.views ?? []).map((v) => v.el as HTMLElement).find((e) => e?.ownerDocument === docOf(frame));
      if (drop && target) {
        if (drop.parent.get('type') !== 'wrapper') mark('ov-outline ov-target', screenBox(frame, target));
        mark('ov-dropline', frameToScreen(frame, drop.line));
      }
      if (box) {
        const b = frameToScreen(frame, box);
        mark('ov-box', b);
        mark('ov-size', { x: b.x + b.width / 2, y: b.y + b.height }, `${Math.round(box.width)} × ${Math.round(box.height)}`);
      }
    } else if (guides) {
      for (const g of guides.lines) {
        const b = frameToScreen(guides.frame, g);
        mark('ov-guide', { ...b, width: Math.max(1, b.width), height: Math.max(1, b.height) });
      }
    } else if (moving) {
      const { frame, drop } = moving;
      const target = drop && !drop.same ? (drop.parent.views ?? []).map((v) => v.el as HTMLElement).find((e) => e?.ownerDocument === docOf(frame)) : undefined;
      if (drop && target) {
        mark('ov-outline ov-target', screenBox(frame, target));
        mark('ov-dropline', frameToScreen(frame, drop.line));
      }
    } else if (one && el?.isConnected && one.get('type') !== 'wrapper') {
      const box = screenBox(active!, el);
      const { zoom } = getCamera();
      if (altKey && !resizing) drawDistances(active!, one, under === active ? hovered : undefined);
      else if (!typing) {
        mark('ov-size', { x: box.x + box.width / 2, y: box.y + box.height }, `${Math.round(box.width / zoom)} × ${Math.round(box.height / zoom)}`);
      }
      if (!typing && canResize(one) && !isLocked(one) && !isDrawTool(useApp.getState().tool)) { // a drawing tool draws, also over handles
        shown = handlesOf(one, el);
        // Too small for eight handles: keep one.
        if (!resizing && Math.min(box.width, box.height) < 20) shown = shown.filter((h) => (box.width >= 20 && h === 'e') || (box.height >= 20 && h === 's') || h === 'se');
        place(frameOfHandles, box);
      }
    }
    for (const [h, handle] of handles) handle.hidden = !shown.includes(h);
    if (selectBox) {
      const { hits, frame } = inside(selectBox);
      for (const c of hits) mark('ov-outline ov-selected', screenBox(frame!, c.getEl(frame) as HTMLElement));
      mark('ov-box', selectBox);
    }
    while (marks.children.length > used) marks.lastChild!.remove();
  };

  let until = 0;
  let request = 0;
  const tick = () => {
    draw();
    request = performance.now() < until ? requestAnimationFrame(tick) : 0;
  };
  const poke = () => {
    until = performance.now() + 500;
    request ||= requestAnimationFrame(tick);
  };

  // ---- Resizing --------------------------------------------------------------

  const toArea = (e: PointerEvent): Point => {
    const at = area.getBoundingClientRect();
    return { x: e.clientX - at.left, y: e.clientY - at.top };
  };
  const toWorld = (p: Point): Point => {
    const { zoom, x, y } = getCamera();
    return { x: (p.x - x) / zoom, y: (p.y - y) / zoom };
  };

  listen(frameOfHandles, 'pointerdown', (e: PointerEvent) => {
    const handle = (e.target as HTMLElement).dataset['handle'] as Handle | undefined;
    const comp = editor.getSelected();
    if (!handle || !comp || e.button !== 0 || area.hasAttribute('data-pan')) return;
    e.preventDefault();
    e.stopPropagation();
    const grip = e.target as HTMLElement;
    grip.setPointerCapture(e.pointerId);
    startStyleDrag();
    const start = toWorld(toArea(e));
    const apply = startResize(editor, comp, useApp.getState().device, handle);
    resizing = true;
    area.toggleAttribute('data-resizing', true);
    let last: PointerEvent | null = null;
    let waiting = 0;
    const step = () => {
      waiting = 0;
      if (!last) return;
      const now = toWorld(toArea(last));
      apply(now.x - start.x, now.y - start.y, { proportional: last.shiftKey, snapTo: 5 / getCamera().zoom });
      last = null;
      poke();
    };
    const finish = (cancel: boolean) => {
      mine.forEach((off) => off());
      cancelAnimationFrame(waiting);
      if (!cancel) step(); // the last movement may not have been shown yet
      resizing = false;
      edgesKey = '';
      area.toggleAttribute('data-resizing', false);
      endStyleDrag(cancel);
      editor.refresh(); // the engine's toolbar follows
      poke();
    };
    const mine = [
      listen(grip, 'pointermove', (m: PointerEvent) => {
        last = m;
        waiting ||= requestAnimationFrame(step);
      }),
      listen(grip, 'pointerup', (u: PointerEvent) => {
        last = u; // where the mouse was let go is where the edge ends, even if the last moves were not seen
        finish(false);
      }),
      listen(grip, 'pointercancel', () => finish(true)),
      listen(window, 'keydown', (k: KeyboardEvent) => {
        if (k.key !== 'Escape') return;
        k.stopImmediatePropagation();
        finish(true);
      }, { capture: true }),
    ];
  });

  // ---- Selecting -------------------------------------------------------------

  /** The outermost elements that lie completely inside a box, in the frame it covers most. */
  function inside(box: Box): { frame?: Frame; hits: Component[] } {
    let frame: Frame | undefined;
    let most = 0;
    for (const f of editor.Canvas.getFrames()) {
      const body = docOf(f)?.documentElement;
      const shared = body ? overlap(box, screenBox(f, body)) : 0;
      if (shared > most) [frame, most] = [f, shared];
    }
    const hits: Component[] = [];
    const look = (c: Component) => {
      const el = c.getEl(frame) as HTMLElement | undefined;
      if (!el?.getBoundingClientRect || c.get('type') === 'textnode' || c.get('locked') === true) return; // locked: not picked, nor what it holds
      const b = screenBox(frame!, el);
      if (!(b.width * b.height)) return;
      if (c.get('selectable') && encloses(box, b)) hits.push(c);
      else if (overlap(box, b)) c.components().forEach(look);
    };
    if (frame) editor.getWrapper()?.components().forEach(look);
    return { frame, hits };
  }

  /** Follow the mouse from a press; `target` gets its events, `toPoint` gives their place on the canvas area. */
  const startBox = (e: PointerEvent, target: EventTarget, toPoint: (e: PointerEvent) => Point, done: (moved: boolean) => void) => {
    const start = toWorld(toPoint(e));
    const from = toPoint(e);
    const add = e.shiftKey;
    let moved = false;
    const finish = (cancel: boolean) => {
      mine.forEach((off) => off());
      const box = selectBox;
      selectBox = null;
      if (moved && box && !cancel) {
        const { frame, hits } = inside(box);
        if (frame && hits.length) useApp.getState().setDevice(frameDevice(frame));
        editor.select(add ? [...new Set([...editor.getSelectedAll(), ...hits])] : hits);
      }
      poke();
      done(moved);
    };
    const mine = [
      listen(target, 'pointermove', (m: PointerEvent) => {
        if (!m.isTrusted) return;
        const now = toPoint(m);
        moved ||= Math.hypot(now.x - from.x, now.y - from.y) > 4;
        if (!moved) return;
        const { zoom, x, y } = getCamera();
        selectBox = boxBetween({ x: start.x * zoom + x, y: start.y * zoom + y }, now);
        poke();
      }, { capture: true }),
      listen(target, 'pointerup', (u: PointerEvent) => u.isTrusted && finish(false), { capture: true }),
      listen(target, 'pointercancel', () => finish(true), { capture: true }),
    ];
  };

  // ---- Moving in the order ---------------------------------------------------

  /** A press on an element of a page: after a few pixels of movement it is dragged to another place. */
  const startMove = (e: PointerEvent, f: Frame, doc: Document) => {
    const hit = componentAt(e.target);
    const chosen = editor.getSelectedAll().find((c) => hit && (c === hit || hit.parents().includes(c)));
    const comp = chosen ?? hit;
    if (!comp || comp.get('type') === 'wrapper' || !comp.parent() || comp.get('draggable') === false) return;
    const from = { x: e.clientX, y: e.clientY };
    const grip = e.target as Element;
    let started = false;
    const dimmed: HTMLElement[] = [];
    // A free element is moved by hand instead: its distances follow the mouse, on this screen size.
    let free: ((dx: number, dy: number) => Record<string, string>) | null = null;
    let snapFrom: { box: Box; lines: Lines } | null = null;
    const finish = (cancel: boolean) => {
      mine.forEach((off) => off());
      if (!started) return;
      if (free) {
        free = null;
        guides = null;
        endStyleDrag(cancel); // one undo step; Escape puts it back
        doc.documentElement.classList.remove('sb-moving');
        area.removeAttribute('data-moving');
        const click = listen(doc, 'click', (c: MouseEvent) => { c.preventDefault(); c.stopImmediatePropagation(); }, { capture: true });
        setTimeout(click);
        poke();
        return;
      }
      const drop = moving?.drop;
      moving = null;
      dimmed.forEach((el) => el.classList.remove('sb-dragging'));
      doc.documentElement.classList.remove('sb-moving');
      area.removeAttribute('data-moving');
      if (!cancel && drop && !drop.same) {
        flushEdits();
        asOneStep(editor, () => comp.move(drop.parent, { at: drop.index }));
        editor.select(comp);
      }
      // Letting go must not select what is under the mouse.
      const click = listen(doc, 'click', (c: MouseEvent) => { c.preventDefault(); c.stopImmediatePropagation(); }, { capture: true });
      setTimeout(click);
      poke();
    };
    const mine = [
      listen(doc, 'pointermove', (m: PointerEvent) => {
        if (m.pointerId !== e.pointerId) return;
        if (!started) {
          if (Math.hypot(m.clientX - from.x, m.clientY - from.y) * getCamera().zoom < 5 || isTyping(editor)) return;
          started = true;
          if (!editor.getSelectedAll().includes(comp)) editor.select(comp);
          useApp.getState().setDevice(frameDevice(f));
          doc.getSelection()?.removeAllRanges();
          doc.documentElement.classList.add('sb-moving');
          area.toggleAttribute('data-moving', true);
          (grip as HTMLElement).setPointerCapture?.(e.pointerId);
          if (isFree(comp, f)) {
            flushEdits();
            free = freeMover(editor, comp, frameDevice(f));
            const el = comp.getEl(f) as HTMLElement;
            snapFrom = { box: boxOf(el), lines: snapLinesFor(el) };
            startStyleDrag();
          }
        }
        if (free) {
          m.preventDefault();
          // Edges and centres catch on its box and its neighbours within 6 screen pixels; Ctrl lets it go anywhere.
          const [dx, dy] = [m.clientX - from.x, m.clientY - from.y];
          const at = snapFrom && !(m.ctrlKey || m.metaKey) ? snapMove(snapFrom.box, dx, dy, snapFrom.lines, 6 / getCamera().zoom) : { dx, dy, guides: [] };
          guides = { frame: f, lines: at.guides };
          setStyles(editor, comp, frameDevice(f), free(at.dx, at.dy));
          poke();
          return;
        }
        if (!moving) {
          for (const fr of editor.Canvas.getFrames()) {
            const el = comp.getEl(fr) as HTMLElement | undefined;
            if (el) dimmed.push(el), el.classList.add('sb-dragging');
          }
          moving = { comp, frame: f, drop: null };
        }
        m.preventDefault();
        moving!.drop = findDrop(editor, doc, comp, { x: m.clientX, y: m.clientY }, 1 / getCamera().zoom, m.ctrlKey || m.metaKey);
        poke();
      }, { capture: true }),
      listen(doc, 'pointerup', (u: PointerEvent) => u.pointerId === e.pointerId && finish(false), { capture: true }),
      listen(doc, 'pointercancel', () => finish(true), { capture: true }),
      listen(doc, 'keydown', (k: KeyboardEvent) => k.key === 'Escape' && started && (k.stopImmediatePropagation(), finish(true)), { capture: true }),
      listen(window, 'keydown', (k: KeyboardEvent) => k.key === 'Escape' && started && (k.stopImmediatePropagation(), finish(true)), { capture: true }),
    ];
  };

  // ---- Drawing ---------------------------------------------------------------

  /** Press on a page with a drawing tool: drag out the size, or click for the usual one. */
  const startDraw = (e: PointerEvent, f: Frame, doc: Document, tool: DrawTool) => {
    // The engine would select what is under the mouse, or start typing in it.
    e.preventDefault();
    e.stopImmediatePropagation();
    const from = { x: e.clientX, y: e.clientY };
    const px = 1 / getCamera().zoom;
    drawing = { frame: f, drop: findDrop(editor, doc, drawnElement(tool, null), from, px, false, 0), box: null };
    useApp.getState().setDevice(frameDevice(f));
    doc.documentElement.setPointerCapture?.(e.pointerId);
    const swallow = (m: Event) => {
      m.preventDefault();
      m.stopImmediatePropagation();
    };
    const finish = (cancel: boolean, at?: PointerEvent) => {
      mine.forEach((off) => off());
      if (at) track(at);
      const done = drawing;
      drawing = null;
      // The click that ends the press must not select what is under the mouse.
      setTimeout(listen(doc, 'click', swallow, { capture: true }));
      poke();
      if (cancel || !done?.drop) return;
      flushEdits();
      const { parent, index } = done.drop;
      const made = asOneStep(editor, () => [parent.components().add(drawnElement(tool, done.box), { at: index }) as unknown as Component | Component[]].flat()[0]);
      if (!made) return;
      editor.select(made);
      useApp.getState().setTool('select'); // one element at a time, as in other design tools
      if (tool === 'text') startTyping(made, f);
    };
    const track = (m: PointerEvent) => {
      const big = Math.hypot(m.clientX - from.x, m.clientY - from.y) / px >= 5; // screen pixels
      drawing!.box = big ? boxBetween(from, { x: m.clientX, y: m.clientY }) : null;
      poke();
    };
    const mine = [
      listen(doc, 'pointermove', (m: PointerEvent) => m.pointerId === e.pointerId && (m.preventDefault(), track(m)), { capture: true }),
      listen(doc, 'pointerup', (u: PointerEvent) => u.pointerId === e.pointerId && finish(false, u), { capture: true }),
      listen(doc, 'pointercancel', () => finish(true), { capture: true }),
      listen(doc, 'mousedown', swallow, { capture: true }),
      listen(doc, 'mouseup', swallow, { capture: true }),
      listen(doc, 'keydown', (k: KeyboardEvent) => k.key === 'Escape' && (swallow(k), finish(true)), { capture: true }),
      listen(window, 'keydown', (k: KeyboardEvent) => k.key === 'Escape' && (swallow(k), finish(true)), { capture: true }),
    ];
    poke();
  };

  /** Start typing in a new text, its words selected so typing replaces them. */
  const startTyping = (comp: Component, f: Frame) => {
    const view = comp.getView(f) as unknown as { onActive?(): Promise<void> | void; el: HTMLElement } | undefined;
    if (!view?.onActive) return;
    void Promise.resolve(view.onActive()).then(() => {
      const doc = view.el.ownerDocument;
      view.el.focus();
      doc.getSelection()?.selectAllChildren(view.el);
      poke();
    });
  };

  /** A drawing tool shows a cross over the pages. */
  const markTool = () => {
    const on = isDrawTool(useApp.getState().tool);
    area.toggleAttribute('data-draw', on);
    for (const doc of docs.keys()) doc.documentElement.classList.toggle('sb-draw', on);
  };

  // Beside the pages: drag a box, or click to select nothing.
  listen(area, 'pointerdown', (e: PointerEvent) => {
    const el = e.target as HTMLElement;
    // The engine repeats what happens inside a page as events of its own, with the page's coordinates.
    if (!e.isTrusted || e.button !== 0 || area.hasAttribute('data-pan') || isTyping(editor)) return;
    if (el !== area && !el.closest('.gjs-cv-canvas') || el.closest('button, input, .gjs-toolbar, .gjs-rte-toolbar')) return;
    e.preventDefault();
    area.setPointerCapture(e.pointerId); // also while the mouse is over a page
    startBox(e, area, toArea, (moved) => !moved && !e.shiftKey && editor.select());
  });

  const docs = new Map<Document, (() => void)[]>();
  const watchFrames = () => {
    const now = new Map(editor.Canvas.getFrames().map((f) => [docOf(f), f] as const).filter(([d]) => d?.body) as [Document, Frame][]);
    for (const [doc, off] of docs) {
      if (now.has(doc)) continue;
      off.forEach((o) => o());
      docs.delete(doc);
    }
    for (const [doc, f] of now) {
      if (docs.has(doc)) continue;
      let dragged = false;
      const typingIn = (t: EventTarget | null) => isTyping(editor) && !!(t as Element | null)?.closest?.('[contenteditable="true"]');
      const toPoint = (e: PointerEvent): Point => {
        const { zoom, x, y } = getCamera();
        return { x: (frameX(frameDevice(f), shownFrames()) + e.clientX) * zoom + x, y: e.clientY * zoom + y };
      };
      const observer = new ResizeObserver(poke);
      observer.observe(doc.body);
      docs.set(doc, [
        () => observer.disconnect(),
        // Shift+drag on a page starts a box too.
        listen(doc, 'pointerdown', (e: PointerEvent) => {
          dragged = false;
          if (e.button !== 0 || typingIn(e.target) || area.hasAttribute('data-pan')) return;
          const tool = useApp.getState().tool;
          if (isDrawTool(tool)) startDraw(e, f, doc, tool);
          else if (e.shiftKey) startBox(e, doc, toPoint, (moved) => (dragged = moved));
          else if (!e.altKey && !e.ctrlKey && !e.metaKey) startMove(e, f, doc);
        }, { capture: true }),
        // The browser's own dragging would end the mouse events, and the engine starts a move of its own on it that
        // never ends (clicks stop selecting): dragging is done here instead.
        listen(doc, 'dragstart', (e: DragEvent) => {
          if (typingIn(e.target)) return;
          e.preventDefault();
          e.stopImmediatePropagation();
        }, { capture: true }),
        listen(doc, 'mousedown', (e: MouseEvent) => e.shiftKey && !typingIn(e.target) && e.preventDefault(), { capture: true }), // no text selection
        // Shift+click adds one element, or takes it out; the engine would select everything in between.
        listen(doc, 'click', (e: MouseEvent) => {
          const plain = !e.shiftKey || typingIn(e.target);
          if (plain && !dragged) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          const comp = componentAt(e.target);
          if (!dragged && comp && comp.get('type') !== 'wrapper') editor.selectToggle(comp);
          dragged = false;
          poke();
        }, { capture: true }),
        listen(doc, 'pointermove', (e: PointerEvent) => e.altKey !== altKey && setAlt(e.altKey), { capture: true }),
        listen(doc, 'keydown', onAlt, { capture: true }),
        listen(doc, 'keyup', onAlt, { capture: true }),
        listen(doc, 'scroll', poke, { capture: true, passive: true }),
        listen(doc, 'load', poke, { capture: true }), // pictures
      ]);
    }
    markTool();
    poke();
  };

  // ---- Keys ------------------------------------------------------------------

  function setAlt(on: boolean) {
    altKey = on;
    poke();
  }
  function onAlt(e: KeyboardEvent) {
    if (e.key !== 'Alt') return;
    if (editor.getSelected()) e.preventDefault(); // else the menu bar opens
    setAlt(e.type === 'keydown');
  }
  listen(window, 'keydown', onAlt, { capture: true });
  // Escape puts a drawing tool away.
  listen(window, 'keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || drawing || isTyping(editor) || !isDrawTool(useApp.getState().tool)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    useApp.getState().setTool('select');
  }, { capture: true });
  listen(window, 'keyup', onAlt, { capture: true });
  listen(window, 'blur', () => setAlt(false));
  // Keys pressed inside a page are passed on to the window by the engine.
  listen(window, 'keydown', (e: KeyboardEvent & { _parentEvent?: KeyboardEvent }) => {
    if (!e.key.startsWith('Arrow') || e.ctrlKey || e.metaKey || e.altKey || isTyping(editor) || !editor.getSelected()) return;
    const focus = document.activeElement;
    if (focus && focus !== document.body && !area.contains(focus)) return; // lists, tabs and fields use the arrows themselves
    e.preventDefault();
    e._parentEvent?.preventDefault(); // a page that scrolls stays where it is
    const comp = editor.getSelectedAll().length === 1 ? editor.getSelected() : undefined;
    if (isLocked(comp)) return; // stays where it is
    if (comp && isFree(comp, activeFrame(editor))) {
      // Free: 1 pixel, 10 with Shift. Quick presses become one undo step, like other quick edits.
      const step = e.shiftKey ? 10 : 1;
      const [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key as Arrow];
      const device = useApp.getState().device;
      setStyles(editor, comp, device, freeMover(editor, comp, device)(dx, dy));
    } else moveInOrder(editor, e.key as Arrow);
    poke();
  });

  // Ctrl+] and Ctrl+[: a free element one step to the front or the back (by key position, for any keyboard layout).
  listen(window, 'keydown', (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.code !== 'BracketRight' && e.code !== 'BracketLeft') || isTyping(editor)) return;
    const comp = editor.getSelectedAll().length === 1 ? editor.getSelected() : undefined;
    const frame = activeFrame(editor);
    if (!comp || !isFree(comp, frame)) return;
    e.preventDefault();
    setLayer(editor, comp, stepLayer(layerIn(comp, frame), e.code === 'BracketRight' ? 1 : -1), useApp.getState().device, frame);
    poke();
  });

  // ---- On --------------------------------------------------------------------

  const events = `component:toggled component:update component:add component:remove component:styleUpdate component:input rule:update undo redo rte:enable rte:disable page:select ${STYLE_EVENT}`;
  editor.on(events, poke);
  editor.on(CANVAS_EVENT, watchFrames);
  em.on('change:componentHovered', poke);
  offs.push(
    () => editor.off(events, poke),
    () => editor.off(CANVAS_EVENT, watchFrames),
    () => em.off('change:componentHovered', poke),
    useApp.subscribe((s, prev) => s.device !== prev.device && poke()),
    useApp.subscribe((s, prev) => s.tool !== prev.tool && (markTool(), poke())),
    () => area.removeAttribute('data-draw'),
    () => docs.forEach((off) => off.forEach((o) => o())),
    () => cancelAnimationFrame(request)
  );
  watchFrames();

  return () => {
    if (resizing) endStyleDrag();
    moving = null;
    guides = null;
    drawing = null;
    offs.forEach((off) => off());
    layer.replaceChildren();
  };
}
