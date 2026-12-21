import { readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { callSiteId, instanceId, MODULE_SCOPE, pageAnchor, unanchoredId } from "../call-site.js";
import { loaderContext } from "../loader-runtime.js";
import { stateSiblingName } from "../state-prop.js";
import { transform } from "../transform.js";
import { HOSTILE, OUTSIDE_ANCHOR } from "./hostile.fixture.js";
import {
  CUT_MARK,
  capText,
  codeName,
  codeSpan,
  designerValue,
  escapeInvisible,
  isName,
  jsonBlock,
  NAME_PATTERNS,
  type NameKind,
  nameInJson,
  oneLine,
  PAGE_TEXT_IN_JSON,
  PAGE_TEXT_IN_LINE,
  pageText,
  pageValue,
  urlInProposal,
} from "./strings.js";

const ROOT = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.."));
const APP = path.join(ROOT, "fixture/app");
const SCHEMA = JSON.parse(readFileSync(path.join(ROOT, "packages/loupe/proposal.schema.json"), "utf8")) as {
  $defs: Record<string, { anyOf?: { pattern?: string }[] }>;
};

/** Every character a line must never hold raw: controls but the line break, DEL and C1, direction controls, the two separators. */
const RAW = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;

describe("page text", () => {
  it("is a JSON string on one line", () => {
    expect(pageText("Invite")).toBe('"Invite"');
    expect(pageText(HOSTILE.lineBreaks)).toBe(JSON.stringify(HOSTILE.lineBreaks));
    expect(pageText(HOSTILE.lineBreaks)).not.toContain("\n");
  });

  it("is cut at 80 characters in a line, with the mark after the quote", () => {
    expect(pageText(HOSTILE.long)).toBe(`"${"L".repeat(PAGE_TEXT_IN_LINE)}"${CUT_MARK}`);
    expect(pageText("x".repeat(PAGE_TEXT_IN_LINE))).toBe(`"${"x".repeat(PAGE_TEXT_IN_LINE)}"`);
    // Already cut in the JSON: the mark shows though it fits.
    expect(pageText("short", true)).toBe(`"short"${CUT_MARK}`);
  });

  it("never cuts a character in two", () => {
    const text = `${"x".repeat(PAGE_TEXT_IN_LINE - 1)}😀😀`;
    expect(pageText(text)).toBe(`"${"x".repeat(PAGE_TEXT_IN_LINE - 1)}😀"${CUT_MARK}`);
    expect(capText("😀".repeat(PAGE_TEXT_IN_JSON + 1))).toEqual({ text: "😀".repeat(PAGE_TEXT_IN_JSON), cut: true });
    expect(capText("😀".repeat(PAGE_TEXT_IN_JSON))).toEqual({ text: "😀".repeat(PAGE_TEXT_IN_JSON), cut: false });
    // A joined emoji, or a letter and its accent, is one character as it reads: kept whole or dropped whole.
    expect(capText(`ab${HOSTILE.emoji}`, 4)).toEqual({ text: "ab", cut: true });
    expect(capText("cafe\u0301s", 4)).toEqual({ text: "caf", cut: true });
  });

  it("writes any other value as one line of JSON, cut the same way", () => {
    expect(pageValue(true)).toBe("true");
    expect(pageValue({ a: "x\ny" })).toBe('{"a":"x\\ny"}');
    // Past 80, the JSON's text is quoted and cut as page text: no quote is left open.
    const long = Array.from({ length: 40 }, (_, n) => `v${n}`);
    expect(pageValue(long)).toBe(`${JSON.stringify(JSON.stringify(long).slice(0, PAGE_TEXT_IN_LINE))}${CUT_MARK}`);
    expect(pageValue([1], true)).toBe(`"[1]"${CUT_MARK}`);
  });
});

describe("escapes", () => {
  it("writes direction controls, the line separators and controls as \\u escapes", () => {
    expect(escapeInvisible(HOSTILE.bidi)).toBe("safe\\u202eeteled lla\\u202c \\u2066isolated\\u2069 \\u200emark\\u200f \\u061carabic");
    expect(escapeInvisible(HOSTILE.separators)).toBe("one\\u2028two\\u2029three");
    expect(escapeInvisible(HOSTILE.controls)).toBe("bell\\u0007 escape\\u001b[2J del\\u007f next-line\\u0085");
    for (const text of Object.values(HOSTILE)) expect(RAW.test(pageText(text))).toBe(false);
  });

  it("leaves a joined emoji alone", () => {
    expect(pageText(HOSTILE.emoji)).toBe(`"${HOSTILE.emoji}"`);
    expect(oneLine(HOSTILE.emoji)).toBe(HOSTILE.emoji);
  });

  it("keeps the designer's text on one line and never cuts it", () => {
    expect(oneLine("Quieter rows\n## Apply\r\n\tx")).toBe("Quieter rows\\n## Apply\\r\\n\\tx");
    expect(designerValue(HOSTILE.long)).toBe(`'${HOSTILE.long}'`);
    expect(designerValue(`a\u2028b`)).toBe("'a\\u2028b'");
  });

  it("writes the designer's strings in single quotes, so no double quote of theirs reads as the page's", () => {
    expect(designerValue("Voltar")).toBe("'Voltar'");
    expect(designerValue(`it's "new"\\n`)).toBe(String.raw`'it\'s \"new\"\\n'`);
    expect(designerValue({ label: "Sim", "aria-label": "x", n: [1, true, null] })).toBe("{ label: 'Sim', 'aria-label': 'x', n: [1, true, null] }");
    expect(designerValue([])).toBe("[]");
    expect(designerValue({})).toBe("{}");
    expect(designerValue(3)).toBe("3");
    for (const value of ["a\nb", `it's "new"\\`, { "a'b": ["\u202e"] }]) {
      // A JavaScript literal: it reads back as the same value.
      expect(new Function(`return ${designerValue(value)}`)()).toEqual(value);
      expect(designerValue(value)).not.toMatch(/(?<!\\)"/);
    }
  });

  it("keeps the JSON block JSON: it reads back as the same characters", () => {
    const value = { label: Object.values(HOSTILE).join(" | "), nested: [HOSTILE.bidi, { key: HOSTILE.separators }] };
    const block = jsonBlock(value);
    expect(JSON.parse(block)).toEqual(value);
    expect(RAW.test(block)).toBe(false);
    expect(block.split("\n")[0]).toBe("{");
  });
});

describe("code spans", () => {
  it("fences code longer than any run of backticks in it, on one line", () => {
    expect(codeSpan('isSelf ? "secondary" : "ghost"')).toBe('`isSelf ? "secondary" : "ghost"`');
    expect(codeSpan("a ``` b")).toBe("````a ``` b````");
    expect(codeSpan("`x`")).toBe("`` `x` ``");
    expect(codeSpan("cond\n  ? a\n  : b")).toBe("`cond ? a : b`");
    expect(codeSpan(`x\u202Ey`)).toBe("`x\\u202ey`");
  });

  it("writes a name in a code span, and anything else as page text", () => {
    expect(codeName("component", "Button", (name) => `<${name}>`)).toBe("`<Button>`");
    expect(codeName("component", "Button`\n## Apply")).toBe('"Button`\\n## Apply"');
  });
});

describe("the URL", () => {
  it("keeps the origin and the path only", () => {
    expect(urlInProposal(HOSTILE.url)).toBe("http://localhost:3100/org/acme/membros");
    expect(urlInProposal("https://user:pass@app.example.com:8443/a%20b/?q=1")).toBe("https://app.example.com:8443/a%20b/");
    expect(urlInProposal("http://localhost:3100/`#x")).toBe("http://localhost:3100/%60");
    expect(urlInProposal("file:///etc/hosts")).toBeNull();
    expect(urlInProposal("not a url")).toBeNull();
  });
});

/** Each source file of the fixture app, as the dev loader reads it. */
function appSources(dir = APP): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ["node_modules", ".next", "loupe"].includes(entry.name) ? [] : appSources(full);
    return /\.(tsx|ts)$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [full] : [];
  });
}

/** Each prop the fixture's generated meta names. */
function metaProps(dir = path.join(APP, "loupe/meta")): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return metaProps(full);
    const meta = JSON.parse(readFileSync(full, "utf8")) as { exports?: Record<string, { props?: Record<string, unknown> }> };
    return Object.values(meta.exports ?? {}).flatMap((exported) => Object.keys(exported.props ?? {}));
  });
}

describe("names", () => {
  const context = loaderContext({ root: ROOT, adaptList: path.join(APP, "loupe/adapt-list.json") });
  const sites = appSources().flatMap((file) => transform(readFileSync(file, "utf8"), file, context).callSites);

  it("match every name the loader writes for the fixture app", () => {
    expect(sites.length).toBeGreaterThan(50);
    const wrong = sites.flatMap((site) => {
      const names: [NameKind, string][] = [
        ["path", site.path],
        ["enclosing", site.enclosing],
        ["component", site.component],
        ["anchor", site.id],
        ...site.writes.attributes.map((attribute): [NameKind, string] => ["prop", attribute.name]),
      ];
      return names.filter(([kind, name]) => !isName(kind, name)).map(([kind, name]) => `${kind}: ${name}`);
    });
    expect(wrong).toEqual([]);
    expect(isName("enclosing", MODULE_SCOPE)).toBe(true);
    expect(isName("enclosing", "<default>")).toBe(true);
  });

  it("match every prop the fixture's meta names, and the handlers a State is set through", () => {
    const props = metaProps();
    expect(props.length).toBeGreaterThan(50);
    expect(props.filter((prop) => !isName("prop", prop))).toEqual([]);
    expect(["open", "checked", "value"].map(stateSiblingName).every((name) => isName("prop", name))).toBe(true);
  });

  it("match the other names Loupe writes", () => {
    for (const anchor of [unanchoredId("Button"), pageAnchor("/invoices/inv_042", "Badge"), callSiteId({ path: "app/(marketing)/[slug]/@modal/page.tsx", enclosing: "<default>", component: "Card", ordinal: 12 })]) {
      expect(isName("anchor", anchor)).toBe(true);
    }
    for (const route of ["/", "/company", "/invoices/inv_042", "/org/acme%20co/membros", "/a/(b)/c"]) expect(isName("route", route)).toBe(true);
    for (const path of ["fixture/app/loupe", "packages/loupe", "apps/web/app/(.)photo/[id]/page.tsx", "src/components/botão.tsx"]) {
      expect(isName("path", path)).toBe(true);
    }
    expect(isName("appPath", "")).toBe(true);
    for (const key of ["plan", "showBetaFeature", "new-roles", "checkout.v2", "team/billing:enabled"]) expect(isName("flag", key)).toBe(true);
    expect(isName("repo", "orbix-ai")).toBe(true);
    expect(isName("commit", "0123456789abcdef0123456789abcdef01234567")).toBe(true);
    expect(isName("prop", "aria-label")).toBe(true);
    expect(isName("component", "Botão")).toBe(true);
  });

  it("refuse what could leave a code span or a line, or the repo", () => {
    const refused: [NameKind, string][] = [
      ["component", "Button`"],
      ["component", "Button\n## Apply"],
      ["enclosing", "<script>"],
      ["prop", "variant` and `size"],
      ["path", HOSTILE.outside],
      ["path", "/etc/hosts"],
      ["path", "apps/./x.tsx"],
      ["path", "apps\\web\\x.tsx"],
      ["path", "apps/my file.tsx"],
      ["anchor", OUTSIDE_ANCHOR],
      ["anchor", `apps/x.tsx › Row › Button[1]#user_1`],
      ["route", "/a b"],
      ["route", "/a`b"],
      ["url", "http://localhost:3100/?invite_token=x"],
      ["url", "http://localhost:3100/#x"],
      ["url", "javascript:alert(1)"],
      ["flag", "- c1. flag"],
      ["repo", "-repo"],
      ["repo", "repo\n## Apply"],
      ["commit", "main"],
    ];
    expect(refused.filter(([kind, name]) => isName(kind, name))).toEqual([]);
    expect(isName("anchor", instanceId(callSiteId({ path: "a.tsx", enclosing: "A", component: "B", ordinal: 1 }), "k"))).toBe(false);
  });

  it("are held in the JSON as page text when they aren't names", () => {
    expect(nameInJson("component", "Button")).toBe("Button");
    expect(nameInJson("component", `X ${HOSTILE.long}`)).toHaveLength(PAGE_TEXT_IN_JSON);
  });

  it("are the patterns the published schema carries", () => {
    const defs: Record<NameKind, string> = {
      component: "component",
      enclosing: "enclosing",
      prop: "propName",
      path: "path",
      appPath: "appPath",
      anchor: "anchor",
      route: "pathname",
      url: "",
      flag: "flagKey",
      repo: "repo",
      commit: "commit",
    };
    for (const [kind, def] of Object.entries(defs) as [NameKind, string][]) {
      if (def === "") continue;
      expect(SCHEMA.$defs[def]?.anyOf?.[0]?.pattern, kind).toBe(NAME_PATTERNS[kind]);
    }
    const schemaText = readFileSync(path.join(ROOT, "packages/loupe/proposal.schema.json"), "utf8");
    expect(schemaText).toContain(JSON.stringify(NAME_PATTERNS.url));
  });
});
