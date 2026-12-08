// What jsdom lacks that UI SDK reaches for once a part opens or closes, and UI SDK's
// strict mode (the ui-sdk skill's testing reference). Loaded before every test file of
// `@loupe/ui`, `@loupe/patterns` and Loupe (each `vitest.config.ts`); a test in the node
// environment has no `Element`, and gets only the strict flag.

declare global {
  /** UI SDK's own flag: a development warning throws, so it fails the test that caused it. */
  var __UI_SDK_STRICT__: boolean | undefined;
}
globalThis.__UI_SDK_STRICT__ = true;

// Assigned, never `??=`: jsdom has some of these without the parts that matter.
if (typeof Element !== "undefined") {
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.checkVisibility = () => true;
}
if (typeof HTMLElement !== "undefined") {
  HTMLElement.prototype.showPopover = () => {};
  HTMLElement.prototype.hidePopover = () => {};
}

// jsdom has no PointerEvent. user-event then makes its own, which UI SDK's strict check of a
// hover's event (`trigger-hover` takes a `PointerEvent`, by `instanceof window.PointerEvent`)
// can't know: a Tooltip's hover would throw. One on the window serves both, as user-event's
// own does, its pointer fields set by user-event on each event.
if (typeof window !== "undefined" && typeof MouseEvent !== "undefined" && !("PointerEvent" in window)) {
  Object.assign(window, { PointerEvent: class PointerEvent extends MouseEvent {} });
}

// jsdom caches computed styles per document and clears the cache only on a change in
// the document's own tree, never in a shadow root's: a panel that drops `hidden`
// inside a surface would still read `display: none`. A style read inside a shadow root
// clears the cache first, with a change in `<head>` that no test or MutationObserver of
// the body sees. The surface's stylesheet isn't in jsdom's cascade, so the read stays cheap.
if (typeof window !== "undefined" && typeof document !== "undefined") {
  const read = window.getComputedStyle.bind(window);
  window.getComputedStyle = ((element: Element, pseudo?: string | null) => {
    if (element.getRootNode() instanceof ShadowRoot) document.head.appendChild(document.createComment("")).remove();
    return read(element, pseudo);
  }) as typeof window.getComputedStyle;
}

export {};
