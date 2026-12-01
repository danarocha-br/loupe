// @vitest-environment jsdom
// The mono's face (surface/fonts/): Geist Mono, registered on the document once, under a
// family no host declares, and only by what imports `@loupe/ui/fonts`, never by the surface.
// jsdom has no Font Loading API: each test gives a document one of its own.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FONT, MONO_FACE } from "../../tokens.js";
import { cleanup, renderInSurface } from "../render.fixture.js";
import { GEIST_MONO_WOFF2 } from "./geist-mono.js";
import { MONO_WEIGHTS, registerFonts } from "./index.js";

/** A `FontFace` as the browser makes one: it keeps what it was given. */
class FakeFontFace {
  readonly loaded: Promise<this>;
  constructor(
    readonly family: string,
    readonly source: Uint8Array,
    readonly descriptors: FontFaceDescriptors,
    refused = false,
  ) {
    this.loaded = refused ? Promise.reject(new DOMException("refused", "SyntaxError")) : Promise.resolve(this);
  }
}

/**
 * A document's `fonts`, a set of faces. Chromium gives a family back quoted when it has a space;
 * a face whose bytes it refuses still goes in, and its `loaded` rejects later.
 */
function fontHost({ quoted = false, refused = false } = {}) {
  const faces: FakeFontFace[] = [];
  class Face extends FakeFontFace {
    constructor(family: string, source: Uint8Array, descriptors: FontFaceDescriptors) {
      super(quoted ? `"${family}"` : family, source, descriptors, refused);
    }
  }
  const fonts = {
    add: (face: FakeFontFace) => faces.push(face),
    delete: (face: FakeFontFace) => faces.splice(faces.indexOf(face), 1).length > 0,
    [Symbol.iterator]: () => faces[Symbol.iterator](),
  };
  const doc = { defaultView: { FontFace: Face }, fonts } as unknown as Document;
  return { doc, faces, Face };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("registerFonts", () => {
  it("adds Geist Mono to the document once, under Loupe's own family, at the weights it draws", () => {
    const { doc, faces } = fontHost();
    expect(registerFonts(doc)).toBe(true);
    expect(faces).toHaveLength(1);
    const [face] = faces;
    expect(face?.family).toBe("__loupe-Geist Mono");
    expect(face?.descriptors).toEqual({
      weight: "400 600",
      style: "normal",
      ascentOverride: "95.4%",
      descentOverride: "24.5%",
      lineGapOverride: "0%",
    });
    expect(MONO_WEIGHTS).toBe("400 600");
    // A second call, a second surface, a Fast Refresh: the face is there already.
    expect(registerFonts(doc)).toBe(true);
    expect(registerFonts(doc)).toBe(true);
    expect(faces).toHaveLength(1);
  });

  it("finds its face again when the browser gives its family back quoted", () => {
    const { doc, faces } = fontHost({ quoted: true });
    registerFonts(doc);
    registerFonts(doc);
    expect(faces).toHaveLength(1);
  });

  it("leaves a host's own Geist Mono alone, and never shares its name", () => {
    const { doc, faces, Face } = fontHost();
    for (const name of ["Geist Mono", "GeistMono", "__nextjs-Geist Mono"]) doc.fonts.add(new Face(name, new Uint8Array(), {}) as unknown as FontFace);
    registerFonts(doc);
    expect(faces.map((face) => face.family)).toEqual(["Geist Mono", "GeistMono", "__nextjs-Geist Mono", "__loupe-Geist Mono"]);
  });

  it("gives the face a woff2 from bytes, with no fetch", () => {
    const { doc, faces } = fontHost();
    vi.stubGlobal("fetch", vi.fn());
    registerFonts(doc);
    const source = faces[0]?.source as Uint8Array;
    expect(source).toBeInstanceOf(Uint8Array);
    // The woff2 signature, "wOF2", and about 9 KB of it.
    expect(String.fromCharCode(...source.subarray(0, 4))).toBe("wOF2");
    expect(source.length).toBeGreaterThan(5_000);
    expect(source.length).toBeLessThan(15_000);
    expect(source.length).toBe(atob(GEIST_MONO_WOFF2).length);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("is false where the browser has no Font Loading API, and the mono stays the system's", () => {
    expect(registerFonts(document)).toBe(false);
    expect(registerFonts({ defaultView: {}, fonts: { add() {} } } as unknown as Document)).toBe(false);
    expect(registerFonts({ defaultView: { FontFace: class {} } } as unknown as Document)).toBe(false);
  });

  it("is false when the browser refuses the face, and throws nothing at the host", () => {
    const doc = {
      defaultView: {
        FontFace: class {
          constructor() {
            throw new SyntaxError("refused");
          }
        },
      },
      fonts: { add() {}, [Symbol.iterator]: () => [][Symbol.iterator]() },
    } as unknown as Document;
    expect(registerFonts(doc)).toBe(false);
  });

  it("takes a face whose bytes the browser refuses off the document, so the next call tries again", async () => {
    const { doc, faces } = fontHost({ refused: true });
    expect(registerFonts(doc)).toBe(true);
    expect(faces).toHaveLength(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(faces).toEqual([]);
    expect(registerFonts(doc)).toBe(true);
    expect(faces).toHaveLength(1);
  });

  it("never throws, even at a document whose faces it can't read: the panel opens without its face", () => {
    const doc = { defaultView: { FontFace: FakeFontFace }, fonts: { add() {} } } as unknown as Document;
    expect(() => registerFonts(doc)).not.toThrow();
    expect(registerFonts(doc)).toBe(false);
  });
});

describe("the mono's family", () => {
  it("leads with the face, the system's mono behind it", () => {
    expect(MONO_FACE).toBe("__loupe-Geist Mono");
    expect(FONT.mono).toBe(`"__loupe-Geist Mono", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace`);
  });
});

describe("the surface alone", () => {
  it("registers no face: a surface draws in it only once something imports @loupe/ui/fonts", () => {
    const faces: unknown[] = [];
    vi.stubGlobal("FontFace", class {});
    Object.defineProperty(document, "fonts", { configurable: true, value: { add: (face: unknown) => faces.push(face), [Symbol.iterator]: () => faces[Symbol.iterator]() } });
    try {
      renderInSurface(<p>Hello</p>);
      expect(faces).toEqual([]);
    } finally {
      delete (document as { fonts?: unknown }).fonts;
    }
    // Nor does its module name the face's: the collapsed pill imports it, and never carries the bytes.
    const surface = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../index.tsx"), "utf8");
    expect(surface).not.toMatch(/from\s*["']\.\/fonts/);
  });
});
