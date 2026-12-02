import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COLOR, type ColorRole, FONT, HEIGHT, OPACITY, RADIUS, RETIRING, RETIRING_STEPS, SPACE, TYPE, type TypeStyle } from "@loupe/ui/tokens";
import { MAP_HUES, PAGE, PAGE_TYPE } from "@loupe/patterns/tokens";

// DESIGN.md stays written by hand; this only checks that its front matter says what the module does.

type Value = string | number;
type FrontMatter = { [key: string]: Value | FrontMatter };

/** The front matter's nested maps of scalars: enough YAML for DESIGN.md, which has no lists. */
function frontMatter(markdown: string): FrontMatter {
  const [, yaml = ""] = markdown.split(/^---$/m);
  const root: FrontMatter = {};
  const stack: { indent: number; map: FrontMatter }[] = [{ indent: -1, map: root }];
  for (const line of yaml.split("\n")) {
    const match = /^( *)([^:\s][^:]*):(?: (.*))?$/.exec(line);
    if (!match) continue;
    const [, spaces = "", key = "", raw] = match;
    while ((stack.at(-1)?.indent ?? -1) >= spaces.length) stack.pop();
    const parent = (stack.at(-1) as { map: FrontMatter }).map;
    if (raw === undefined || raw === "") {
      const map: FrontMatter = {};
      parent[key] = map;
      stack.push({ indent: spaces.length, map });
    } else {
      parent[key] = raw.startsWith('"') ? (JSON.parse(raw) as string) : Number.isNaN(Number(raw)) ? raw : Number(raw);
    }
  }
  return root;
}

const markdown = readFileSync(new URL("../../DESIGN.md", import.meta.url), "utf8");
const design = frontMatter(markdown);
const section = (name: string) => design[name] as Record<string, Value>;
const camel = (kebab: string) => kebab.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** The module's value for a DESIGN.md colour name: `ink`, `ink-dark`, `page-on-band-muted` (PAGE.onBandMuted), `map-hue-3`. */
function moduleColor(name: string): string | undefined {
  const hue = /^map-hue-(\d+)$/.exec(name);
  if (hue) return MAP_HUES[Number(hue[1])];
  if (name.startsWith("page-")) return (PAGE as Record<string, string>)[camel(name.slice("page-".length))];
  if (name.endsWith("-dark")) return COLOR.dark[name.slice(0, -"-dark".length) as ColorRole];
  return COLOR.light[name as ColorRole];
}

describe("DESIGN.md's front matter agrees with the tokens module", () => {
  it("gives every colour the module's value", () => {
    const colors = section("colors");
    const disagreeing = Object.entries(colors).filter(([name, value]) => moduleColor(name) !== value);
    expect(disagreeing.map(([name, value]) => `${name}: ${value} (module: ${moduleColor(name) ?? "none"})`)).toEqual([]);
  });

  it("lists every role, light and dark, every page mark and every map hue", () => {
    // Only what reaches the host: each role as `<role>` and `<role>-dark`, then the page's marks and the map's hues, which ignore the theme.
    const names = Object.keys(section("colors"));
    const expected = [
      ...Object.keys(COLOR.light),
      ...Object.keys(COLOR.dark).map((role) => `${role}-dark`),
      ...Object.keys(PAGE).map((key) => `page-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`),
      ...MAP_HUES.map((_, index) => `map-hue-${index}`),
    ];
    expect(expected.filter((name) => !names.includes(name))).toEqual([]);
  });

  it("names only keys that exist in every {colors.x}, {rounded.x}, {spacing.x} and {typography.x}", () => {
    const strings = (node: Value | FrontMatter): string[] =>
      typeof node === "object" ? Object.values(node).flatMap(strings) : typeof node === "string" ? [node] : [];
    const references = strings(design).flatMap((value) => [...value.matchAll(/\{(colors|rounded|spacing|typography)\.([^}]+)\}/g)]);
    expect(references.length).toBeGreaterThan(0);
    const dangling = references.filter(([, scale = "", key = ""]) => !Object.hasOwn(section(scale) ?? {}, key)).map(([reference]) => reference);
    expect(dangling).toEqual([]);
  });

  it.each([
    ["rounded", RADIUS],
    ["spacing", SPACE],
    ["height", HEIGHT],
  ] as const)("writes the same %s scale", (name, scale) => {
    const written = Object.fromEntries(Object.entries(scale).map(([key, px]) => [key, `${px}px`]));
    expect(section(name)).toEqual(written);
  });

  it("writes the same opacities", () => {
    // Unitless, so the front matter writes them as numbers.
    expect(section("opacity")).toEqual({ ...OPACITY });
  });

  it("writes the same type scale, then the page's own steps", () => {
    // The system's steps by role, then the Toolbar's (`PAGE_TYPE`) as `page-<name>`, like its colours.
    const steps: [string, TypeStyle][] = [
      ...Object.entries(TYPE),
      ...Object.entries(PAGE_TYPE).map(([name, style]): [string, TypeStyle] => [`page-${name}`, style]),
    ];
    const written = Object.fromEntries(
      steps.map(([role, style]) => [
        role.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
        {
          fontFamily: FONT[style.family],
          fontSize: `${style.size}px`,
          fontWeight: style.weight,
          // A step whose line is its size is written unitless.
          lineHeight: style.lineHeight === style.size ? 1 : `${style.lineHeight}px`,
          ...(style.tabular ? { fontFeature: '"tnum"' } : {}),
        },
      ]),
    );
    expect(section("typography")).toEqual(written);
  });
});

/**
 * One of DESIGN.md's retiring lists, under its heading ("Retiring" in Colors, "Retiring steps" in
 * Typography), as `RETIRING` writes it: `- \`old\` → \`new\``, a split's successors one after
 * another, or `- \`old\`: dropped`.
 */
function retiringList(text: string, heading: string): Record<string, string | string[] | null> {
  const [, body = ""] = new RegExp(`^### ${heading}$([\\s\\S]*?)^#`, "m").exec(text) ?? [];
  const list: Record<string, string | string[] | null> = {};
  for (const line of body.split("\n").filter((row) => row.startsWith("- `"))) {
    const [name = "", ...successors] = [...line.matchAll(/`([^`]+)`/g)].map(([, word]) => word as string);
    list[name] = line.includes("→") ? (successors.length === 1 ? (successors[0] as string) : successors) : null;
  }
  return list;
}

describe("DESIGN.md's Colors", () => {
  it("lists every name leaving, each onto its successor, as RETIRING does", () => {
    const expected = Object.fromEntries(Object.entries(RETIRING).map(([name, successor]) => [name, typeof successor === "string" || successor === null ? successor : [...successor]]));
    expect(retiringList(markdown, "Retiring")).toEqual(expected);
  });
});

describe("DESIGN.md's Typography", () => {
  it("lists every step leaving, each onto its successors, as RETIRING_STEPS does, in the names the front matter writes", () => {
    const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const expected = Object.fromEntries(
      Object.entries(RETIRING_STEPS).map(([name, successor]) => [
        kebab(name),
        // No step left leaves onto several, but RETIRING_STEPS still allows it: the list then names each.
        successor === null ? null : Array.isArray(successor) ? successor.map(kebab) : kebab(successor),
      ]),
    );
    expect(retiringList(markdown, "Retiring steps")).toEqual(expected);
  });
});
