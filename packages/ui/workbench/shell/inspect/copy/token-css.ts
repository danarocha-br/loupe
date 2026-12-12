// A token as the CSS of a swap writes it. One plain module, so the control that records a swap
// (`../tweaks/swaps.ts`) and the engine that writes it (`css-source.ts`, on the page and on the dev
// server) can't disagree on the form.
//
// Never shipped, nothing from Loupe.

/** A token as CSS writes it: `var(--space-xl)`. */
export const tokenCss = (token: string): string => `var(--${token})`;

/** The token a value is, written alone as CSS writes it: `space-xl` for `var(--space-xl)`; undefined for anything else. */
export const tokenOfCss = (css: string): string | undefined => /^var\(--([\w-]+)\)$/.exec(css)?.[1];
