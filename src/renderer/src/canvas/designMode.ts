// Design mode (trial, see docs/design-mode-plan.md): the page at three screen sizes on one large canvas.
//
// The mode is laid over the running editor, so undo survives switching. The main frame's data is never touched:
// sizes and positions are CSS variables on the frame elements, and mirror frames are added outside the undo history.

import type { Component, Editor, Frame, Page } from 'grapesjs';
import { useApp, type DesignTool, type DeviceId } from '../store/app';
import { finishTyping, flushEdits, isTyping } from '../editor/flush';
import { elementOf, frameDevice, activeFrame, isMirror, mirrorId } from './frames';
import {
  FRAME_ORDER, FRAME_WIDTHS, engineCoords, fitBox, fitRange, framesWidth, frameX, keepInView, wheelZoom, zoomAt,
  type Box, type Camera, type Point,
} from './geometry';

/** Frame height for empty pages, and for pages with parts as tall as the window. */
const WINDOW_HEIGHT = 900;
const QUIET = { avoidStore: true, noUndo: true } as object;

const FRAME_CSS =
  'html.sb-fit{overflow:hidden!important;}html.sb-design [data-gjs-type="wrapper"]{min-height:0!important;}html.sb-pan *{cursor:grab!important;}' +
  // Outlines are drawn over the canvas (overlay.ts), equally thick at any zoom.
  'html.sb-design :is(.gjs-selected,.gjs-hovered,.gjs-selected-parent){outline:none!important;}' +
  // Dragging an element to another place: it fades where it is, and nothing gets text-selected.
  'html.sb-design .sb-dragging{opacity:.35!important;}html.sb-moving,html.sb-moving *{user-select:none!important;cursor:grabbing!important;}' +
  // A drawing tool: a cross over everything, and nothing gets text-selected.
  'html.sb-draw,html.sb-draw *{user-select:none!important;cursor:crosshair!important;}';

interface Running {
  editor: Editor;
  area: HTMLElement;
  page: Page | undefined;
  /** Height of each frame that has been measured. */
  heights: Map<Frame, number>;
  stop(): void;
}
let running: Running | null = null;
let camera: Camera = { zoom: 1, x: 0, y: 0 };
/** Each page is shown again where it was left, also after Preview or Simple mode. */
const cameras = new WeakMap<Page, Camera>();

export const isDesignRunning = () => !!running;
export const getCamera = () => camera;

/** Fired on the editor when the canvas moves, or a frame is added, changes size or loads a page. */
export const CANVAS_EVENT = 'sb:canvas';

/** The screen sizes on the canvas, left to right. */
export const shownFrames = (hidden = useApp.getState().hiddenFrames) => FRAME_ORDER.filter((d) => !hidden.includes(d));

const areaSize = (area: HTMLElement) => ({ width: area.clientWidth, height: area.clientHeight });

export function setCamera(next: Camera) {
  if (!running) return;
  const { editor, area, page, heights } = running;
  const size = areaSize(area);
  camera = keepInView(next, size, { width: framesWidth(shownFrames()), height: Math.max(WINDOW_HEIGHT, ...heights.values()) });
  if (page) cameras.set(page, camera);
  const at = engineCoords(camera, size);
  editor.Canvas.getFrames().forEach((f) => f.view && ((f.view as unknown as { rect?: unknown }).rect = undefined)); // cached position
  editor.Canvas.setZoom(camera.zoom * 100);
  editor.Canvas.setCoords(at.x, at.y);
  // For what is drawn over the canvas, such as the frame names.
  area.style.setProperty('--cam-x', `${camera.x}px`);
  area.style.setProperty('--cam-y', `${camera.y}px`);
  area.style.setProperty('--cam-zoom', String(camera.zoom));
  editor.trigger(CANVAS_EVENT);
  const zoom = Math.round(camera.zoom * 100);
  if (useApp.getState().zoom !== zoom) useApp.setState({ zoom });
}

/** Show all screen sizes. */
export function fitAll() {
  if (running) setCamera(fitRange(areaSize(running.area), 0, framesWidth(shownFrames())));
}

/** Where an element is on the canvas, in the active frame. */
function boxOf(comp: Component): Box | undefined {
  if (!running) return;
  const el = elementOf(running.editor, comp);
  const frame = activeFrame(running.editor);
  if (!el || !frame) return;
  if (!el.ownerDocument.documentElement.classList.contains('sb-fit')) el.scrollIntoView({ block: 'center' });
  const box = el.getBoundingClientRect();
  return { x: frameX(frameDevice(frame), shownFrames()) + box.left, y: box.top, width: box.width, height: box.height };
}

/** Zoom to the selected element, or to the active frame when nothing is selected. */
export function fitSelection() {
  if (!running) return;
  const size = areaSize(running.area);
  const selected = running.editor.getSelected();
  const box = selected && selected.get('type') !== 'wrapper' ? boxOf(selected) : undefined;
  const { device } = useApp.getState();
  setCamera(box ? fitBox(size, box) : fitRange(size, frameX(device, shownFrames()), FRAME_WIDTHS[device]));
}

/** Move the canvas so an element is in view; the zoom stays. */
export function panTo(comp: Component) {
  const box = boxOf(comp);
  if (!running || !box) return;
  const { zoom } = camera;
  const left = box.x * zoom + camera.x;
  const top = box.y * zoom + camera.y;
  const size = areaSize(running.area);
  const visible = left >= 0 && top >= 0 && left + box.width * zoom <= size.width && top + box.height * zoom <= size.height;
  if (visible) return;
  setCamera({
    zoom,
    x: camera.x + size.width / 2 - (left + (box.width * zoom) / 2),
    y: camera.y + Math.max(48, size.height / 2 - (box.height * zoom) / 2) - top,
  });
}

/** Work on a screen size: show its frame if it was hidden, make it active and bring it into view. */
export function goToFrame(device: DeviceId) {
  if (!running) return;
  flushEdits();
  useApp.getState().showFrame(device, true);
  useApp.getState().setDevice(device);
  const size = areaSize(running.area);
  const { zoom } = camera;
  const x = frameX(device, shownFrames());
  const width = FRAME_WIDTHS[device] * zoom;
  const left = x * zoom + camera.x;
  const next = { ...camera };
  if (width > size.width) {
    if (left <= 0 && left + width >= size.width) return; // already fills the canvas
    return setCamera(fitRange(size, x, FRAME_WIDTHS[device]));
  }
  if (left < 0 || left + width > size.width) next.x = (size.width - width) / 2 - x * zoom;
  const frame = activeFrame(running.editor);
  const height = frame && running.heights.get(frame);
  if (height && camera.y + height * zoom < 80) next.y = 48; // scrolled past the end of a shorter page
  setCamera(next);
}

/** Take a screen size off the canvas. Words being typed in it are kept. */
export async function hideFrame(device: DeviceId) {
  if (!running) return;
  await finishTyping(running.editor);
  flushEdits();
  const wasActive = useApp.getState().device === device;
  useApp.getState().showFrame(device, false);
  if (wasActive) goToFrame('desktop');
}

/** Put the top of the Desktop frame in view (for the project thumbnail). Returns how to go back. */
export function showPageTop() {
  if (!running) return () => {};
  const before = camera;
  const { area } = running;
  area.toggleAttribute('data-snapshot', true); // without frame names
  setCamera({ ...fitRange(areaSize(area), 0, FRAME_WIDTHS.desktop, 0), y: 0 });
  return () => {
    area.toggleAttribute('data-snapshot', false);
    setCamera(before);
  };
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
  if (!main) return;
  const missing = shownFrames().filter((d) => d !== 'desktop' && !frames.models.some((f) => f.id === mirrorId(d)));
  if (missing.length) editor.UndoManager.skip(() => {
    for (const device of missing) {
      editor.Canvas.addFrame({ id: mirrorId(device), refFrame: main, _undo: false } as never, QUIET);
    }
  });
}

function removeMirrors(editor: Editor, page: Page, keep: DeviceId[] = []) {
  const frames = page.get('frames') as unknown as { models: Frame[]; remove(f: Frame[], o: object): void };
  const mirrors = frames.models.filter((f) => isMirror(f) && !keep.includes(frameDevice(f)));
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
  const heights = new Map<Frame, number>();
  const dressed = new Map<Frame, { doc: Document; undo(): void }>();
  const offs: (() => void)[] = [];
  /** Space is held down: the Hand tool for as long as it is. */
  let panKey = false;
  const handTool = () => useApp.getState().tool === 'hand';
  const panning = () => panKey || handTool();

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
  const fitHeight = (f: Frame, doc: Document, wrapper: HTMLElement) => {
    const html = doc.documentElement;
    const apply = (h: number) => {
      heights.set(f, h);
      wrapper.style.setProperty('--frame-h', `${h}px`);
      editor.trigger(CANVAS_EVENT);
    };
    const content = () => Math.ceil(html.offsetHeight);
    html.classList.add('sb-fit'); // first: hiding the scrollbar changes the width, and so the height
    const height = Math.max(200, content());
    if (Math.abs(height - wrapper.offsetHeight) <= 1) return void heights.set(f, height);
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
    wrapper.style.setProperty('--frame-x', `${frameX(device, shownFrames())}px`);
    if (dressed.get(f)?.doc === doc) return;
    dressed.get(f)?.undo();
    if (!wrapper.style.getPropertyValue('--frame-h')) wrapper.style.setProperty('--frame-h', `${WINDOW_HEIGHT}px`);
    doc.documentElement.classList.add('sb-design');
    const style = doc.createElement('style');
    style.textContent = FRAME_CSS;
    doc.head.append(style);
    const observer = new ResizeObserver(() => requestAnimationFrame(() => running && dressed.get(f)?.doc === doc && fitHeight(f, doc, wrapper)));
    observer.observe(doc.documentElement);
    const frameOffs = [
      // Before the engine selects anything: styles must go to the screen size that was clicked.
      listen(doc, 'pointerdown', (e: PointerEvent) => (panning() || e.button === 1 ? startPan(e, doc) : activate(f)), { capture: true }),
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
      heights.delete(f);
    }
    frames.forEach(dress);
    markActive();
    editor.trigger(CANVAS_EVENT);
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
    area.toggleAttribute('data-panning', true);
    const move = listen(doc, 'pointermove', (m: PointerEvent) => {
      m.stopImmediatePropagation();
      setCamera({ ...start, x: start.x + m.screenX - e.screenX, y: start.y + m.screenY - e.screenY });
    }, { capture: true });
    const end = () => {
      [move, up, cancel].forEach((off) => off());
      area.removeAttribute('data-panning');
      // Letting go must not select what is under the mouse.
      const click = listen(doc, 'click', (c: MouseEvent) => { c.preventDefault(); c.stopImmediatePropagation(); }, { capture: true });
      setTimeout(click);
    };
    const up = listen(doc, 'pointerup', end, { capture: true });
    const cancel = listen(doc, 'pointercancel', end, { capture: true });
  };

  /** Frames let the mouse through while panning, so a drag anywhere moves the canvas. */
  const syncPan = () => area.toggleAttribute('data-pan', panning());
  const setPanKey = (on: boolean) => {
    if (panKey === on) return;
    panKey = on;
    syncPan();
  };
  /** V and H pick a tool, wherever the keyboard is, but never while typing. */
  const TOOL_KEYS: Record<string, DesignTool> = { KeyV: 'select', KeyH: 'hand', KeyF: 'frame', KeyT: 'text', KeyR: 'rectangle', KeyO: 'ellipse' };
  const toolKey = (e: KeyboardEvent) => {
    if (e.type !== 'keydown' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return false;
    const tool = TOOL_KEYS[e.code] ?? null;
    const el = e.target as HTMLElement | null;
    if (!tool || isTyping(editor) || el?.closest?.('input, textarea, select, [contenteditable]')) return false;
    if (useApp.getState().previewing) return false;
    e.preventDefault();
    useApp.getState().setTool(tool);
    return true;
  };
  function onKey(e: KeyboardEvent) {
    if (toolKey(e)) return;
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
    if (!running) return;
    running.page = page;
    const seen = page && cameras.get(page);
    if (seen) setCamera(seen);
    else fitAll();
  };
  /** Frames were shown or hidden: the one being worked in stays where it is on the screen. */
  const onShown = (before: DeviceId[]) => {
    const page = editor.Pages.getSelected();
    if (!page) return;
    const { device } = useApp.getState();
    removeMirrors(editor, page, shownFrames());
    repairViews(editor.getWrapper());
    addMirrors(editor, page);
    dressAll();
    setCamera({ ...camera, x: camera.x + (frameX(device, before) - frameX(device, shownFrames())) * camera.zoom });
    editor.refresh();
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
    listen(area, 'pointerdown', (e: PointerEvent) => {
      if ((e.target as Element).closest?.('.design-tools')) return; // the toolbar works with every tool
      if (panning() || e.button === 1) startPan(e, document);
    }, { capture: true }),
    listen(window, 'keydown', onKey, { capture: true }),
    listen(window, 'keyup', onKey, { capture: true }),
    listen(window, 'keypress', onKey, { capture: true }),
    listen(window, 'blur', () => setPanKey(false)),
    useApp.subscribe((s, prev) => {
      if (s.tool !== prev.tool) syncPan();
      if (s.hiddenFrames !== prev.hiddenFrames) onShown(shownFrames(prev.hiddenFrames));
      else if (s.device !== prev.device) markActive();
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
    page: undefined,
    heights,
    stop() {
      running = null;
      areaObserver.disconnect();
      offs.forEach((off) => off());
      setPanKey(false);
      area.removeAttribute('data-pan');
      area.removeAttribute('data-panning');
      dressed.forEach((d) => d.undo());
      dressed.clear();
      area.removeAttribute('data-mode');
      for (const name of ['--cam-x', '--cam-y', '--cam-zoom']) area.style.removeProperty(name);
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
  useApp.getState().setTool('select'); // every start of Design mode begins with the Select tool
  syncPan();
  // Simple mode or Preview may have been on a screen size that is hidden here.
  if (!shownFrames().includes(useApp.getState().device)) useApp.getState().setDevice('desktop');
  onPage();
  areaObserver.observe(area);
}

export const stopDesignMode = () => running?.stop();
