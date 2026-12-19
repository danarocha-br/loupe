// The Toolbar's own tokens (ADR 0011): named values the patterns draw from that are Loupe's,
// not the design system's. The page's marks and the peek's glass sit on the app, in its light, and
// the page map's hues are categories, so none follows the panel's theme (the page's tags and the
// peek's hint are words, and do: they draw in the system's roles). The map's blocks light over a
// duration of their own, which nothing else in the system moves by. The system's tokens are
// `@loupe/ui/tokens`; these are declared on the same host, in the same `tokens` layer, after
// the system's (`stylesheet(PATTERNS_CSS, PATTERN_PROPERTIES)`, `stylesheet.ts`). Loupe's DESIGN.md
// front matter names their colours too, and Loupe's design-md.test.ts holds it to this module (`@loupe/patterns/tokens`).

/**
 * The page's marks: the selection's blue, the ink a change's outlines draw in, and the keyline outside those. They
 * are fixed, since they sit on the app and not on the panel: the blues are the system's light `select` roles in either panel
 * theme (tokens.test.ts holds them equal), because dark's pale `select` is lost on a light page.
 */
export const PAGE = {
  /** The line of the selection's outlines and of what the pointer is on: light's `select`. */
  select: "oklch(0.5676 0.1441 249.49)",
  /** The fill of the chip that names what the pointer is on, whose words are `halo`'s white, and the words of its size: light's `select-text`. */
  selectText: "oklch(0.5309 0.1328 249.79)",
  /** The ground of the size of what the pointer is on: light's `select-wash` over white, opaque. */
  selectWash: "oklch(0.9765 0.011 225.98)",
  /** The line of a change's outlines. */
  ink: "oklch(0.2264 0 0)",
  /** The keyline outside a change's ink outlines, opaque, so they hold on a dark page (the blue holds there alone); and the words on the chip. */
  halo: "oklch(1 0 0)",
} as const;

/** The page's tags' lift, fixed like the marks: a tag in the page's own tone has too little to stand off it, so the lift and its edge carry it. */
export const PAGE_SHADOW = {
  pick: "0 1px 2px oklch(0.2442 0.0108 176.21 / 0.24)",
} as const;

/**
 * The Alt peek's marks, the window turned to glass over the app: the glass, its edge with a white line beside it, and the
 * ghost edges of the parts under it (the header, the list, the footer) with theirs. Ink and white at low alpha, the same on
 * a light app and a dark one. The hint pill's words are the system's `inverse` roles.
 */
export const PEEK = {
  glass: "oklch(0.2264 0 0 / 0.05)",
  glassEdge: "oklch(0.2264 0 0 / 0.18)",
  glassLine: "oklch(1 0 0 / 0.18)",
  ghostEdge: "oklch(0.2264 0 0 / 0.06)",
  ghostLine: "oklch(1 0 0 / 0.06)",
} as const;

/**
 * The page map's hues, one per component in the list's order (page-map.tsx): categories,
 * not roles, so they are named values like the page's marks, the same in either theme. One
 * equal-lightness set, at OKLCH hues 3°, 118°, 148°, 205°, 283°, 310° and 338°: each a
 * boundary on the panel's grounds and apart from every state hue (tokens.test.ts).
 */
export const MAP_HUES = ["oklch(0.6198 0.1711 3.03)", "oklch(0.5925 0.1177 118.04)", "oklch(0.582 0.1433 147.86)", "oklch(0.5877 0.0854 205.43)", "oklch(0.6092 0.1703 283.22)", "oklch(0.6155 0.1706 310.01)", "oklch(0.619 0.1707 337.97)"] as const;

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
