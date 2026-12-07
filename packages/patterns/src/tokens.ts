// The Toolbar's own tokens (ADR 0011): named values the patterns draw from that are Loupe's,
// not the design system's. The page's marks and the peek's glass sit on the app, in its light, and
// the page map's hues are categories, so none follows the panel's theme (the page's tags and the
// peek's hint are words, and do: they draw in the system's roles). The map's blocks light over a
// duration of their own, which nothing else in the system moves by. The system's tokens are
// `@loupe/ui/tokens`; these are declared on the same host, in the same `tokens` layer, after
// the system's (`stylesheet(PATTERNS_CSS, PATTERN_PROPERTIES)`, `stylesheet.ts`). Loupe's DESIGN.md
// front matter names their colours too, and Loupe's design-md.test.ts holds it to this module (`@loupe/patterns/tokens`).

/**
 * The page's marks don't follow the panel's theme: they sit on the app, in whatever light it has. One fixed pair, ink
 * and an opaque 1px white keyline outside it: whichever of the two the page doesn't swallow carries the line, on any
 * opaque ground. The stroke says the meaning (2px solid, 1.5px dashed, 1.5px dotted), never a hue.
 */
export const PAGE = {
  /** Every outline's line. */
  ink: "#1C1C1C",
  /** The keyline outside it: opaque, so the pair holds on a dark page. */
  halo: "#FFFFFF",
} as const;

/** The page's tags' lift, fixed like the marks: a tag in the page's own tone has too little to stand off it, so the lift and its edge carry it. */
export const PAGE_SHADOW = {
  pick: "0 1px 2px rgba(27, 34, 32, 0.24)",
} as const;

/**
 * The Alt peek's marks, the window turned to glass over the app: the glass, its edge with a white line beside it, and the
 * ghost edges of the parts under it (the header, the list, the footer) with theirs. Ink and white at low alpha, the same on
 * a light app and a dark one. The hint pill's words are the system's `inverse` roles.
 */
export const PEEK = {
  glass: "#1C1C1C0D",
  glassEdge: "#1C1C1C2E",
  glassLine: "#FFFFFF2E",
  ghostEdge: "#1C1C1C0F",
  ghostLine: "#FFFFFF0F",
} as const;

/**
 * The page map's hues, one per component in the list's order (page-map.tsx): categories,
 * not roles, so they are named values like the page's marks, the same in either theme. One
 * equal-lightness set, at OKLCH hues 3°, 118°, 148°, 205°, 283°, 310° and 338°: each a
 * boundary on the panel's grounds and apart from every state hue (tokens.test.ts).
 */
export const MAP_HUES = ["#D5507C", "#78872A", "#2F9146", "#2F8B95", "#7870E4", "#A462D0", "#C456A9"] as const;

/** How long the page map's blocks take to light as their component is pointed at, in ms. */
export const MAP_DURATION = 140;

/** `glassEdge` → `glass-edge`: a key as its custom property writes it. */
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/**
 * The custom properties these declare on the host, by name without the `--`, in the order the
 * stylesheet writes them: `--map-hue-0` … `--map-hue-6`, `--duration-map`, `--page-*`,
 * `--page-*-shadow`, then `--peek-*`.
 */
export const PATTERN_PROPERTIES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(MAP_HUES.map((hue, index) => [`map-hue-${index}`, hue])),
  "duration-map": `${MAP_DURATION}ms`,
  ...Object.fromEntries(Object.entries(PAGE).map(([name, value]) => [`page-${kebab(name)}`, value])),
  ...Object.fromEntries(Object.entries(PAGE_SHADOW).map(([name, value]) => [`page-${name}-shadow`, value])),
  ...Object.fromEntries(Object.entries(PEEK).map(([name, value]) => [`peek-${kebab(name)}`, value])),
};
