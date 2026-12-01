// The face the surface's mono draws in, Geist Mono, registered on the host's document beside
// `registerTextScale()` (`../index.tsx`): a shadow root can't declare a face in Chromium or
// Firefox, but it draws in one its document holds, as `@property` too only works there.
//
// An entry of its own (`./fonts` in the package's exports), so the bytes load with whatever
// imports it and with nothing else: the Toolbar's panel imports it, and its collapsed pill,
// which imports the surface, never carries the face. Until it is registered, and for a glyph
// it lacks, `FONT.mono` falls back to the system's mono.
//
// From bytes, through the CSS Font Loading API: no fetch, so a host's CSP `font-src` never
// applies, and no `<style>` on the host's page. The face is `scripts/subset-geist-mono.sh`'s;
// its licence, `OFL.txt`, ships beside it.

import { MONO_FACE } from "../../tokens.js";
import { GEIST_MONO_WOFF2 } from "./geist-mono.js";

/** The weights the face draws: its axis, as the script cut it. 700 would draw as 600. */
export const MONO_WEIGHTS = "400 600";

/**
 * The face's vertical metrics, trimmed to a 1.2em content area. Geist 1.9's own, 1005 over 295,
 * make a 1.3em one, so a line that sets the mono beside the sans grows a pixel, and an inline
 * mono's box with it. 954 over 245 takes about 50 units off each side, so the baseline sits where
 * it did in every explicit line height; 954 rather than 955, since the browser rounds the ascent
 * and the descent each to a pixel, and at 11px 955 crosses the half and grows a Kbd a pixel.
 * With these, every box keeps the size the system's mono gave it.
 */
export const MONO_METRICS = { ascentOverride: "95.4%", descentOverride: "24.5%", lineGapOverride: "0%" } as const;

type FontWindow = Window & { FontFace?: typeof FontFace };

/** A face's family as the browser gives it back, which may be quoted. */
const family = (face: FontFace) => face.family.replace(/^(["'])(.*)\1$/, "$2");

/**
 * Registers Geist Mono on `doc` as `MONO_FACE`, once: a second call, a second surface or a Fast
 * Refresh finds it there and adds nothing. True once it is there, by this call or an earlier
 * one; false where the browser has no Font Loading API (jsdom), and the mono stays the system's.
 * It never throws: the panel loads it on its way to opening, and a face never stops the panel.
 */
export function registerFonts(doc: Document = document): boolean {
  const View = doc.defaultView as FontWindow | null;
  const fonts = (doc as Document & { fonts?: FontFaceSet }).fonts;
  if (typeof View?.FontFace !== "function" || typeof fonts?.add !== "function") return false;
  try {
    for (const face of fonts) if (family(face) === MONO_FACE) return true;
    const face = new View.FontFace(MONO_FACE, bytes(GEIST_MONO_WOFF2), { weight: MONO_WEIGHTS, style: "normal", ...MONO_METRICS });
    // Bytes the browser refuses: the system's mono draws, nothing reaches the host's console,
    // and the face leaves the document, so the next call tries again.
    face.loaded.catch(() => fonts.delete(face));
    fonts.add(face);
    return true;
  } catch {
    return false;
  }
}

/** Base64 to bytes. `atob` skips the line breaks the module wraps it in. */
function bytes(base64: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) out[at] = text.charCodeAt(at);
  return out;
}
