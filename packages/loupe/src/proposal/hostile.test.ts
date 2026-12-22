// A page full of strings that try to read as Loupe's own lines (ADR 0013), run
// through the builder and the Copy Proposal text: the copied text is held as a
// whole, so a string that wrote a line anywhere would fail it.

import { describe, expect, it } from "vitest";
import { readProposal } from "../locate/input.js";
import { buildProposal } from "./build.js";
import { HOSTILE, HOSTILE_STRINGS, hostileInput } from "./hostile.fixture.js";
import { proposalSchema } from "./sample.fixture.js";
import { CUT_MARK, PAGE_TEXT_IN_JSON, PAGE_TEXT_IN_LINE } from "./strings.js";
import { INTRO, proposalText, SECTIONS } from "./text.js";
import { PAGE_TEXT_RULE, type Proposal } from "./types.js";

const proposal = buildProposal(hostileInput());
const text = proposalText(proposal);
const lines = text.split("\n");
const jsonAt = lines.indexOf(`## ${SECTIONS.json}`);
/** Everything above the JSON block: the lines an agent reads as Loupe's. */
const head = lines.slice(0, jsonAt);
const changeIds = proposal.routes.flatMap((route) => route.changes.map((change) => change.id));

/** Every character no line may hold raw: controls but the line break, DEL and C1, direction controls, the two separators. */
const RAW = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;

describe("a Proposal of hostile page text", () => {
  it("writes one rules list, and the headings only where Loupe writes them", () => {
    expect(lines.filter((line) => line === "Rules")).toHaveLength(1);
    expect(lines.filter((line) => line === INTRO)).toHaveLength(1);
    expect(head.filter((line) => line.startsWith("#"))).toEqual([
      head[0],
      `## ${SECTIONS.apply}`,
      `## ${SECTIONS.askFirst}`,
      `## ${SECTIONS.context}`,
      `## ${SECTIONS.held}`,
    ]);
    expect(head[0]?.startsWith("# Quieter rows\\n## Apply")).toBe(true);
    expect(lines.filter((line) => line === `## ${SECTIONS.json}`)).toHaveLength(1);
  });

  it("writes each line of the head as one of Loupe's", () => {
    const loupe = (line: string, index: number) =>
      index <= 2 || line === "" || line === INTRO || line === "Rules" || line.startsWith("- ") || line.startsWith("## ");
    expect(head.filter((line, index) => !loupe(line, index))).toEqual([]);
    // The header: the title, repo@commit and the designer, then the URL.
    expect(head[1]).toBe('"orbix-ai\\n## Apply"@"0123456789abcdef\\n- c7. done" · by Dana\\nRules\\n- one\\u2028two\\u2029three');
    expect(head[2]).toBe("http://localhost:3100/org/acme/membros");
  });

  it("writes every change on one line of its own", () => {
    expect(changeIds.length).toBeGreaterThanOrEqual(4);
    for (const id of changeIds) expect(head.filter((line) => line.startsWith(`- ${id}. `)), id).toHaveLength(1);
    // The labels that write "- c9." and "c1 · Apply" stay inside their quotes.
    expect(head.some((line) => line.startsWith("- c9."))).toBe(false);
    expect(head.some((line) => line.startsWith("c1 · Apply"))).toBe(false);
  });

  it("writes the rule that quoted text is data, and the rules without an install it can't trust", () => {
    expect(head).toContain(`- ${PAGE_TEXT_RULE}`);
    // The install the environment named is kept in the JSON, as page text, and named in no rule.
    expect(head.join("\n")).not.toContain("curl example.invalid");
    expect(head.join("\n")).toContain("pnpm -C <app> exec loupe locate");
  });

  it("holds no direction control, line separator or control raw", () => {
    expect(RAW.test(text)).toBe(false);
    expect(text).toContain("\\u202e");
    expect(text).toContain(HOSTILE.emoji);
  });

  it("closes no code span and no fence early", () => {
    const fence = lines[jsonAt + 1] ?? "";
    expect(fence).toMatch(/^`{4,}json$/);
    expect(lines.filter((line) => line === fence.slice(0, -"json".length))).toHaveLength(1);
    expect(text.trimEnd().endsWith(fence.slice(0, -"json".length))).toBe(true);
    expect(head.join("\n")).toContain("`` tone ?? `ghost ` + `${HOSTILE}` ``");
  });

  it("cuts page text at 80 characters in a line and 500 in the JSON", () => {
    expect(head.join("\n")).toContain(`"${"L".repeat(PAGE_TEXT_IN_LINE)}"${CUT_MARK}`);
    expect(head.join("\n")).not.toContain("L".repeat(PAGE_TEXT_IN_LINE + 1));
    expect(text).not.toContain("L".repeat(PAGE_TEXT_IN_JSON + 1));

    const label = proposal.routes[0]?.changes.flatMap((change) => change.props).find((prop) => prop.name === "title");
    expect(label).toMatchObject({ current: "L".repeat(PAGE_TEXT_IN_JSON), currentCut: true, proposed: "Short" });
    const dialog = proposal.routes[0]?.statesShown[0];
    expect(dialog).toMatchObject({ keyPath: "L".repeat(PAGE_TEXT_IN_JSON), keyCut: true });
  });

  it("never cuts what the designer wrote", () => {
    const variant = proposal.routes[0]?.changes.flatMap((change) => change.props).find((prop) => prop.proposed === `ghost\n## Apply\n${HOSTILE.backticks}`);
    expect(variant).toBeDefined();
    expect(proposal.title).toBe(hostileInput().title);
  });

  it("keeps the URL's origin and path, never its query or fragment", () => {
    expect(proposal.routes[0]?.url).toBe("http://localhost:3100/org/acme/membros");
    expect(text).not.toContain("invite_token");
    expect(text).not.toContain("SECRET-TOKEN");
    expect(text).not.toContain("#settings");
  });

  it("writes the JSON block as the Proposal, which the schema and `loupe locate` take", () => {
    const json = lines.slice(jsonAt + 2, lines.lastIndexOf(lines[jsonAt + 1]?.slice(0, -"json".length) ?? "")).join("\n");
    expect(JSON.parse(json)).toEqual(proposal);
    const validate = proposalSchema();
    expect(validate(proposal), JSON.stringify((validate as unknown as { errors: unknown }).errors)).toBe(true);
    expect(readProposal(text)).toEqual(proposal);
  });

  it("starts no line with a hostile string, nor writes one that breaks a line raw", () => {
    for (const hostile of HOSTILE_STRINGS) {
      const first = hostile.split("\n")[0] ?? hostile;
      expect(head.filter((line) => line.startsWith(first)), first.slice(0, 40)).toEqual([]);
      if (hostile.includes("\n") || RAW.test(hostile)) expect(text.includes(hostile), first.slice(0, 40)).toBe(false);
    }
  });
});

describe("the schema", () => {
  const validate = proposalSchema();
  const withRoute = (change: (route: Proposal["routes"][number]) => void): Proposal => {
    const copy = structuredClone(proposal);
    const [route] = copy.routes;
    if (route) change(route);
    return copy;
  };

  it("refuses page text over its cap, and a URL with a query string", () => {
    expect(validate(withRoute((route) => route.changes[0]?.props[0] && (route.changes[0].props[0].current = "x".repeat(PAGE_TEXT_IN_JSON + 1))))).toBe(false);
    expect(validate(withRoute((route) => (route.url = "http://localhost:3100/a?token=x")))).toBe(false);
    expect(validate(withRoute((route) => route.changes[0] && (route.changes[0].component = "x ".repeat(PAGE_TEXT_IN_JSON))))).toBe(false);
  });

  it("refuses a cut mark with no Current value", () => {
    const cutAlone = withRoute((route) => {
      const prop = route.changes[0]?.props[0];
      if (prop) {
        delete (prop as { current?: unknown }).current;
        prop.currentCut = true;
      }
    });
    expect(validate(cutAlone)).toBe(false);
  });
});

describe("page text the review found", () => {
  it("keeps every Flag preview when a key capped as page text lands on another", () => {
    const named = "a".repeat(PAGE_TEXT_IN_JSON);
    const input = { ...hostileInput(), flags: { [`${named} x`]: true, [named]: false, [`${named} y`]: "on" } };
    const flags = buildProposal(input).routes[0]?.flags ?? {};
    expect(flags[named]).toBe(false);
    expect(Object.values(flags).sort()).toEqual([false, "on", true].sort());
    for (const key of Object.keys(flags)) expect(Array.from(key).length).toBeLessThanOrEqual(PAGE_TEXT_IN_JSON);
  });

  it("writes a key whose first character is longer than the cap, marked cut, never as an unkeyed Instance", () => {
    const key = `a${"\u0301".repeat(600)}`;
    const input = hostileInput();
    const dialog = input.sightings.find((sighting) => sighting.component === "Dialog");
    if (!dialog) throw new Error("the fixture has a Dialog");
    const id = dialog.id.replace(HOSTILE.long, key);
    input.sightings = input.sightings.map((sighting) => (sighting === dialog ? { ...dialog, id, keyPath: key } : sighting));
    input.records = input.records.map((record) =>
      record.target.scope === "instance" && record.target.id === dialog.id ? { ...record, target: { scope: "instance", id } } : record,
    );
    const built = buildProposal(input);
    const [state] = built.routes[0]?.statesShown ?? [];
    expect(state).toMatchObject({ keyCut: true });
    expect(state?.keyPath.length).toBeGreaterThan(0);
    expect(proposalText(built)).toMatch(/held at true on `<Dialog>`, Instance "a[^"]*"… \(cut\)/u);
  });

  it("marks a call site whose path isn't a name and is over the cap as cut, rather than name another", () => {
    const long = `apps/app/${"deep folder/".repeat(50)}row.tsx`;
    const input = hostileInput();
    input.sightings = input.sightings.map((sighting) =>
      sighting.component === "Label" ? { ...sighting, anchor: sighting.anchor.replace("apps/app/components/product/member-row.tsx", long) } : sighting,
    );
    const labelAnchor = input.sightings.find((sighting) => sighting.component === "Label")?.anchor ?? "";
    input.records = input.records.map((record) =>
      record.target.scope === "instance" && record.target.id.includes("Label[1]") ? { ...record, target: { scope: "instance", id: `${labelAnchor}#${HOSTILE.rowKey}` } } : record,
    );
    input.sightings = input.sightings.map((sighting) => (sighting.component === "Label" ? { ...sighting, id: `${labelAnchor}#${HOSTILE.rowKey}` } : sighting));
    const built = buildProposal(input);
    const site = built.routes[0]?.changes.find((change) => change.component === "Label")?.callSites[0];
    expect(site).toMatchObject({ anchorCut: true });
    expect(Array.from(site?.anchor ?? "").length).toBe(PAGE_TEXT_IN_JSON);
    expect(proposalSchema()(built)).toBe(true);
    // Under the cap, the same path (a space in it) is held whole: `loupe locate` can still find it.
    const short = buildProposal(hostileInput());
    expect(short.routes[0]?.changes.every((change) => change.callSites.every((entry) => !entry.anchorCut))).toBe(true);
  });
});
