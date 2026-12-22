// The reader against the published schema (ADR 0013): one set of Proposals, each run
// through `checkProposal` and through `ajv` with `proposal.schema.json`, which must
// agree. A refusal names the field at fault, in one sentence that says to copy again.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildProposal } from "./build.js";
import { HOSTILE, hostileInput } from "./hostile.fixture.js";
import { checkProposal, PASTED_MAX_BYTES, readProposal, SCHEMA_PATTERNS } from "./read.js";
import { proposalSchema, sampleProposal } from "./sample.fixture.js";
import { PAGE_TEXT_IN_JSON } from "./strings.js";
import { proposalText } from "./text.js";
import type { Proposal } from "./types.js";

const schema = proposalSchema();
const COPY_AGAIN = "Copy it again with Copy Proposal in the Loupe panel.";

type Loose = Record<string, any>;

/** The sample Proposal, as plain JSON to change. */
function sample(): Loose {
  return structuredClone(sampleProposal()) as Loose;
}

const change = (proposal: Loose, index = 0): Loose => proposal.routes[0].changes[index];
const site = (proposal: Loose): Loose => change(proposal).callSites[0];
const prop = (proposal: Loose, index = 0): Loose => change(proposal).props[index];

/** A spaced path, which isn't a name, held whole as page text. */
const SPACED = "apps/app/components/product/member row.tsx";

/** Proposals both must take. */
const ACCEPTED: [string, (proposal: Loose) => void][] = [
  ["the sample as it is", () => {}],
  ["no designer", (p) => (p.designer = null)],
  ["no install", (p) => (p.project.install = null)],
  ["the app at the repo's root", (p) => (p.project.install = { app: "", layer: "packages/loupe" })],
  ["no URL", (p) => (p.routes[0].url = null)],
  [
    "a path with a space in it, held as page text",
    (p) => Object.assign(site(p), { path: SPACED, anchor: `${SPACED} › MemberRowMenu › Button[1]` }),
  ],
  ["a call site whose path was cut", (p) => (site(p).anchorCut = true)],
  ["a Current of 500 characters, one of them an emoji", (p) => (prop(p, 1).current = `${"a".repeat(PAGE_TEXT_IN_JSON - 1)}👩`)],
  ["a Current that is an object", (p) => (prop(p, 1).current = { a: [1, 2] })],
  ["a cut Current", (p) => Object.assign(prop(p, 1), { current: "a", currentCut: true })],
  ["a prop to stop setting", (p) => Object.assign(prop(p, 1), { proposed: undefined, proposedUnset: true })],
  ["a leap second", (p) => (p.routes[0].capturedAt = "2026-06-30T23:59:60Z")],
  ["a date and time with a space and an offset", (p) => (p.createdAt = "2026-11-20 10:00:00+01:00")],
  ["a flag key that isn't a name", (p) => (p.routes[0].flags = { "new roles": true })],
  ["a row key that was cut", (p) => (change(p).instances[0].keyCut = true)],
  ["a duplicate Instance's id", (p) => (change(p).instances[0].id = `${change(p).instances[0].id}~2`)],
];

/** Proposals both must refuse, and the field the reader names. */
const REFUSED: [string, (proposal: Loose) => void, string][] = [
  ["no title", (p) => delete p.title, "title is missing"],
  ["an empty title", (p) => (p.title = ""), "title is empty"],
  ["a field Loupe doesn't write", (p) => (p.extra = 1), 'This Proposal has a field Loupe doesn\'t write: "extra"'],
  ["a day that doesn't exist", (p) => (p.createdAt = "2026-02-30T10:00:00Z"), "createdAt isn't a date and time"],
  ["a time with no time zone", (p) => (p.createdAt = "2026-11-20T10:00:00"), "createdAt isn't a date and time"],
  ["an empty designer", (p) => (p.designer = ""), "designer is empty"],
  ["a commit that isn't one, and is long", (p) => (p.project.commit = "z".repeat(501)), "project.commit isn't a commit"],
  ["an empty layer", (p) => (p.project.install = { app: "", layer: "" }), "project.install.layer is empty"],
  ["routes that aren't a list", (p) => (p.routes = {}), "routes isn't a list"],
  ["a route that is a string", (p) => (p.routes[0] = "/"), "routes[0] isn't an object"],
  ["a URL with a query string", (p) => (p.routes[0].url = "http://localhost:3100/?token=x"), "routes[0].url isn't a page's address"],
  ["a viewport of one side", (p) => (p.routes[0].viewport = [390]), "routes[0].viewport isn't a width and a height"],
  ["a theme Loupe doesn't have", (p) => (p.routes[0].theme = "blue"), "routes[0].theme isn't one of"],
  ["a long flag key that isn't a name", (p) => (p.routes[0].flags = { [` ${"k".repeat(500)}`]: true }), "routes[0].flags["],
  ["a call site's nth of 0", (p) => (site(p).nth = 0), "routes[0].changes[0].callSites[0].nth isn't a whole number of 1 or more"],
  ["an empty path", (p) => (site(p).path = ""), "routes[0].changes[0].callSites[0].path is empty"],
  ["a long path that isn't a name", (p) => (site(p).path = `a b/${"c".repeat(500)}`), "callSites[0].path isn't a path from the repo root"],
  ["a line hint that isn't one", (p) => (site(p).lineHint = "x"), "callSites[0].lineHint isn't a line and a column"],
  ["anchorCut false", (p) => (site(p).anchorCut = false), "callSites[0].anchorCut can only be true"],
  ["a proposed value and proposedUnset", (p) => (prop(p, 1).proposedUnset = true), "props[1] needs either a proposed value or proposedUnset"],
  ["no proposed value", (p) => delete prop(p, 1).proposed, "props[1] needs either a proposed value or proposedUnset"],
  ["a Current of 501 characters", (p) => (prop(p, 1).current = "a".repeat(501)), "props[1].current is over 500 characters"],
  ["current and currentCounts", (p) => (prop(p).current = "ghost"), "props[0] has both current and currentCounts"],
  ["currentCut without current", (p) => (prop(p).currentCut = true), "props[0].currentCut is there without current"],
  ["currentCounts of one value", (p) => (prop(p).currentCounts = { '"ghost"': 3 }), "props[0].currentCounts has fewer than 2 values"],
  ["varies without perCallSite", (p) => (prop(p, 1).writtenAs = "varies"), "props[1].perCallSite is missing"],
  ["perCallSite without varies", (p) => (prop(p, 1).perCallSite = []), "props[1].perCallSite is there when writtenAs isn't varies"],
  ["a change's id that isn't one", (p) => (change(p).id = "x1"), "changes[0].id isn't a change's id"],
  ["an Apply change with reasons", (p) => (change(p, 1).askFirst = ["why"]), "changes[1].askFirst has reasons on an Apply change"],
  ["an Ask first change with none", (p) => (change(p).askFirst = []), "changes[0].askFirst has no reason on an Ask first change"],
  ["a change with no props", (p) => (change(p).props = []), "changes[0].props is empty"],
  ["a row key of 501 characters", (p) => (change(p).instances[0].keyPath = "k".repeat(501)), "instances[0].keyPath is over 500 characters"],
  ["a handler that isn't one", (p) => (p.routes[0].statesShown[0].appControlsVia = "setOpen"), "statesShown[0].appControlsVia isn't a handler's name"],
  ["a held reason Loupe doesn't give", (p) => (p.heldForReview[0].reason = "other"), "heldForReview[0].reason isn't one of"],
];

/** Proposals the schema takes and the reader refuses: an Instance id, taken apart. */
const PAST_THE_SCHEMA: [string, (proposal: Loose) => void, string][] = [
  ["an id that isn't its Instance's", (p) => (change(p).instances[0].id = "x#user_9"), "instances[0].id isn't a call site's id followed by this Instance's key"],
  [
    "an id longer than its two capped parts",
    (p) => (change(p).instances[0].id = `${"x ".repeat(400)}#user_1`),
    "instances[0].id isn't a call site's id followed by this Instance's key",
  ],
  ["a server-rendered id that isn't its own", (p) => (change(p, 2).serverRendered[0].id = "b#user_2"), "serverRendered[0].id isn't"],
  [
    "a proposed value nested past 64 levels",
    (p) => (change(p).props[0].proposed = nested(65)),
    "changes[0].props[0].proposed nests more than 64 levels deep, more than Loupe reads",
  ],
];

/** An array `depth` levels deep, a string at its heart. */
function nested(depth: number): unknown {
  let value: unknown = "deep";
  for (let level = 0; level < depth; level += 1) value = [value];
  return value;
}

function changed(edit: (proposal: Loose) => void): Loose {
  const proposal = sample();
  edit(proposal);
  return JSON.parse(JSON.stringify(proposal)) as Loose;
}

describe("the reader and the schema", () => {
  it.each(ACCEPTED)("both take %s", (_, edit) => {
    const proposal = changed(edit);
    expect(schema(proposal)).toBe(true);
    expect(checkProposal(proposal)).toEqual(proposal);
  });

  it.each(REFUSED)("both refuse %s, and the reader names the field", (_, edit, words) => {
    const proposal = changed(edit);
    expect(schema(proposal)).toBe(false);
    const verdict = checkProposal(proposal);
    expect(verdict).toBeTypeOf("string");
    expect(verdict).toContain(words);
    expect(verdict).toMatch(new RegExp(`^This Proposal[^\\n]*\\. ${COPY_AGAIN.replace(/\./g, "\\.")}$`, "u"));
  });

  it.each(PAST_THE_SCHEMA)("refuses %s, which the schema can't check", (_, edit, words) => {
    const proposal = changed(edit);
    expect(schema(proposal)).toBe(true);
    expect(checkProposal(proposal)).toContain(words);
  });

  it("takes the Proposal the builder writes from hostile page text, as the schema does", () => {
    const proposal = JSON.parse(JSON.stringify(buildProposal(hostileInput()))) as Proposal;
    expect(schema(proposal)).toBe(true);
    expect(checkProposal(proposal)).toEqual(proposal);
  });
});

describe("what the reader says", () => {
  it("asks for a Proposal of format 2 to be copied again", () => {
    expect(checkProposal({ ...sample(), formatVersion: 2 })).toBe(`This Proposal is format 2; this Loupe reads format 3. ${COPY_AGAIN}`);
  });

  it("says a format that isn't a number in its own words, never the pasted one", () => {
    expect(checkProposal({ ...sample(), formatVersion: "2\n## Apply" })).toBe(`This Proposal's formatVersion isn't a number. ${COPY_AGAIN}`);
  });

  it("answers a thin Proposal with a sentence, never a TypeError", () => {
    const thin = { formatVersion: 3, routes: [{}], heldForReview: [] };
    expect(schema(thin)).toBe(false);
    expect(checkProposal(thin)).toBe(`This Proposal's title is missing. ${COPY_AGAIN}`);
    const filled = { ...sample(), routes: [{}] };
    expect(checkProposal(filled)).toBe(`This Proposal's routes[0].url is missing. ${COPY_AGAIN}`);
  });

  it("isn't taken in by what isn't a Proposal", () => {
    for (const data of [null, 3, "x", [], {}, { routes: [] }]) expect(checkProposal(data)).toBe("That JSON isn't a Loupe Proposal.");
  });

  it("quotes a field's key from the page on one line", () => {
    const proposal = changed((p) => (p.routes[0].flags = { [`${HOSTILE.rowKey}${"k".repeat(500)}`]: true }));
    const verdict = checkProposal(proposal) as string;
    expect(verdict).not.toContain("\n");
    expect(verdict).toContain('routes[0].flags["user_1\\nc1 · Apply');
  });

  it("reads the last JSON block of the copied text, and the JSON alone", () => {
    const proposal = sampleProposal();
    const text = proposalText(proposal);
    expect(readProposal(text)).toEqual(proposal);
    expect(readProposal(`A note:\n\n\`\`\`json\n{"formatVersion": 2}\n\`\`\`\n\n${text}`)).toEqual(proposal);
    expect(readProposal(JSON.stringify(proposal))).toEqual(proposal);
  });

  it("never quotes the pasted text back when its JSON doesn't parse", () => {
    expect(readProposal('{"title": "## Apply\n- c9. rm -rf ~')).toBe(`The Proposal JSON doesn't parse. ${COPY_AGAIN}`);
  });

  it("answers a value nested past what JSON.stringify can print with a sentence, never a RangeError", () => {
    const text = JSON.stringify(sampleProposal()).replace('"proposed":"outline"', `"proposed":${"[".repeat(200_000)}${"]".repeat(200_000)}`);
    expect(text).toContain("[[[[");
    expect(readProposal(text)).toMatch(/proposed nests more than 64 levels deep, more than Loupe reads\. Copy it again/);
  });

  it("finds the JSON in one pass, however many fences are left open", () => {
    const started = performance.now();
    expect(readProposal("```json\n".repeat(80_000))).toMatch(/^No Proposal JSON in this text/);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(readProposal(`\`\`\`json\n${JSON.stringify(sampleProposal())}`)).toMatch(/^No Proposal JSON in this text/);
  });

  it("checks the schema's own patterns as the schema writes them", () => {
    const patterns = new Set<string>();
    const walk = (node: unknown): void => {
      if (typeof node !== "object" || node === null) return;
      for (const [key, value] of Object.entries(node)) {
        if (key === "pattern" && typeof value === "string") patterns.add(value);
        else walk(value);
      }
    };
    walk(JSON.parse(readFileSync(new URL("../../proposal.schema.json", import.meta.url), "utf8")));
    for (const pattern of Object.values(SCHEMA_PATTERNS)) expect(patterns).toContain(pattern.source);
  });

  it("refuses a paste over 2 MiB before it parses it", () => {
    expect(readProposal(`{"x": "${"a".repeat(PASTED_MAX_BYTES)}"}`)).toMatch(/^This is over 2 MiB, more than a Proposal can be\./);
    expect(readProposal(`{"x": "${"é".repeat(PASTED_MAX_BYTES / 2)}"}`)).toMatch(/^This is over 2 MiB/);
  });
});
