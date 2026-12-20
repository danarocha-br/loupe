// The ground every layer stands on: the stylesheet's `tokens` layer (ADR 0003, 0010). The
// host's custom properties from the tokens, light by default and dark under
// `data-loupe-theme="dark"`, and the elements' defaults, each rule with its reason. It lives
// in a shadow root, so the app's CSS can't reach it and none of it reaches the app. It
// declares no face: a shadow root can't, and the mono's is registered on the document
// (`fonts/`).

import { declare, hostDeclarations } from "../tokens.js";

/** On the host: `light` or `dark`. Loupe's own name, so an app's `[data-theme]` CSS never matches it. */
export const THEME_ATTRIBUTE = "data-loupe-theme";

/** On the host for the one frame a theme switch lands in: every transition is off. */
export const SWITCHING_ATTRIBUTE = "data-loupe-switching";

/** On the host once the text-size unit is registered (`registerTextScale()`): sizes then follow the reader's default. */
export const SCALE_ATTRIBUTE = "data-loupe-scale";

/** A consumer's own custom properties, by name without the `--`: the same in either theme. */
export type HostProperties = Readonly<Record<string, string>>;

/**
 * The ground every layer stands on, the stylesheet's \`tokens\` layer (surface/): the host's
 * custom properties from tokens.ts, and the elements' defaults. In a layer below the
 * primitives, so a reset here (\`button { padding: 0 }\`) never undoes a primitive's rule.
 *
 * \`properties\` are the consumer's own named values, the same in either theme (Loupe's
 * page marks and map hues, ADR 0011): declared on the host after the system's, in the
 * light block, which holds every value that doesn't change with the theme.
 */
export const ground = (properties: HostProperties = {}): string => {
  const own = Object.keys(properties).length > 0 ? ` ${declare(properties)}` : "";
  return `
/* Left to right in any app: \`all\` leaves direction alone, so an RTL page would half-mirror the panel. App text keeps dir="auto". */
:host { all: initial; direction: ltr; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; --loupe-px: 1px; ${hostDeclarations("light")}${own} color-scheme: light; }
/* The reader's default text size, over 16: \`all: initial\` left the host at \`medium\`. */
:host([data-loupe-scale]) { --loupe-px: calc(1em / 16); }
:host([data-loupe-theme="dark"]) { ${hostDeclarations("dark")} color-scheme: dark; }
/* Every box is sized with its border and padding, as every layer measures it. */
* { box-sizing: border-box; }
/* Selected text in the panel's own tint, not the app's or the browser's. */
::selection { background: var(--select-wash); }
/* The frame a theme lands in (surface/ useTheme): every colour easing at once would smear the switch. Important, so no layer's transition outlasts it. */
:host([data-loupe-switching]) * { transition: none !important; }
/* Words for a screen reader alone. A class, as the platform's idiom: any layer's part can carry it, and it means the same everywhere. */
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
/* Paragraphs and headings keep no browser margin: the cards space them. */
p { margin: 0; }
h2, h3 { margin: 0; }
/* A heading's default, in the tokens layer: a primitive's or a pattern's own rule for its heading wins over it. */
h2, h3 { font: var(--font-title); color: var(--ink); }
/* A button is bare until a primitive or a pattern draws it, and takes its text from where it sits. */
button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; -webkit-tap-highlight-color: transparent; }
button:disabled { cursor: default; opacity: 0.45; }
/*
 * Focus shows the same ring everywhere: a 1px \`focus\` outline on the part's edge, and a soft wash 4px round it under
 * the ring (\`focus-halo\`). A part that draws a box-shadow of its own lays the halo beside it in its own focus rule; one
 * whose ring is inside its edge offsets it -1px and draws the halo inset. Forced colours drop the wash and draw
 * the outline 2px, in the system's colour: the halo goes transparent, since a part that keeps its own colours
 * (\`forced-color-adjust: none\`) keeps its box-shadow too (forced-colors.test.ts).
 */
:focus-visible { outline: 1px solid var(--focus); outline-offset: 0; box-shadow: 0 0 0 4px var(--focus-halo); }
@media (forced-colors: active) { :focus-visible { outline-width: 2px; --focus-halo: transparent; } }
`;
};

/** The system's ground alone: no consumer's properties. */
export const GROUND_CSS: string = ground();
