// Design mode (trial, see docs/design-mode-plan.md): the page at three screen sizes on one large canvas.
//
// The mode is laid over the running editor, so undo survives switching. The main frame's data is never touched:
// sizes and positions are CSS variables on the frame elements, and mirror frames are added outside the undo history.

import type { Component, Editor, Frame, Page } from 'grapesjs';
import { useApp } from '../store/app';
import { finishTyping, flushEdits, isTyping } from '../editor/flush';
import { elementOf, frameDevice, activeFrame, isMirror, mirrorId } from './frames';
import { FRAME_GAP, FRAME_ORDER, FRAME_WIDTHS, engineCoords, fitRange, frameX, wheelZoom, zoomAt, type Camera, type Point } from './geometry';

/** Frame height for empty pages, and for pages with parts as tall as the window. */
const WINDOW_HEIGHT = 900;
const QUIET = { avoidStore: true, noUndo: true } as object;

const FRAME_CSS =
  'html.sb-fit{overflow:hidden!important;}html.sb-design [data-gjs-type="wrapper"]{min-height:0!important;}html.sb-pan *{cursor:grab!important;}';

let running: { editor: Editor; area: HTMLElement; stop(): void } | null = null;
let camera: Camera = { zoom: 1, x: 0, y: 0 };

export const isDesignRunning = () => !!running;
export const getCamera = () => camera;

export function setCamera(next: Camera) {
  if (!running) return;
  const { editor, area } = running;
  camera = next;
  const at = engineCoords(camera, { width: area.clientWidth, height: area.clientHeight });
  editor.Canvas.getFrames().forEach((f) => f.view && ((f.view as unknown as { rect?: unknown }).rect = undefined)); // cached position
  editor.Canvas.setZoom(camera.zoom * 100);
  editor.Canvas.setCoords(at.x, at.y);
  area.style.setProperty('--unscale', String(1 / camera.zoom));
  const zoom = Math.round(camera.zoom * 100);
  if (useApp.getState().zoom !== zoom) useApp.setState({ zoom });
}

const areaSize = (area: HTMLElement) => ({ width: area.clientWidth, height: area.clientHeight });

/** Show all screen sizes. */
export function fitAll() {
  if (!running) return;
  const width = FRAME_ORDER.reduce((w, d) => w + FRAME_WIDTHS[d], 0) + FRAME_GAP * (FRAME_ORDER.length - 1);
  setCamera(fitRange(areaSize(running.area), 0, width));
}

/** Move the canvas so an element is in view; the zoom stays. */
export function panTo(comp: Component) {
  if (!running) return;
  const { editor, area } = running;
  const el = elementOf(editor, comp);
  const frame = activeFrame(editor);
  if (!el || !frame) return;
  if (!el.ownerDocument.documentElement.classList.contains('sb-fit')) el.scrollIntoView({ block: 'center' });
  const box = el.getBoundingClientRect();
  const { zoom } = camera;
  const left = (frameX(frameDevice(frame)) + box.left) * zoom + camera.x;
  const top = box.top * zoom + camera.y;
  const size = areaSize(area);
  const visible = left >= 0 && top >= 0 && left + box.width * zoom <= size.width && top + box.height * zoom <= size.height;
  if (visible) return;
  setCamera({
    zoom,
    x: camera.x + size.width / 2 - (left + (box.width * zoom) / 2),
    y: camera.y + Math.max(48, size.height / 2 - (box.height * zoom) / 2) - top,
  });
}

/** Put the top of the Desktop frame in view (for the project thumbnail). Returns how to go back. */
export function showPageTop() {
  if (!running) return () => {};
  const before = camera;
  setCamera(fitRange(areaSize(running.area), 0, FRAME_WIDTHS.desktop, 0));
  setCamera({ ...camera, y: 0 });
  return () => setCamera(before);
}

/** Close running edits before the canvas changes; switching must not lose the words being typed. */
export async function switchMode(mode: 'simple' | 'design', editor: Editor) {
  await finishTyping(editor);
  flushEdits();
  useApp.getState().setMode(mode);
}

function addMirrors(editor: Editor, page: Page) {
  const frames = page.get('frames') as unknown as { models: Frame[]; at(i: number): Frame };
  const main = frames.at(0);
  if (!main || frames.models.some(isMirror)) return;
  editor.UndoManager.skip(() => {
    for (const device of FRAME_ORDER.slice(1)) {
      editor.Canvas.addFrame({ id: mirrorId(device), refFrame: main, _undo: false } as never, QUIET);
    }
  });
}

function removeMirrors(editor: Editor, page: Page) {
  const frames = page.get('frames') as unknown as { models: Frame[]; remove(f: Frame[], o: object): void };
  const mirrors = frames.models.filter(isMirror);
  if (!mirrors.length) return;
  editor.UndoManager.skip(() => {
    frames.remove(mirrors, QUIET); // also removes their views; doing that twice would drop views of other frames
    // Every frame is created with an empty page of its own, which mirrors do not use.
    const all = editor.Components.allById();
    for (const f of mirrors) {
      const unused = (f.get('component') as Component | undefined)?.getId();
      if (unused && all[unused] === f.get('component')) delete all[unused];
    }
  });
}

/** The engine remembers the newest view of each component; point it back to the frame that stays. */
function repairViews(root: Component | undefined) {
  if (!root) return;
  const c = root as unknown as { views?: unknown[]; view?: unknown };
  if (c.views?.length) c.view = c.views[0];
  root.components().forEach((child: Component) => repairViews(child));
}

export function startDesignMode(editor: Editor, area: HTMLElement) {
  if (running) return;
  const em = editor.getModel();
  const before = { zoom: useApp.getState().zoom, coords: editor.Canvas.getCoords() };
  const dressed = new Map<Frame, { doc: Document; undo(): void }>();
  const offs: (() => void)[] = [];
  let panKey = false;

  const listen = (target: EventTarget, type: string, fn: (e: never) => void, options: AddEventListenerOptions = {}) => {
    target.addEventListener(type, fn as EventListener, options);
    return () => target.removeEventListener(type, fn as EventListener, options);
  };

  // ---- Frames --------------------------------------------------------------

  /** The engine measures the mouse against its "main" frame, and looks up elements in its "current" frame. */
  const pointEngineAt = (f: Frame) => {
    if (!f.view) return;
    em.setCurrentFrame(f.view);
    const canvas = editor.Canvas.getCanvasView() as unknown as { frame: unknown; clearOff(): void };
    canvas.frame = f.view;
    canvas.clearOff();
  };

  const wrapperOf = (f: Frame) => (f.view?.el as HTMLElement | undefined)?.parentElement as HTMLElement | undefined;
  const markActive = () => {
    const active = activeFrame(editor);
    for (const f of editor.Canvas.getFrames()) wrapperOf(f)?.toggleAttribute('data-active', f === active);
    if (active) pointEngineAt(active);
  };

  /** Make the frame as tall as its page. A page with parts sized to the window would grow forever: it scrolls instead. */
  const fitHeight = (doc: Document, wrapper: HTMLElement) => {
    const html = doc.documentElement;
    const apply = (h: number) => wrapper.style.setProperty('--frame-h', `${h}px`);
    const content = () => Math.ceil(html.offsetHeight);
    html.classList.add('sb-fit'); // first: hiding the scrollbar changes the width, and so the height
    const height = Math.max(200, content());
    if (Math.abs(height - wrapper.offsetHeight) <= 1) return;
    apply(height);
    if (Math.abs(Math.max(200, content()) - height) <= 1) return;
    html.classList.remove('sb-fit');
    apply(WINDOW_HEIGHT);
  };

  /** A frame that scrolls (see fitHeight) gets the wheel until it reaches its end. */
  const canScroll = (doc: Document, dy: number) => {
    const html = doc.documentElement;
    if (!dy || html.classList.contains('sb-fit')) return false;
    return dy > 0 ? html.scrollTop + html.clientHeight < html.scrollHeight - 1 : html.scrollTop > 0;
  };

  const dress = (f: Frame) => {
    const wrapper = wrapperOf(f);
    const doc = f.view?.getWindow()?.document as Document | undefined;
    if (!wrapper || !doc?.body) return;
    const device = frameDevice(f);
    wrapper.dataset['device'] = device;
    wrapper.style.setProperty('--frame-w', `${FRAME_WIDTHS[device]}px`);
    wrapper.style.setProperty('--frame-x', `${frameX(device)}px`);
    if (dressed.get(f)?.doc === doc) return;
    dressed.get(f)?.undo();
    if (!wrapper.style.getPropertyValue('--frame-h')) wrapper.style.setProperty('--frame-h', `${WINDOW_HEIGHT}px`);
    doc.documentElement.classList.add('sb-design');
    const style = doc.createElement('style');
    style.textContent = FRAME_CSS;
    doc.head.append(style);
    const observer = new ResizeObserver(() => requestAnimationFrame(() => running && dressed.get(f)?.doc === doc && fitHeight(doc, wrapper)));
    observer.observe(doc.documentElement);
    const frameOffs = [
      // Before the engine selects anything: styles must go to the screen size that was clicked.
      listen(doc, 'pointerdown', (e: PointerEvent) => (panKey || e.button === 1 ? startPan(e, doc) : activate(f)), { capture: true }),
      listen(doc.defaultView!, 'wheel', (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey && canScroll(doc, e.deltaY)) return e.stopImmediatePropagation();
        const box = wrapper.getBoundingClientRect();
        const at = area.getBoundingClientRect();
        onWheel(e, { x: box.left - at.left + e.clientX * camera.zoom, y: box.top - at.top + e.clientY * camera.zoom });
      }, { capture: true, passive: false }),
      // A drag sends no mouse events; the engine must know which frame it is over before it looks for a place.
      listen(doc, 'dragenter', () => useApp.getState().device !== device && activate(f), { capture: true }),
      listen(doc, 'keydown', onKey, { capture: true }),
      listen(doc, 'keyup', onKey, { capture: true }),
      listen(doc, 'keypress', onKey, { capture: true }),
    ];
    dressed.set(f, {
      doc,
      undo() {
        observer.disconnect();
        frameOffs.forEach((off) => off());
        style.remove();
        doc.documentElement.classList.remove('sb-design', 'sb-fit', 'sb-pan');
        for (const name of ['--frame-w', '--frame-h', '--frame-x']) wrapper.style.removeProperty(name);
        wrapper.removeAttribute('data-device');
        wrapper.removeAttribute('data-active');
      },
    });
  };

  const dressAll = () => {
    const frames = editor.Canvas.getFrames();
    for (const [f, d] of dressed) {
      if (frames.includes(f)) continue;
      d.undo();
      dressed.delete(f);
    }
    frames.forEach(dress);
    markActive();
  };

  const activate = (f: Frame) => {
    const device = frameDevice(f);
    if (useApp.getState().device !== device) {
      flushEdits();
      useApp.getState().setDevice(device);
    }
    markActive();
  };

  // ---- Moving the canvas ---------------------------------------------------

  const onWheel = (e: WheelEvent, at: Point) => {
    e.preventDefault();
    e.stopImmediatePropagation(); // the engine would pass it on and we would see it twice
    const px = e.deltaMode === 1 ? 16 : 1; // some mice report lines
    if (e.ctrlKey || e.metaKey) setCamera(zoomAt(camera, wheelZoom(camera.zoom, e.deltaY * px), at));
    else {
      const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY];
      setCamera({ ...camera, x: camera.x - dx * px, y: camera.y - dy * px });
    }
  };

  const startPan = (e: PointerEvent, doc: Document) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    // Screen coordinates: a frame moves along with the canvas, so positions inside it are no measure.
    const start = camera;
    const move = listen(doc, 'pointermove', (m: PointerEvent) => {
      m.stopImmediatePropagation();
      setCamera({ ...start, x: start.x + m.screenX - e.screenX, y: start.y + m.screenY - e.screenY });
    }, { capture: true });
    const end = () => {
      [move, up, cancel].forEach((off) => off());
      // Letting go must not select what is under the mouse.
      const click = listen(doc, 'click', (c: MouseEvent) => { c.preventDefault(); c.stopImmediatePropagation(); }, { capture: true });
      setTimeout(click);
    };
    const up = listen(doc, 'pointerup', end, { capture: true });
    const cancel = listen(doc, 'pointercancel', end, { capture: true });
  };

  const setPanKey = (on: boolean) => {
    if (panKey === on) return;
    panKey = on;
    area.toggleAttribute('data-pan', on); // frames let the mouse through
  };
  function onKey(e: KeyboardEvent) {
    if (e.code !== 'Space') return;
    if (e.type === 'keyup') {
      if (panKey) e.preventDefault(); // a button clicked before would be pressed again
      return setPanKey(false);
    }
    const el = e.target as HTMLElement | null;
    if (isTyping(editor) || el?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.type === 'keypress') return e.stopImmediatePropagation(); // the engine has its own Space to pan
    // A button clicked earlier still has the focus; the mouse over the canvas says what Space is meant for.
    if (!area.matches(':hover')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setPanKey(true);
  }

  // ---- On ------------------------------------------------------------------

  const onPage = () => {
    const page = editor.Pages.getSelected();
    editor.Pages.getAll().forEach((p) => p !== page && removeMirrors(editor, p));
    if (page) addMirrors(editor, page);
    dressAll();
  };
  const on = (events: string, fn: () => void) => {
    editor.on(events, fn);
    offs.push(() => editor.off(events, fn));
  };
  area.dataset['mode'] = 'design';
  offs.push(
    listen(area, 'wheel', (e: WheelEvent) => {
      const at = area.getBoundingClientRect();
      onWheel(e, { x: e.clientX - at.left, y: e.clientY - at.top });
    }, { capture: true, passive: false }),
    listen(area, 'pointerdown', (e: PointerEvent) => (panKey || e.button === 1) && startPan(e, document), { capture: true }),
    listen(window, 'keydown', onKey, { capture: true }),
    listen(window, 'keyup', onKey, { capture: true }),
    listen(window, 'keypress', onKey, { capture: true }),
    listen(window, 'blur', () => setPanKey(false)),
    useApp.subscribe((s, prev) => {
      if (s.device !== prev.device) markActive();
      // The zoom menu and shortcuts: around the middle of the canvas.
      if (s.zoom !== prev.zoom && s.zoom !== Math.round(camera.zoom * 100)) {
        setCamera(zoomAt(camera, s.zoom / 100, { x: area.clientWidth / 2, y: area.clientHeight / 2 }));
      }
    })
  );
  const areaObserver = new ResizeObserver(() => setCamera(camera));
  running = {
    editor,
    area,
    stop() {
      running = null;
      areaObserver.disconnect();
      offs.forEach((off) => off());
      setPanKey(false);
      dressed.forEach((d) => d.undo());
      dressed.clear();
      area.removeAttribute('data-mode');
      area.style.removeProperty('--unscale');
      editor.Pages.getAll().forEach((p) => removeMirrors(editor, p));
      const main = editor.Canvas.getFrames()[0];
      if (main) pointEngineAt(main);
      repairViews(editor.getWrapper());
      editor.Canvas.setCoords(before.coords.x, before.coords.y);
      useApp.setState({ zoom: before.zoom });
      editor.Canvas.setZoom(before.zoom);
    },
  };
  on('page:select', onPage);
  on('canvas:frame:load:body', dressAll);
  onPage();
  fitAll();
  areaObserver.observe(area);
}

export const stopDesignMode = () => running?.stop();
