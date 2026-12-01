// The design system's tokens: every value its primitives draw from, by role (ADR 0003,
// 0010, 0011). Colour and shadow come per theme, light and dark, the redesign's colours from
// ramps that never reach the host; type, space, radius, height, opacity and motion are one scale each. The surface's ground declares them on the host as custom
// properties (`hostDeclarations`, surface/ground.ts). Their contrast, names and hues are
// held beside them (tokens.test.ts), and Loupe's type tests read them here. A product's own named values (Loupe's page marks and map hues) are the
// product's: it declares them through `stylesheet(patterns, properties)`. Loupe's DESIGN.md
// front matter is written by hand and its design-md.test.ts fails when it disagrees with
// this module and Loupe's own.

export type Theme = "light" | "dark";

/**
 * The ramps: the panel's palette, as steps named by hue and step, where a step's number is
 * its OKLCH lightness in percent (`grey[52]` is L 0.52). The redesign's roles point at them,
 * the names kept from before among them; the retiring names keep their earlier values until
 * they leave. Only roles reach the host, so no component can write a ramp step. Exported
 * for the token tests alone (hue separation, and that no step is declared on the host).
 * `stone` is light's warm surfaces and lines, `pine` light's ink fill; both are neutrals,
 * under 0.02 of chroma. The hued families sit at least 15° of OKLCH hue apart: one hue,
 * one meaning.
 */
export const RAMPS = {
  grey: {
    100: "#FFFFFF", 96: "#F2F2F2", 84: "#C8C8C8", 74: "#A8A8A8", 69: "#989898", 62: "#878787", 57: "#7A7A7A",
    52: "#686868", 49: "#5E5E5E", 41: "#4A4A4A", 37: "#3F3F3F", 35: "#3A3A3A", 32: "#333333", 31: "#303030",
    29: "#2B2B2B", 27: "#262626", 26: "#232323", 24: "#202020", 23: "#1C1C1C", 20: "#161616", 19: "#141414",
    14: "#0A0A0A",
  },
  stone: { 98: "#F7F7F5", 96: "#F3F3F0", 94: "#ECECE9", 92: "#E6E5E1", 81: "#C4C2BD", 61: "#88837C" },
  pine: { 73: "#A3AAA7", 24: "#1B2220" },
  blue: { 78: "#6CC5EE", 62: "#2A8BD0", 57: "#1F7AC7", 53: "#1F6FB5" },
  amber: { 77: "#E7A660", 59: "#B26B12", 49: "#8A5300" },
  red: { 64: "#E5534B", 56: "#C9372C" },
  teal: { 86: "#46EDD5", 59: "#27917E", 53: "#0E7C6B" },
} as const;

const { grey, stone, pine, blue, amber, red, teal } = RAMPS;

/** A ramp step at an alpha, as `#RRGGBBAA`: `alpha(pine[24], 0.08)` is `#1B222014`. */
const alpha = (step: string, opacity: number) =>
  `${step}${Math.round(opacity * 255).toString(16).padStart(2, "0").toUpperCase()}`;

/** Colour by role, light. Each key is its custom property's name: `ink` is `--ink`. */
const LIGHT_COLOR = {
  well: stone[98],
  card: grey[100],
  sunk: stone[96],
  "sunk-hover": "#ECECE9",
  hover: stone[94],
  ink: grey[14],
  muted: grey[49],
  faint: grey[52],
  "icon-faint": grey[62],
  "line-faint": "#A0A0A0",
  "tree-ink": "#4A4A4A",
  rule: alpha(pine[24], 0.08),
  ground: stone[98],
  "rule-strong": "#CFCBC4",
  tree: stone[81],
  edge: alpha(pine[24], 0.08),
  hairline: alpha(pine[24], 0.08),
  divider: "rgba(27, 34, 32, 0.1)",
  band: "#1B2220",
  "on-band": "#F0F0F0",
  shown: "#FCD1BF",
  "on-shown": "#0A0A0A",
  "shown-edge": "#FFA8A2",
  accent: "#FE4437",
  link: "#014886",
  "link-wash": "rgba(1, 72, 134, 0.06)",
  "link-edge": "rgba(1, 72, 134, 0.16)",
  "revision-line": "#8276CF",
  "revision-text": "#4F43B8",
  "ok-bg": "rgba(0, 180, 81, 0.2)",
  "ok-fg": "#01563F",
  "switch-off": "#938B7F",
  "switch-on": "#27917E",
  primary: pine[24],
  "on-primary": grey[100],
  held: "#8E959C",
  alert: "#C2570C",
  "warn-fg": "#7A4B00",
  "warn-bg": "#FFF3DC",
  "warn-dot": "#C98A12",
  select: blue[57],
  kbd: stone[94],
  "tools-wash": "#EFEFEC",
  "map-dot": "rgba(27, 34, 32, 0.16)",
  "on-check": "#FFFFFF",
  "copied-bg": "#DFF7E4",
  "copied-fg": "#14532D",
  "copied-edge": "rgba(20, 83, 45, 0.12)",
  "copied-rule": "rgba(20, 83, 45, 0.18)",
  "warn-edge": "rgba(201, 138, 18, 0.35)",
  "warn-rule": "rgba(122, 75, 0, 0.2)",
  "warn-wash": "rgba(122, 75, 0, 0.1)",
  "warn-muted": "#8A6A2A",
  "on-primary-rule": alpha(grey[100], 0.18),
  "on-primary-wash": alpha(grey[100], 0.22),
  toast: "#1B2220",
  "copied-badge": "#27917E",
  "on-toast": "#FFFFFF",
  "toast-muted": "#A3AAA7",
  "toast-edge": "rgba(255, 255, 255, 0.06)",
  "popover-edge": "rgba(27, 34, 32, 0.08)",
  "band-hover": "#2E3835",
  // The roles new with the redesign. Above are the kept names, on ramp steps, and the
  // retiring ones, which keep their old values until their consumers move.
  tile: grey[100],
  raised: grey[100],
  nest: stone[98],
  field: grey[100],
  mixed: stone[92],
  "mixed-edge": alpha(pine[24], 0.16),
  track: stone[92],
  sketch: stone[92],
  thumb: grey[100],
  unlit: stone[92],
  "ink-soft": grey[37],
  icon: grey[41],
  tool: grey[49],
  default: grey[57],
  stroke: stone[61],
  grid: alpha(pine[24], 0.16),
  "select-text": blue[53],
  "select-wash": alpha(blue[78], 0.1),
  "select-edge": alpha(blue[78], 0.45),
  focus: blue[57],
  "focus-wash": alpha(blue[57], 0.15),
  chosen: pine[24],
  "on-chosen": grey[100],
  "on-chosen-muted": pine[73],
  inverse: pine[24],
  "on-inverse": grey[100],
  "on-inverse-muted": pine[73],
  logo: pine[24],
  "on-logo": grey[100],
  changed: amber[59],
  "changed-text": amber[49],
  "changed-wash": alpha(amber[77], 0.06),
  "changed-wash-strong": alpha(amber[77], 0.16),
  error: red[56],
  "error-wash": alpha(red[64], 0.08),
  ok: teal[59],
  "on-ok": grey[96],
  "ok-text": teal[53],
  "ok-wash": alpha(teal[86], 0.12),
  idle: grey[57],
} as const;

export type ColorRole = keyof typeof LIGHT_COLOR;

/** Every role in both themes: a role without a dark value doesn't compile. */
export const COLOR: Record<Theme, Record<ColorRole, string>> = {
  light: LIGHT_COLOR,
  dark: {
    well: grey[20],
    card: grey[26],
    sunk: grey[29],
    "sunk-hover": "#2E3432",
    hover: grey[31],
    ink: grey[96],
    muted: grey[74],
    faint: grey[69],
    "icon-faint": grey[57],
    "line-faint": "#6E7572",
    "tree-ink": "#C4C9C6",
    rule: alpha(grey[100], 0.07),
    ground: grey[23],
    "rule-strong": "#4A514E",
    tree: grey[41],
    edge: alpha(grey[100], 0.07),
    hairline: alpha(grey[100], 0.07),
    divider: "rgba(255, 255, 255, 0.12)",
    band: "#29322F",
    "on-band": "#F0F0F0",
    shown: "#5A2A20",
    "on-shown": "#FFE6DD",
    "shown-edge": "#8C3F31",
    accent: "#FF6A5C",
    link: "#8DC2F5",
    "link-wash": "rgba(141, 194, 245, 0.08)",
    "link-edge": "rgba(141, 194, 245, 0.24)",
    "revision-line": "#A99FF2",
    "revision-text": "#BDB5FF",
    "ok-bg": "#143A25",
    "ok-fg": "#93E2AC",
    "switch-off": "#6A726F",
    "switch-on": "#2FA58F",
    primary: grey[96],
    "on-primary": grey[19],
    held: "#6B737C",
    alert: "#F0904A",
    "warn-fg": "#E5B567",
    "warn-bg": "#2A2109",
    "warn-dot": "#D9963B",
    select: blue[78],
    kbd: grey[32],
    "tools-wash": "#242928",
    "map-dot": "rgba(255, 255, 255, 0.14)",
    "on-check": "#0E1110",
    "copied-bg": "#143A25",
    "copied-fg": "#93E2AC",
    "copied-edge": "rgba(147, 226, 172, 0.16)",
    "copied-rule": "rgba(147, 226, 172, 0.24)",
    "warn-edge": "rgba(217, 150, 59, 0.4)",
    "warn-rule": "rgba(229, 181, 103, 0.24)",
    "warn-wash": "rgba(229, 181, 103, 0.12)",
    "warn-muted": "#C9A56A",
    "on-primary-rule": alpha(grey[19], 0.2),
    "on-primary-wash": alpha(grey[19], 0.12),
    toast: "#2E3432",
    "copied-badge": "#2FA58F",
    "on-toast": "#F6F3EF",
    "toast-muted": "#A3AAA7",
    "toast-edge": "rgba(255, 255, 255, 0.08)",
    "popover-edge": "rgba(255, 255, 255, 0.1)",
    "band-hover": "#35403C",
    tile: grey[27],
    raised: grey[29],
    nest: grey[24],
    field: grey[20],
    mixed: grey[35],
    "mixed-edge": alpha(grey[100], 0.14),
    track: grey[32],
    sketch: grey[32],
    thumb: grey[23],
    unlit: grey[32],
    "ink-soft": grey[84],
    icon: grey[84],
    tool: grey[84],
    default: grey[57],
    stroke: grey[57],
    grid: alpha(grey[100], 0.12),
    "select-text": blue[78],
    "select-wash": alpha(blue[78], 0.1),
    "select-edge": alpha(blue[78], 0.45),
    focus: blue[62],
    /** No glow in dark, as the boards draw it. */
    "focus-wash": "transparent",
    chosen: grey[96],
    "on-chosen": grey[19],
    "on-chosen-muted": grey[49],
    inverse: grey[96],
    "on-inverse": grey[19],
    "on-inverse-muted": grey[49],
    logo: grey[96],
    "on-logo": grey[19],
    changed: amber[77],
    "changed-text": amber[77],
    "changed-wash": alpha(amber[77], 0.06),
    "changed-wash-strong": alpha(amber[77], 0.16),
    error: red[64],
    "error-wash": alpha(red[64], 0.08),
    /** No green in dark: the inverted toast's badge is near-black. */
    ok: grey[19],
    "on-ok": grey[96],
    "ok-text": teal[86],
    "ok-wash": alpha(teal[86], 0.12),
    idle: grey[74],
  },
};

/**
 * The colour roles leaving while the panel's redesign lands, each mapped to the role its
 * consumers move onto, or `null` for one only dropped. `accent` splits: its focus uses
 * move to `focus`, the rest to `select`. Every rule test exempts a name here and holds the
 * others to the rule (`tokens.test.ts`), and DESIGN.md's "Retiring" list is this list
 * (`design-md.test.ts`). A name leaves `COLOR` and this list in the same change; once the
 * last one leaves, so does `RETIRING`.
 */
export const RETIRING = {
  "sunk-hover": "hover",
  "line-faint": "faint",
  "tree-ink": "icon",
  "rule-strong": "stroke",
  divider: "hairline",
  band: "logo",
  "on-band": "on-logo",
  shown: "chosen",
  "on-shown": "on-chosen",
  accent: ["focus", "select"],
  link: "select-text",
  "link-wash": "select-wash",
  "link-edge": "select-edge",
  "ok-bg": "ok-wash",
  "ok-fg": "ok-text",
  "switch-off": "stroke",
  "switch-on": "chosen",
  held: "idle",
  alert: "error",
  "warn-fg": "changed-text",
  "warn-bg": "changed-wash-strong",
  "warn-dot": "changed",
  "warn-wash": "changed-wash",
  "warn-muted": "muted",
  "warn-edge": "error",
  "map-dot": "grid",
  "on-check": "on-chosen",
  toast: "inverse",
  "on-toast": "on-inverse",
  "toast-muted": "on-inverse-muted",
  "copied-badge": "ok",
  "popover-edge": "edge",
  "shown-edge": null,
  "revision-line": null,
  "revision-text": null,
  "tools-wash": null,
  "warn-rule": null,
  "toast-edge": null,
  "band-hover": null,
  "copied-bg": null,
  "copied-fg": null,
  "copied-edge": null,
  "copied-rule": null,
} as const satisfies Partial<Record<ColorRole, string | readonly [string, string, ...string[]] | null>>;

export type RetiringRole = keyof typeof RETIRING;

/** Depth by theme: a surface's lift, and the collapsed pill's edge. Each key is its custom property's name. */
const LIGHT_SHADOW = {
  shadow: "0 0 0 1px rgba(27, 34, 32, 0.05), 0 1px 2px rgba(27, 34, 32, 0.06), 0 4px 12px rgba(27, 34, 32, 0.04)",
  "tile-shadow": "inset 0 0 0 1px rgba(27, 34, 32, 0.08), 0 1px 2px rgba(27, 34, 32, 0.05)",
  "site-shadow": "0 0 0 1px rgba(27, 34, 32, 0.06), 0 1px 2px rgba(27, 34, 32, 0.05)",
  "raised-shadow": "0 0 0 1px rgba(27, 34, 32, 0.06), 0 1px 2px rgba(27, 34, 32, 0.14)",
  "primary-shadow": "inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 1px 2px rgba(27, 34, 32, 0.25)",
  "popover-shadow": "0 0 0 1px rgba(27, 34, 32, 0.08), 0 16px 40px rgba(27, 34, 32, 0.18), 0 2px 6px rgba(27, 34, 32, 0.08)",
  "toast-shadow": "0 8px 24px rgba(27, 34, 32, 0.28)",
  "overlay-shadow": "0 12px 36px rgba(27, 34, 32, 0.22), 0 2px 6px rgba(27, 34, 32, 0.1)",
  /** The collapsed pill is flat, as the reference draws it: in light, no edge at all. */
  "launcher-edge": "none",
  // The redesign's lifts, beside the old ones until their consumers move. A lift may carry a
  // faint ring of its own; a part's ring without a lift (a chip's, a well's, a tag's) is drawn
  // by `edge` or `hairline`. Keys, hovers and the armed tile take none.
  /**
   * What stands in the window: cards, header tiles, the footer, start tiles, call-site cards,
   * a secondary button and the hint. In light only, since dark separates parts by fill.
   */
  "lift-card": `0 0 0 1px ${alpha(pine[24], 0.06)}, 0 1px 2px ${alpha(pine[24], 0.05)}`,
  /** A popover, standing on the footer. */
  "lift-popover": `0 0 0 1px ${alpha(pine[24], 0.08)}, 0 16px 40px ${alpha(pine[24], 0.18)}, 0 2px 6px ${alpha(pine[24], 0.08)}`,
  /** What floats over the page: the sheet and the pill. */
  "lift-window": `0 0 0 1px ${alpha(pine[24], 0.08)}, 0 16px 40px ${alpha(pine[24], 0.12)}, 0 2px 6px ${alpha(pine[24], 0.05)}`,
  /** The inverted bars: the toast and the undo bar. */
  "lift-bar": `0 8px 24px ${alpha(pine[24], 0.28)}`,
  /** The switch's thumb. */
  "lift-thumb": `0 1px 2px ${alpha(pine[24], 0.25)}`,
} as const;

export type ShadowRole = keyof typeof LIGHT_SHADOW;

export const SHADOW: Record<Theme, Record<ShadowRole, string>> = {
  light: LIGHT_SHADOW,
  dark: {
    shadow: "0 0 0 1px rgba(255, 255, 255, 0.06), 0 1px 2px rgba(0, 0, 0, 0.3), 0 4px 12px rgba(0, 0, 0, 0.25)",
    "tile-shadow": "inset 0 0 0 1px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.3)",
    "site-shadow": "0 0 0 1px rgba(255, 255, 255, 0.07), 0 1px 2px rgba(0, 0, 0, 0.3)",
    "raised-shadow": "0 0 0 1px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4)",
    "primary-shadow": "inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 1px 2px rgba(0, 0, 0, 0.4)",
    "popover-shadow": "0 0 0 1px rgba(255, 255, 255, 0.08), 0 16px 40px rgba(0, 0, 0, 0.5), 0 2px 6px rgba(0, 0, 0, 0.3)",
    "toast-shadow": "0 8px 24px rgba(0, 0, 0, 0.5)",
    "overlay-shadow": "0 12px 36px rgba(0, 0, 0, 0.55), 0 2px 6px rgba(0, 0, 0, 0.3)",
    /** In dark, a hairline keeps the flat pill apart from a dark page. A filter, so it follows the outline, fillets and all. */
    "launcher-edge": "drop-shadow(0 0 0.5px rgba(255, 255, 255, 0.35))",
    "lift-card": "none",
    /** Always downward, a ring inside and one deep drop. */
    "lift-popover": `inset 0 0 0 1px ${alpha(grey[100], 0.07)}, 0 16px 40px #0000008C`,
    "lift-window": `inset 0 0 0 1px ${alpha(grey[100], 0.07)}, 0 24px 60px #00000073`,
    "lift-bar": "none",
    "lift-thumb": "none",
  },
};

/**
 * The family Geist Mono is registered under on the host's document (`registerFonts()`, in
 * `surface/fonts/`), named so no host's own Geist Mono ("Geist Mono", "GeistMono") ever meets it.
 */
export const MONO_FACE = "__loupe-Geist Mono";

/**
 * Sans is the system's. Mono is Geist Mono, the face the panel registers on the document,
 * which a shadow root draws in; the system's mono stands behind it for a glyph the face lacks
 * (⌥, ⌘) and for the pill, which never registers it.
 */
export const FONT = {
  sans: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif`,
  mono: `"${MONO_FACE}", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace`,
} as const;

/**
 * A font size from the type scale, written in px at the browser's default 16px text.
 * `rem` would read the app's root size, so the unit is the host's own `medium` (the
 * reader's default) over 16: `--loupe-px` is registered as a <length>, so it resolves
 * once on the host and nested sizes never compound (typography review 2026-11-20).
 * Unregistered (an older browser, jsdom), it stays 1px and every size is as written.
 */
export const size = (px: number) => `calc(var(--loupe-px) * ${px})`;

/** One step of the type scale, in px at the browser's default 16px text. */
export interface TypeStyle {
  family: keyof typeof FONT;
  weight: number;
  /** Font size in px; written through `size()`, so it follows the reader's default. */
  size: number;
  /** Line height in px; written as its ratio to the size, so it scales with it. */
  lineHeight: number;
  /** Letter spacing, in em: a retiring step's alone, since the scale sets none. */
  tracking?: string;
  /** Tabular figures: a counted or keyed number. */
  tabular?: boolean;
  /** Set in capitals: a retiring step's alone, since the scale sets none. */
  uppercase?: boolean;
}

/**
 * The type scale, per DESIGN.md "Typography": twelve steps, then the five in `RETIRING_STEPS`
 * that wait for their last consumer. One line height per size, 400 to read, 500 for names and
 * controls, 600 for the headline alone; no tracking, no capitals, and nothing under 11px.
 */
export const TYPE = {
  /** The selected Instance's visible name, in full. Balanced. */
  headline: { family: "sans", weight: 600, size: 17, lineHeight: 22 },
  /** Card and section titles, the scope's name, "Inspect only · 6". */
  title: { family: "sans", weight: 500, size: 14, lineHeight: 18 },
  /** The base text: hints, checkbox rows, a text field's value. */
  body: { family: "sans", weight: 400, size: 13, lineHeight: 18 },
  /** Buttons 36px high (Copy Proposal, the primary button), a toast's title. */
  bodyStrong: { family: "sans", weight: 500, size: 13, lineHeight: 18 },
  /** Buttons 28px high, Widen, the count toggle. */
  control: { family: "sans", weight: 500, size: 12, lineHeight: 17 },
  /** Option chips, a field's hint or error, a refused copy's reason, every explanatory paragraph. */
  small: { family: "sans", weight: 400, size: 12, lineHeight: 17 },
  /** Field labels, the "Inside" label, status chips. */
  label: { family: "sans", weight: 500, size: 11, lineHeight: 16 },
  /** Counts beside titles, legend labels, a tag's words. */
  meta: { family: "sans", weight: 400, size: 11, lineHeight: 16 },
  /** A text field on a touch screen: 16px or more, so the browser doesn't zoom in on focus. */
  fieldTouch: { family: "sans", weight: 400, size: 16, lineHeight: 22 },
  /** Prop, flag and call-site names, in mono. */
  codeName: { family: "mono", weight: 500, size: 13, lineHeight: 18 },
  /** Call sites, change lines, values, a component's ×N: what an engineer would paste. */
  mono: { family: "mono", weight: 400, size: 12, lineHeight: 17 },
  /** file:line, keys, a prop's reason, "picked", the Proposal's text. */
  monoSmall: { family: "mono", weight: 400, size: 11, lineHeight: 16 },
  /** Retiring: the footer's change count. */
  figure: { family: "sans", weight: 600, size: 20, lineHeight: 24, tabular: true },
  /** Retiring: "What do you want to change?" at the list's start. Balanced. */
  hero: { family: "sans", weight: 600, size: 20, lineHeight: 26 },
  /** Retiring: the number inside a delta, 9px. */
  delta: { family: "sans", weight: 700, size: 9, lineHeight: 9, tabular: true },
  /** Retiring: the page after the wordmark and beside the component's name, the "app" tag on a chip, a chip's count. */
  annotation: { family: "mono", weight: 400, size: 10, lineHeight: 14, tracking: "0.04em", uppercase: true },
  /** Retiring: the held chip in the footer, 10px mono at 500. */
  chip: { family: "mono", weight: 500, size: 10, lineHeight: 14 },
} as const satisfies Record<string, TypeStyle>;

/**
 * The type steps leaving while the panel's redesign lands, each mapped to the step its
 * consumers move onto (`null` for one only dropped). Each still has a consumer, which moves
 * with its own part; the rules on the scale (no tracking, no capitals, the 11px floor) exempt
 * these alone (`typography.test.ts`), and DESIGN.md's "Retiring steps" list is this list
 * (`design-md.test.ts`). A step leaves `TYPE` and this list in the same change.
 */
export const RETIRING_STEPS = {
  figure: "title",
  hero: null,
  delta: "label",
  annotation: null,
  chip: ["label", "monoSmall"],
} as const satisfies Partial<Record<TypeRole, TypeRole | readonly [TypeRole, TypeRole, ...TypeRole[]] | null>>;

export type TypeRole = keyof typeof TYPE;

/** A line height as the unitless ratio the stylesheet writes: 18px on 13px is 1.3846. */
export const leading = (style: TypeStyle) => Number((style.lineHeight / style.size).toFixed(4));

/** A type step as a `font` shorthand: `500 calc(var(--loupe-px) * 12)/1.3333 system-ui, …`. */
export const font = (style: TypeStyle) => `${style.weight} ${size(style.size)}/${leading(style)} ${FONT[style.family]}`;

/** Space steps in px, per DESIGN.md's `spacing`: 1, 2, 4, 6, 8, 10, 12, 14 and 16. */
export const SPACE = {
  "3xs": 1,
  "2xs": 2,
  xs: 4,
  /** Between the sheet's cards, and from its edges. */
  sm: 6,
  md: 8,
  lg: 10,
  /** A card's text from its top. */
  xl: 12,
  /** A card's text from its left edge. */
  "2xl": 14,
  "3xl": 16,
} as const;

/** Corner radii in px, per DESIGN.md's `rounded`. A pill is any height, fully round. */
export const RADIUS = {
  /** The 3px edge in its hue that marks an open row of "On this page", on its outer side. */
  edge: 2,
  swatch: 3,
  /** The size tag on the page, the map's blocks. */
  "page-tag": 4,
  /** A checkbox, a key. */
  checkbox: 5,
  /** Option chips. */
  chip: 8,
  /** The page's outline. */
  ring: 8,
  /** The copy popover's fields. */
  field: 10,
  /** Wells, text fields, notices, call-site cards, the page map. */
  well: 12,
  /** Start tiles. */
  tile: 14,
  /** The status strip, the toast. */
  status: 14,
  /** Cards, the header, the footer, the copy popover. */
  card: 18,
  /** The sheet's left corners. */
  sheet: 24,
  /** Every button, tag, status chip and tool. */
  pill: 999,
  // The redesign's steps, beside the old names until their consumers move. A control's
  // corner follows its height; what touches a corner takes its parent's radius less the
  // padding between them.
  /** The open row's edge bar, the usage bar, square swatches. */
  "2xs": 2,
  /** The checkbox, the map's lit blocks, thumbnail blocks, the size tag on the page. */
  xs: 4,
  /** h20 parts: tags, status chips, keys, the logo tile, the change badge. */
  sm: 6,
  /** h28 parts: option chips, Widen, small buttons; the page's outline. */
  md: 8,
  /** h36 parts: text fields, wells, buttons with words. */
  lg: 10,
  /** Parts nested in a card: the pointed list row, call-site cards. */
  xl: 12,
  /** Everything in the window's corners: cards, header tiles, the footer, the bars, start tiles. */
  "2xl": 14,
  /** The window, the popovers, the peek's glass. */
  "3xl": 22,
  /** Round things only: dots, the switch, round buttons, the launcher pill. */
  full: 999,
} as const;

/**
 * Control heights in px. A control's corner follows its height: h20 takes `RADIUS.sm`, h28
 * `md`, h36 `lg`; the h48 bars sit in the window's corners, so they take `2xl`.
 */
export const HEIGHT = {
  /** Tags, status chips, keys, the logo tile, the change badge. */
  sm: 20,
  /** Option chips, Widen, Held open, small buttons, the split's chevron. */
  md: 28,
  /** Header tiles, text fields, the command well, buttons with words, Undo. */
  lg: 36,
  /** The footer, the toast, the undo bar. */
  xl: 48,
} as const;

/** Opacities, by why a thing is faded. */
export const OPACITY = {
  /** A hidden component's swatch: decoration, never text. */
  hidden: 0.6,
  /** The list under the Reset all confirm, only while it is `inert`: faded text fails contrast otherwise. */
  inert: 0.4,
} as const;

/** Durations in ms, by what moves. */
export const DURATION = {
  /** A colour or surface change under the pointer, a press. */
  hover: 120,
  /** The page map's blocks. */
  map: 140,
  /** Reduced motion: a fade in place of a move. */
  fade: 150,
  /** A fold's chevron, a mark's entrance, a switch's colour, the pill's opacity. */
  fold: 160,
  /** The toast's entrance, the switch's thumb. */
  toast: 180,
  /** The pill tucking into its side as the panel opens. */
  tuck: 160,
  /** The drawer closing on Hide, quicker than it opens. */
  close: 220,
  /** The pill sliding back out of its side once the panel has gone, and a transform's turn otherwise. */
  untuck: 240,
  /** The pill travelling to its place. */
  settle: 260,
  /** The drawer sliding out of the window's edge. */
  open: 300,
  /** The pill's liquid neck letting go of the window's edge. */
  release: 320,
  /** The page's marks fading once a change has shown what it reached. */
  quiet: 480,
} as const;

/** Easing curves, by how a thing moves. */
export const EASE = {
  out: "ease-out",
  in: "ease-in",
  /** The drawer: fast out of the edge, a long settle. */
  drawer: "cubic-bezier(0.32, 0.72, 0, 1)",
  /** Quick out and a soft landing: the pill travelling, tucking, the drawer closing. */
  land: "cubic-bezier(0.23, 1, 0.32, 1)",
  /** Slow at first, then fast: the neck thins, pinches, and its stubs pull back. */
  "in-out": "cubic-bezier(0.77, 0, 0.175, 1)",
  /** The switch's thumb. */
  thumb: "cubic-bezier(0.2, 0.8, 0.2, 1)",
} as const;

/** Custom properties as declarations: `{ ink: "#0A0A0A" }` → `--ink: #0A0A0A;`, one space between. */
export const declare = (properties: Readonly<Record<string, string>>): string =>
  Object.entries(properties)
    .map(([name, value]) => `--${name}: ${value};`)
    .join(" ");

const prefixed = (prefix: string, scale: Record<string, number | string>, unit = "") =>
  Object.fromEntries(Object.entries(scale).map(([name, value]) => [`${prefix}-${name}`, `${value}${unit}`]));

/** `monoSmall` → `mono-small`: a role's name as a custom property writes it. */
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/**
 * Each type step as a `font` shorthand, `--font-<role>`, for the primitives' real CSS
 * files (ADR 0003), which can't call `font()`. Case and figures stay with the rule; a
 * tracked step's tracking is `--tracking-<role>`, so the value lives in the token alone.
 */
export const TYPE_PROPERTIES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(TYPE).map(([role, style]) => [`font-${kebab(role)}`, font(style)])),
  ...Object.fromEntries(
    Object.entries(TYPE as Record<string, TypeStyle>)
      .filter(([, style]) => style.tracking !== undefined)
      .map(([role, style]) => [`tracking-${kebab(role)}`, style.tracking as string]),
  ),
};

/**
 * The host's custom properties for one theme: its colours and shadows. The light block
 * also carries what doesn't change with the theme (`--space-*`, `--radius-*`,
 * `--height-*`, `--opacity-*`, `--duration-*`, `--ease-*`, `--font-*`, `--tracking-*`): the dark block only overrides
 * the themed ones. A consumer's own properties follow the light block's (surface/ground.ts).
 */
export function hostDeclarations(theme: Theme): string {
  const themed = declare({ ...COLOR[theme], ...SHADOW[theme] });
  if (theme === "dark") return themed;
  const scales = declare({
    ...prefixed("space", SPACE, "px"),
    ...prefixed("radius", RADIUS, "px"),
    ...prefixed("height", HEIGHT, "px"),
    ...prefixed("opacity", OPACITY),
    ...prefixed("duration", DURATION, "ms"),
    ...prefixed("ease", EASE),
    ...TYPE_PROPERTIES,
  });
  return `${themed} ${scales}`;
}
