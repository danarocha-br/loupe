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
 * The ramps: the panel's palette in OKLCH, as steps named by hue and step, where a step's
 * number is about its lightness in percent, within a point (`grey[52]` is `oklch(0.5173 0 0)`);
 * the value says it exactly. Each converts to the same 8-bit sRGB its hex did (2026-12-19), so
 * nothing draws differently. The redesign's roles point at them,
 * the names kept from before among them. Only roles reach the host, so no component can
 * write a ramp step. Exported for the token tests alone (hue separation, and that no step is
 * declared on the host).
 * `stone` is light's warm surfaces and lines, `pine` light's ink fill; both are neutrals,
 * under 0.02 of chroma. The hued families sit at least 15° of OKLCH hue apart: one hue,
 * one meaning.
 */
export const RAMPS = {
  grey: {
    100: "oklch(1 0 0)", 96: "oklch(0.9612 0 0)", 84: "oklch(0.8328 0 0)", 74: "oklch(0.7316 0 0)", 69: "oklch(0.6797 0 0)", 62: "oklch(0.6234 0 0)", 57: "oklch(0.5795 0 0)",
    52: "oklch(0.5173 0 0)", 49: "oklch(0.4819 0 0)", 41: "oklch(0.4091 0 0)", 37: "oklch(0.3677 0 0)", 35: "oklch(0.3485 0 0)", 32: "oklch(0.3211 0 0)", 31: "oklch(0.3092 0 0)",
    29: "oklch(0.2891 0 0)", 27: "oklch(0.2686 0 0)", 26: "oklch(0.2562 0 0)", 24: "oklch(0.2435 0 0)", 23: "oklch(0.2264 0 0)", 20: "oklch(0.2002 0 0)", 19: "oklch(0.1913 0 0)",
    14: "oklch(0.1448 0 0)",
  },
  stone: { 98: "oklch(0.9756 0.0026 106.45)", 96: "oklch(0.9633 0.004 106.47)", 94: "oklch(0.9422 0.004 106.48)", 92: "oklch(0.9216 0.0055 95.1)", 81: "oklch(0.8142 0.0073 88.65)", 61: "oklch(0.6122 0.012 76.55)" },
  pine: { 73: "oklch(0.7315 0.009 168.65)", 33: "oklch(0.3304 0.0144 175.32)", 24: "oklch(0.2442 0.0108 176.21)" },
  blue: { 78: "oklch(0.7835 0.1035 229.89)", 62: "oklch(0.6146 0.136 244.76)", 57: "oklch(0.5676 0.1441 249.49)", 53: "oklch(0.5309 0.1328 249.79)" },
  amber: { 77: "oklch(0.7731 0.116 66.67)", 59: "oklch(0.5933 0.1285 64.13)", 49: "oklch(0.494 0.1093 66.91)" },
  red: { 64: "oklch(0.6374 0.1829 26.71)", 56: "oklch(0.557 0.1847 28.8)" },
  teal: { 86: "oklch(0.8563 0.1384 181.09)", 59: "oklch(0.5931 0.098 177.91)", 53: "oklch(0.5262 0.0935 178.34)" },
} as const;

const { grey, stone, pine, blue, amber, red, teal } = RAMPS;

/** A ramp step at an alpha: `alpha(pine[24], 0.08)` is `oklch(0.2442 0.0108 176.21 / 0.08)`. */
const alpha = (step: string, opacity: number) => step.replace(/\)$/, ` / ${opacity})`);

/** Colour by role, light. Each key is its custom property's name: `ink` is `--ink`. */
const LIGHT_COLOR = {
  /** Read-only text to copy: the command, the Proposal box, the identity's not-generated block. */
  well: stone[98],
  /** A content card: the Inspector, the list, notices, flags, the page map, the hint. */
  card: grey[100],
  /** A control set into a card: an option chip, a soft button, a tag, a thumbnail's well. */
  sunk: stone[96],
  /** Whatever the pointer is on, a row or a control. */
  hover: stone[94],
  /** Names and values: everything read first. */
  ink: grey[14],
  /** Secondary text: labels, an option at rest, explanations. */
  muted: grey[49],
  /** The quietest text: counts, file:line, notes, the legend. Still at text's 4.5:1 on every ground it sits on. */
  faint: grey[52],
  /** A quiet glyph: a file icon, a row's chevron, the hidden eye. */
  "icon-faint": grey[62],
  /** A 1px line between rows or sections. */
  rule: alpha(pine[24], 0.08),
  /** The window's ground, behind the cards. */
  ground: stone[98],
  /** The connectors and elbows of the identity's "Inside" tree. */
  tree: stone[81],
  /** The outline of what stands off the page or the panel: the Proposal's well, the page's tags, a secondary button in dark. */
  edge: alpha(pine[24], 0.08),
  /** The soft ring of a chip, a well, a tag or a thumbnail block. */
  hairline: alpha(pine[24], 0.08),
  /** The fill of the main action: the copy button, a popover's main button. */
  primary: pine[24],
  /** Words and glyphs on a `primary` fill. */
  "on-primary": grey[100],
  /** What is in hand: an armed tile's outline, the picking hint's dot. */
  select: blue[57],
  /** A key cap's ground. */
  kbd: stone[94],
  /** On the split copy button: its separator, and its chevron half under the pointer. */
  "on-primary-rule": alpha(grey[100], 0.18),
  /** On the split copy button: its chevron half at rest, and its main half under the pointer. */
  "on-primary-wash": alpha(grey[100], 0.22),
  // The roles new with the redesign. Above are the names kept from before, on ramp steps.
  /** A chrome tile: the header's tiles, the footer, start tiles, popovers and dialogs. */
  tile: grey[100],
  /** A surface standing on a card: a call-site card, a secondary button. */
  raised: grey[100],
  /** A block nested inside a card: the "Inside" tree, a scope's members. */
  nest: stone[98],
  /** A text field's ground. */
  field: grey[100],
  /** "On some": a value some of the Instances in view hold and others don't, other than the one that shows now. */
  mixed: stone[92],
  /** The ring of a `mixed` chip, and the legend's "On some" mark. */
  "mixed-edge": alpha(pine[24], 0.16),
  /** The empty part of a meter. */
  track: stone[92],
  /** The drawn page inside a start tile's thumbnail. */
  sketch: stone[92],
  /** A switch's thumb while it is off. */
  thumb: grey[100],
  /** The page map's blocks that aren't lit, parted by the card's colour. The smallest are drawn in `stroke`. */
  unlit: stone[92],
  /** Titles, headings and status words: quieter than `ink`, louder than `muted`. */
  "ink-soft": grey[37],
  /** A part's glyph: section and prop icons, the back chevron, a status chip's icon. */
  icon: grey[41],
  /** A control drawn as a bare glyph: close, theme, undo, a group's chevron. */
  tool: grey[49],
  /** The dot that marks the code's default value. */
  default: grey[57],
  /** The line or fill a part is found by: a field's ring, an unticked box, a switch's off track, a dashed tag. */
  stroke: stone[61],
  /** The page map's dotted grid. */
  grid: alpha(pine[24], 0.16),
  /** An action that moves the selection: Widen, Narrow, "keep their own values". */
  "select-text": blue[53],
  /** The selection's ground: the Widen chip, and selected text. */
  "select-wash": alpha(blue[78], 0.1),
  /** The selection's ring round the Widen chip, and the underline of "keep their own values". */
  "select-edge": alpha(blue[78], 0.45),
  /** The keyboard's focus ring and a focused field's edge. Holds 3:1 on every ground it sits on. */
  focus: blue[57],
  /** The glow round a focused field, in light only: transparent in dark. */
  "focus-wash": alpha(blue[57], 0.15),
  /** The soft wash 4px round a focused part, under its 1px `focus` ring (surface/ground.ts). */
  "focus-halo": alpha(blue[57], 0.15),
  /** The fill of the value that shows now, or of a control that is on: a chosen chip, a ticked box, a switch on. */
  chosen: pine[24],
  /** Words, ticks and a switch's thumb on a `chosen` fill. */
  "on-chosen": grey[100],
  /** Quieter words and marks on a `chosen` fill: the count in a chosen chip. */
  "on-chosen-muted": pine[73],
  /** Ink turned over, speaking over the panel: the toast, the undo bar, a tooltip, a change's number badge. */
  inverse: pine[24],
  /** Words and glyphs on an `inverse` fill. */
  "on-inverse": grey[100],
  /** Quieter words on an `inverse` fill: a bar's detail line, the peek's hint. */
  "on-inverse-muted": pine[73],
  /** The tile behind the Loupe mark in the header. */
  logo: pine[24],
  /** The lens on the `logo` tile. */
  "on-logo": grey[100],
  /** The collapsed pill, dark in both themes. */
  handle: pine[24],
  /** The lens on the collapsed pill. */
  "on-handle": grey[100],
  /** The collapsed pill under the pointer, a step lighter than `handle`. */
  "handle-hover": pine[33],
  /** The mark of a change: a prop's dot, the warn and reset glyphs, a pause glyph, the App's-value dashes. */
  changed: amber[59],
  /** The words that say what changed: was "ghost", "1 Instance changed", "Previewing". */
  "changed-text": amber[49],
  /** The ground of what a change holds: a changed row, a held record, a previewing flag. */
  "changed-wash": alpha(amber[77], 0.06),
  /** A pressed toggle that marks a change, such as a chip on a `changed-wash` row. */
  "changed-wash-strong": alpha(amber[77], 0.16),
  /** A failure's mark: its dot, glyph or ring. Never set as words. */
  error: red[56],
  /** The ground of a failure's row or notice. */
  "error-wash": alpha(red[64], 0.08),
  /** The badge of the toast's check: teal in light, near-black in dark. */
  ok: teal[59],
  /** The check on the `ok` badge. */
  "on-ok": grey[96],
  /** The words and icon of the "Supported" chip. */
  "ok-text": teal[53],
  /** The ground of the "Supported" chip. */
  "ok-wash": alpha(teal[86], 0.12),
  /** An Override that isn't applying now: the idle ring, the ring tag. */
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
    hover: grey[31],
    ink: grey[96],
    muted: grey[74],
    faint: grey[69],
    "icon-faint": grey[57],
    rule: alpha(grey[100], 0.07),
    ground: grey[23],
    tree: grey[41],
    edge: alpha(grey[100], 0.07),
    hairline: alpha(grey[100], 0.07),
    primary: grey[96],
    "on-primary": grey[19],
    select: blue[78],
    kbd: grey[32],
    "on-primary-rule": alpha(grey[19], 0.2),
    "on-primary-wash": alpha(grey[19], 0.12),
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
    /** Stronger in dark, where 15% of the ring's blue barely shows on the grounds. */
    "focus-halo": alpha(blue[62], 0.28),
    chosen: grey[96],
    "on-chosen": grey[19],
    "on-chosen-muted": grey[49],
    inverse: grey[96],
    "on-inverse": grey[19],
    "on-inverse-muted": grey[49],
    logo: grey[96],
    "on-logo": grey[19],
    /** Dark in both themes, as Paper draws the pill: not `logo`, which turns over. */
    handle: grey[23],
    "on-handle": grey[100],
    "handle-hover": grey[31],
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

/** Depth by theme: a surface's lift. Each key is its custom property's name. */
const LIGHT_SHADOW = {
  // The lifts. A lift may carry a faint ring of its own; a part's ring without a lift (a chip's,
  // a well's, a tag's) is drawn by `edge` or `hairline`. Keys, hovers and the armed tile take none.
  /** What stands in the window: cards, header tiles, the footer, start tiles, call-site cards, a secondary button, the hint. Light only, since dark separates parts by fill. */
  "lift-card": `0 0 0 1px ${alpha(pine[24], 0.06)}, 0 1px 2px ${alpha(pine[24], 0.05)}`,
  /** A popover or a dialog, standing over the footer. In dark, a ring inside and one deep drop downward. */
  "lift-popover": `0 0 0 1px ${alpha(pine[24], 0.08)}, 0 16px 40px ${alpha(pine[24], 0.18)}, 0 2px 6px ${alpha(pine[24], 0.08)}`,
  /** The sheet, docked or floating, standing off the page. */
  "lift-window": `0 0 0 1px ${alpha(pine[24], 0.08)}, 0 16px 40px ${alpha(pine[24], 0.12)}, 0 2px 6px ${alpha(pine[24], 0.05)}`,
  /** The collapsed pill, standing off the page: a ring and one drop. */
  "lift-handle": `0 0 0 1px ${alpha(pine[24], 0.08)}, 0 8px 24px ${alpha(pine[24], 0.12)}`,
  /** The inverted bars and tooltips. Light only. */
  "lift-bar": `0 8px 24px ${alpha(pine[24], 0.28)}`,
  /** A switch's thumb. Light only. */
  "lift-thumb": `0 1px 2px ${alpha(pine[24], 0.25)}`,
} as const;

export type ShadowRole = keyof typeof LIGHT_SHADOW;

export const SHADOW: Record<Theme, Record<ShadowRole, string>> = {
  light: LIGHT_SHADOW,
  dark: {
    "lift-card": "none",
    /** Always downward, a ring inside and one deep drop. */
    "lift-popover": `inset 0 0 0 1px ${alpha(grey[100], 0.07)}, 0 16px 40px oklch(0 0 0 / 0.55)`,
    "lift-window": `inset 0 0 0 1px ${alpha(grey[100], 0.07)}, 0 24px 60px oklch(0 0 0 / 0.45)`,
    /** A ring of white inside, and one deep drop. */
    "lift-handle": `inset 0 0 0 1px ${alpha(grey[100], 0.08)}, 0 12px 32px oklch(0 0 0 / 0.45)`,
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
}

/**
 * The type scale, per DESIGN.md "Typography": twelve steps. One line height per size, 400 to
 * read, 500 for names and controls, 600 for the headline alone; no tracking, no capitals, and
 * nothing under 11px.
 */
export const TYPE = {
  /** The selected Instance's visible name, in full, balanced. */
  headline: { family: "sans", weight: 600, size: 15, lineHeight: 22 },
  /** Card and section titles, the scope's name, "Inspect only · 6". */
  title: { family: "sans", weight: 500, size: 14, lineHeight: 18 },
  /** The base text: hints, checkbox rows, a text field's value. */
  body: { family: "sans", weight: 400, size: 13, lineHeight: 18 },
  /** 36px buttons (Copy Proposal, the primary button) and a toast's title. */
  bodyStrong: { family: "sans", weight: 500, size: 13, lineHeight: 18 },
  /** 28px buttons: Widen, the count toggle. */
  control: { family: "sans", weight: 500, size: 12, lineHeight: 17 },
  /** Option chips, a field's hint or error, a refused copy's reason, tooltips and every explanatory paragraph. */
  small: { family: "sans", weight: 400, size: 12, lineHeight: 17 },
  /** Field labels and status chips. */
  label: { family: "sans", weight: 500, size: 11, lineHeight: 16 },
  /** Counts beside titles, legend labels, the "Inside" label, a tag's words. */
  meta: { family: "sans", weight: 400, size: 11, lineHeight: 16 },
  /** A text field on a touch screen: 16px, so the browser doesn't zoom in on focus. No part reads this token: Field's `.css` sets the same size by hand. */
  fieldTouch: { family: "sans", weight: 400, size: 16, lineHeight: 22 },
  /** Prop, flag and call-site names, in mono. */
  codeName: { family: "mono", weight: 500, size: 13, lineHeight: 18 },
  /** Call sites, change lines, values, a component's ×N: what an engineer would paste. */
  mono: { family: "mono", weight: 400, size: 12, lineHeight: 17 },
  /** file:line, keys, a prop's reason, "picked", the props Inspect only names, the Proposal's text. */
  monoSmall: { family: "mono", weight: 400, size: 11, lineHeight: 16 },
} as const satisfies Record<string, TypeStyle>;

export type TypeRole = keyof typeof TYPE;

/** A line height as the unitless ratio the stylesheet writes: 18px on 13px is 1.3846. */
export const leading = (style: TypeStyle) => Number((style.lineHeight / style.size).toFixed(4));

/** A type step as a `font` shorthand: `500 calc(var(--loupe-px) * 12)/1.3333 system-ui, …`. */
export const font = (style: TypeStyle) => `${style.weight} ${size(style.size)}/${leading(style)} ${FONT[style.family]}`;

/** Space steps in px, per DESIGN.md's `spacing`: 1, 2, 4, 6, 8, 10, 12, 14 and 16. */
export const SPACE = {
  /** The smallest step: two lines of text that read as one. */
  "3xs": 1,
  /** Between the lines of one item. */
  "2xs": 2,
  /** Between a glyph and its words, and between parts that read as one. */
  xs: 4,
  /** Between a card's parts, and between parts in a row. */
  sm: 6,
  /** Between the sheet's cards and from its edges, a large button's gap, a field's top and bottom padding, between a row and its action. */
  md: 8,
  /** A button's and a chip's side padding, and the gap after a row's glyph. */
  lg: 10,
  /** A card's padding at its foot, and a field's side padding. */
  xl: 12,
  /** A card's text from its top and left edges, and a dialog's padding. */
  "2xl": 14,
  /** A large button's side padding. */
  "3xl": 16,
} as const;

/**
 * Corner radii in px, per DESIGN.md's `rounded`. A control's corner follows its height; what
 * touches a corner takes its parent's radius less the padding between them.
 */
export const RADIUS = {
  /** The usage bar, square swatches, the legend's dot for the default, the page map's small blocks. */
  "2xs": 2,
  /** The checkbox, the page map's blocks, thumbnail blocks. */
  xs: 4,
  /** 20px parts: tags, status chips, keys, the logo tile, the change badge, tooltips. */
  sm: 6,
  /** 28px parts: option chips, md buttons (Widen, Keep, Discard, a tool), the page's outline and its tags. */
  md: 8,
  /** 36px parts: text fields, wells, lg buttons (the primary, secondary, Undo, the copy button). */
  lg: 10,
  /** Parts nested in a card: call-site cards. */
  xl: 12,
  /** Everything in the window's corners: cards, header tiles, the footer, the bars, start tiles. */
  "2xl": 14,
  /** The window, popovers and dialogs, the peek's glass. */
  "3xl": 22,
  /** Round things only: dots, the switch, the launcher pill. */
  full: 999,
} as const;

/**
 * Control heights in px. A control's corner follows its height: h20 takes `RADIUS.sm`, h28
 * `md`, h36 `lg`; the h48 bars sit in the window's corners, so they take `2xl`.
 */
export const HEIGHT = {
  /** Tags, status chips, keys, the logo tile, the change badge. Takes `radius-sm`. */
  sm: 20,
  /** Option chips, md buttons (Widen, Held open, Keep, Discard, a tool), which take `radius-md`, and the split button's chevron, which takes `radius-sm`. */
  md: 28,
  /** Header tiles, which take `radius-2xl`, and text fields, the command well and lg buttons (the primary, secondary, Undo, the copy button), which take `radius-lg`. */
  lg: 36,
  /** The footer, the toast, the undo bar. Takes `radius-2xl`. */
  xl: 48,
} as const;

/** Opacities, by why a thing is faded. */
export const OPACITY = {
  /** An inspect-only component's swatch and usage-bar share, greyed with its name: decoration, never text. */
  hidden: 0.6,
  /** The list under the Reset all confirm, only while it is `inert`: faded text fails contrast otherwise. */
  inert: 0.4,
} as const;

/** Durations in ms, by what moves. */
export const DURATION = {
  /** A colour or surface change under the pointer, a press, a checkbox giving to one. */
  hover: 120,
  /** Reduced motion: a fade in place of a move. */
  fade: 150,
  /** A fold's chevron and what it opens on, a mark's entrance, a switch's colour, the pill's opacity. */
  fold: 160,
  /** The toast's entrance, a checkbox's tick. */
  toast: 180,
  /** The pill tucking into its side as the panel opens. */
  tuck: 160,
  /** The drawer closing on Hide, quicker than it opens. */
  close: 220,
  /** The pill sliding back out of its side once the panel has gone, and a transform's turn otherwise. */
  untuck: 240,
  /** The pill travelling to its place. */
  settle: 260,
  /** The drawer sliding out of the window's edge, and the sheet's height when its mode switches. */
  open: 300,
  /** The pill's liquid neck letting go of the window's edge. */
  release: 320,
  /** The page's marks fading once a change has shown what it reached. */
  quiet: 480,
  /** A switch's thumb crossing its track, its spring's settle and all, and the drop it draws in; a chip group's fill travelling. */
  flip: 320,
  /** A checkbox's drop spreading to its walls, its spring's settle and all; a reach dot filling; a change number popping. */
  check: 320,
  /** The fill pulling off a checkbox's walls, quicker than it arrived. */
  uncheck: 220,
  /** Between one and the next of a run that changes in turn: the reach dots. */
  stagger: 60,
} as const;

/** Easing curves, by how a thing moves. */
export const EASE = {
  /** The default: a colour or surface change, and most things arriving. */
  out: "ease-out",
  /** Something leaving: a tick wiped off, the page's marks going quiet. */
  in: "ease-in",
  /** The drawer: fast out of the edge, a long settle; and the sheet's height when its mode switches. */
  drawer: "cubic-bezier(0.32, 0.72, 0, 1)",
  /** Quick out and a soft landing: the pill travelling and tucking, the drawer closing, a checkbox's tick. */
  land: "cubic-bezier(0.23, 1, 0.32, 1)",
  /** Slow at first, then fast: the pill's neck thins, pinches, and its stubs pull back. */
  "in-out": "cubic-bezier(0.77, 0, 0.175, 1)",
  /** A spring: a twentieth past its place, then back (damping 0.7). A checkbox's drop and its box let go, a switch's thumb, a chip group's leading edge, a reach dot's fill, a change number's pop. */
  elastic: "linear(0, 0.063, 0.208, 0.383, 0.556, 0.707, 0.829, 0.919, 0.981, 1.019, 1.039, 1.046, 1.044, 1.039, 1.031, 1.023, 1.015, 1.009, 1.005, 1.002, 1, 0.998, 0.998, 0.998, 0.998, 0.998, 0.999, 0.999, 1)",
} as const;

/** Custom properties as declarations: `{ ink: "oklch(0.1448 0 0)" }` → `--ink: oklch(0.1448 0 0);`, one space between. */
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
 * files (ADR 0003), which can't call `font()`. Figures stay with the rule.
 */
export const TYPE_PROPERTIES: Record<string, string> = Object.fromEntries(
  Object.entries(TYPE).map(([role, style]) => [`font-${kebab(role)}`, font(style)]),
);

/**
 * The host's custom properties for one theme: its colours and shadows. The light block
 * also carries what doesn't change with the theme (`--space-*`, `--radius-*`,
 * `--height-*`, `--opacity-*`, `--duration-*`, `--ease-*`, `--font-*`): the dark block only overrides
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
