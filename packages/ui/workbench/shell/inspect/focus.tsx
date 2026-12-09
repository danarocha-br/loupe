// Focus, the isolated view (the inspect plan's slice 1): a frame's component alone, over the
// page, light and dark in two equal halves, magnified in steps. A native `<dialog>` opened with
// `showModal()`, so the page is inert behind it and Esc reaches it as `cancel`; named
// "Inspect: <frame title>". Its address is the frame's own, `#<page>/<frame>/inspect`, a step
// in the history: Back closes it, a link or a reload opens it (`index.tsx` reads the address).
//
// The component keeps its frame's own width, so it lays out as it does on the page; zoom only
// magnifies it: Fit (the default), 1×, 2× or 4×, never under 1×. The boards are surfaces at the
// page's text size, and forced colours reach them as they reach the page.
//
// Its tools (parts, the inspect tools, pinning) come in later slices, in this folder.

import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { Surface, type Theme } from "../../../src/surface/index.js";
import { FrameTheme, FrameWidth, type FrameWidthValue } from "../frame.js";

/** The address of a frame's isolated view: `#button/looks/inspect`. */
export function inspectHash(page: string, frame: string): string {
  return `#${page}/${frame}/inspect`;
}

/** The last part of an isolated view's address. */
export const INSPECT_SEGMENT = "inspect";

/** On each frame's Inspect button, its frame's id: where focus goes back to as the view closes. */
export const INSPECT_ATTRIBUTE = "data-wb-inspect";

/** What a frame gives its isolated view: what it draws, and how its stage draws it. */
export type FocusSpec = {
  /** What the frame draws, as its stage draws it. */
  content: ReactNode;
  /** On the ground rather than a card. */
  bare?: boolean;
  /** The width the frame names, if any: px, or `"fluid"`. */
  width?: FrameWidthValue;
  /** Drawn as wide as its stage (a page drawn in one frame). */
  fill?: boolean;
};

/** A zoom step: Fit, or a magnification. */
export type Zoom = "fit" | 1 | 2 | 4;

/** The zoom steps, in order, each with its key. */
export const ZOOMS: readonly { zoom: Zoom; label: string; key: string }[] = [
  { zoom: "fit", label: "Fit", key: "0" },
  { zoom: 1, label: "1×", key: "1" },
  { zoom: 2, label: "2×", key: "2" },
  { zoom: 4, label: "4×", key: "4" },
];

/** The most Fit magnifies, and the room a board leaves around the component on each side, in px (`.wb-isolated-board`'s padding, frames.css). */
const FIT_MAX = 4;
const FIT_ROOM = 40;

/**
 * The magnification that fits a component of `natural` size in a board of `room`, in quarter
 * steps: never under 1× (a component too big scrolls), never over `FIT_MAX`. Unmeasured, 1×.
 */
export function fitScale(natural: { width: number; height: number }, room: { width: number; height: number }): number {
  if (natural.width <= 0 || natural.height <= 0 || room.width <= 0 || room.height <= 0) return 1;
  const across = (room.width - 2 * FIT_ROOM) / natural.width;
  const down = (room.height - 2 * FIT_ROOM) / natural.height;
  return Math.max(1, Math.min(FIT_MAX, Math.floor(Math.min(across, down) * 4) / 4));
}

/** The keys that zoom, by the key's value: never with a modifier, never from inside a board. */
const ZOOM_KEYS = new Map(ZOOMS.map(({ zoom, key }) => [key, zoom]));

/** Whether a key typed at `target` belongs to it rather than to the view: inside a board's component, or in a field. */
function ownsKeys(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("[data-wb-isolated-board]")) return true;
  return target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;
}

/** A size measured from an element, and kept as it changes. */
type Size = { width: number; height: number };

/** The size `element` lays out at, transforms aside, kept as it changes. */
function useSize(element: HTMLElement | null): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!element) return;
    const read = () => setSize((now) => (now.width === element.offsetWidth && now.height === element.offsetHeight ? now : { width: element.offsetWidth, height: element.offsetHeight }));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return size;
}

/**
 * The width a frame as wide as its stage lays out at on the page: its stage's content box, read
 * from the frame's first surface once it has drawn. Undefined until then, and where nothing
 * lays out (jsdom).
 */
function usePageWidth(page: string, frame: string, needed: boolean): number | undefined {
  const [width, setWidth] = useState<number>();
  useEffect(() => {
    if (!needed) return;
    let tries = 0;
    let handle = 0;
    const read = () => {
      const host = document.getElementById(`${page}--${frame}`)?.querySelector("[data-loupe-surface]");
      const content = host?.shadowRoot?.querySelector<HTMLElement>(".wb-preview-content");
      const px = content?.offsetWidth ?? 0;
      if (px > 0) setWidth(px);
      // The page's surfaces draw a frame after they mount: on a reload, they mount with the view.
      else if (++tries < 30) handle = requestAnimationFrame(read);
    };
    read();
    return () => cancelAnimationFrame(handle);
  }, [page, frame, needed]);
  return width;
}

/** One theme's board: the component alone in a surface of that theme, at its width, magnified. */
function Board({
  theme,
  label,
  spec,
  width,
  scale,
  stylesheet,
  textSize,
  frameWidth,
  onBoard,
  onContent,
}: {
  theme: Theme;
  label: string;
  spec: FocusSpec;
  width: number | undefined;
  scale: number;
  stylesheet: string;
  textSize: number;
  frameWidth: number | undefined;
  onBoard?(element: HTMLElement | null): void;
  onContent?(element: HTMLElement | null): void;
}) {
  const [content, setContent] = useState<HTMLElement | null>(null);
  const [board, setBoard] = useState<HTMLElement | null>(null);
  const natural = useSize(content);
  // Opened, a component too big for the board starts at its top left, as it reads; a new
  // magnification after that keeps the component's middle in the middle of the board.
  const shownAt = useRef<number>(undefined);
  useLayoutEffect(() => {
    if (!board || !natural.width) return;
    if (shownAt.current !== undefined && shownAt.current !== scale) {
      board.scrollLeft = (board.scrollWidth - board.clientWidth) / 2;
      board.scrollTop = (board.scrollHeight - board.clientHeight) / 2;
    }
    shownAt.current = scale;
  }, [board, scale, natural.width]);
  const holdBoard = useCallback(
    (element: HTMLDivElement | null) => {
      setBoard(element);
      onBoard?.(element);
    },
    [onBoard],
  );
  // One function for as long as `onContent` is the same, so React doesn't detach and attach it on every render.
  const keep = useCallback(
    (element: HTMLDivElement | null) => {
      setContent(element);
      onContent?.(element);
    },
    [onContent],
  );
  return (
    <div className="wb-isolated-half" data-theme={theme} data-wb-isolated-board="">
      <span className="wb-stage-tag" aria-hidden="true">
        {theme}
      </span>
      <Surface stylesheet={stylesheet} theme={theme} textSize={textSize === 16 ? undefined : textSize} label={label}>
        <FrameTheme value={theme}>
          <FrameWidth value={frameWidth}>
            <div ref={holdBoard} className="wb-isolated-board" data-bare={spec.bare || undefined}>
              {/* Takes the magnified size, so a component magnified past the board scrolls, and one smaller stays centred. */}
              <div className="wb-isolated-sizer" style={natural.width ? { width: `${natural.width * scale}px`, height: `${natural.height * scale}px` } : undefined}>
                <div ref={keep} className="wb-isolated-zoom" style={{ scale: scale === 1 ? undefined : String(scale) }}>
                  <div className="wb-preview-content" style={width === undefined ? undefined : { width: `${width}px` }}>
                    {spec.content}
                  </div>
                </div>
              </div>
            </div>
          </FrameWidth>
        </FrameTheme>
      </Surface>
    </div>
  );
}

const CloseIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="m4 4 8 8M12 4l-8 8" />
  </svg>
);

/**
 * The isolated view of one frame, open while it is mounted: `showModal()` as it mounts, closed as
 * it unmounts, with focus back on the frame's Inspect button. Esc, Close or the dialog closing
 * by itself ask `onClose`, which changes the address; the view closes once the address does.
 */
export function FocusView({
  page,
  frame,
  title,
  spec,
  stylesheet,
  textSize,
  frameWidth,
  onClose,
}: {
  /** The page's id, and its name, for the boards' names. */
  page: { id: string; name: string };
  /** The frame's id, its address on the page. */
  frame: string;
  title: string;
  spec: FocusSpec;
  stylesheet: string;
  textSize: number;
  /** The workbench's frame width, for a frame that names none. */
  frameWidth: number | undefined;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [zoom, setZoom] = useState<Zoom>("fit");
  const [board, setBoard] = useState<HTMLElement | null>(null);
  const [content, setContent] = useState<HTMLElement | null>(null);
  const room = useSize(board);
  const natural = useSize(content);
  const scale = zoom === "fit" ? fitScale(natural, room) : zoom;
  // The frame's own width: what it names, else the workbench's; for a frame as wide as its stage,
  // what it lays out at on the page; else none, and it takes its own, as on the page.
  const named = spec.fill || spec.width === "fluid" ? undefined : (spec.width ?? frameWidth);
  const measured = usePageWidth(page.id, frame, Boolean(spec.fill));
  const width = named ?? measured;

  // Asked once: Esc pressed twice, or Esc and the dialog closing after it, close it once.
  const asked = useRef(false);
  const close = () => {
    if (asked.current) return;
    asked.current = true;
    onClose();
  };
  const closedByItself = useEffectEvent(close);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    asked.current = false;
    if (!element.open) element.showModal();
    // A dialog the browser closes by itself (an Esc it won't let the page hold) is asked to close
    // too; one opened again since (Strict Mode mounts twice) is not.
    const closed = () => {
      if (!element.open) closedByItself();
    };
    element.addEventListener("close", closed);
    return () => {
      element.removeEventListener("close", closed);
      if (element.open) element.close();
      document.getElementById(`${page.id}--${frame}`)?.querySelector<HTMLElement>(`[${INSPECT_ATTRIBUTE}]`)?.focus();
    };
  }, [page.id, frame]);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey || ownsKeys(event.target)) return;
    const next = ZOOM_KEYS.get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    setZoom(next);
  };

  const boards = (["light", "dark"] as const).map((theme) => (
    <Board
      key={theme}
      theme={theme}
      label={`${page.name}, ${title}, ${theme}`}
      spec={spec}
      width={width}
      scale={scale}
      stylesheet={stylesheet}
      textSize={textSize}
      frameWidth={frameWidth}
      // Fit reads the light board, and the component in it: the dark one is the same size.
      onBoard={theme === "light" ? setBoard : undefined}
      onContent={theme === "light" ? setContent : undefined}
    />
  ));

  return (
    <dialog
      ref={dialog}
      className="wb-isolated"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={onKeyDown}
    >
      <div className="wb-isolated-bar">
        <h2 id={titleId} className="wb-isolated-title">
          Inspect: {title}
        </h2>
        <span className="wb-isolated-page" aria-hidden="true">
          {page.name}
        </span>
        <div className="wb-isolated-zooms" role="group" aria-label="Zoom">
          {ZOOMS.map((step) => (
            <button key={step.label} type="button" className="wb-isolated-zoom-step" aria-pressed={zoom === step.zoom} aria-keyshortcuts={step.key} onClick={() => setZoom(step.zoom)}>
              {step.label}
            </button>
          ))}
        </div>
        <button type="button" className="wb-tool wb-isolated-close" onClick={close}>
          <CloseIcon />
          Close
        </button>
      </div>
      <div className="wb-isolated-boards">{boards}</div>
    </dialog>
  );
}
