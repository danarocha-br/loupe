// The isolated view's zoom steps (the inspect plan's slice 1): three magnifications, then Fit, each
// with its key. The view's controls and keys, and the list of keys, all read them from here.

/** A zoom step: a magnification, or Fit. */
export type Zoom = 1 | 2 | 4 | "fit";

/** The zoom steps, in order, each with its key. */
export const ZOOMS: readonly { zoom: Zoom; label: string; key: string }[] = [
  { zoom: 1, label: "1×", key: "1" },
  { zoom: 2, label: "2×", key: "2" },
  { zoom: 4, label: "4×", key: "4" },
  { zoom: "fit", label: "Fit", key: "0" },
];
