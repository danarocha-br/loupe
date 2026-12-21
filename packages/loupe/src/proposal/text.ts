// Copy Proposal (ADR 0002): the one text a designer hands to a coding agent, or to an
// engineer. The rules first, then one line per change under what the agent does with
// it (Apply, Ask first, Context, Don't apply), then the Proposal's JSON, which
// `loupe locate` reads back. Pure: a string from a Proposal.
//
// Every value it interpolates is written as its kind is (ADR 0013, `strings.ts`):
// page text quoted and cut, the designer's text on one line, names checked by
// pattern. So no string from the page, the app or the environment starts a line,
// closes a code span or the fence, or writes a heading: every line is Loupe's.

import { plural } from "../toolbar/format.js";
import { codeName, designerValue, isName, jsonBlock, nameText, oneLine, pageText, pageValue } from "./strings.js";
import type { Proposal, ProposalCallSite, ProposalChange, ProposalHeld, ProposalProp, ProposalRoute, ProposalStateShown } from "./types.js";
import { ACTION_WORDS, propInWords, reachInWords, siteCount } from "./words.js";

export const INTRO = "A Loupe Proposal: changes a designer tried on the running app. Apply exactly these, nothing else.";

export const SECTIONS = {
  apply: ACTION_WORDS.apply,
  askFirst: ACTION_WORDS["ask-first"],
  context: `${ACTION_WORDS.context}, change no code`,
  held: `${ACTION_WORDS.held}, held for review`,
  json: "Proposal JSON",
} as const;

/** The file a call site is in: its last part, or the whole path quoted when it isn't one. */
function fileOf(path: string): string {
  return isName("path", path) ? (path.split("/").at(-1) ?? path) : pageText(path);
}

/** "`<Button>`", or the component's name quoted when it isn't one. */
const componentInWords = (component: string): string => codeName("component", component, (name) => `<${name}>`);

/** "1st of 4 `<Button>` in `MemberRowMenu` (member-row-menu.tsx)". */
export function locationInWords(site: ProposalCallSite): string {
  const where = site.enclosing ? ` in ${codeName("enclosing", site.enclosing)}` : "";
  return `${siteCount(site)} ${componentInWords(site.component)}${where} (${fileOf(site.path)})`;
}

/** What a change reaches at its call site, a row's key quoted: "Instance "user_3"". */
function reach(change: ProposalChange): string {
  const [instance] = change.instances;
  if (change.scope === "instance" && instance?.keyPath) return `Instance ${pageText(instance.keyPath, instance.keyCut)}`;
  return reachInWords(change, null);
}

function changeLocation(change: ProposalChange): string {
  if (change.scope === "page") {
    return `Every ${componentInWords(change.component)} on the page (${plural(change.callSites.length, "call site")}: ${change.callSites
      .map(locationInWords)
      .join("; ")})`;
  }
  const [site] = change.callSites;
  const where = site ? locationInWords(site) : componentInWords(change.component);
  return `${where}, ${reach(change)}`;
}

/** A route in a line: in a code span, or quoted when it isn't one. */
const routeInWords = (route: string): string => codeName("route", route);

/** "`variant`: "ghost" → "outline"". How it is written goes in the reasons to ask first. */
function propLine(prop: ProposalProp): string {
  const name = propInWords(prop.name);
  const current = prop.currentCounts
    ? Object.entries(prop.currentCounts)
        .map(([shown, count]) => `${oneLine(shown)} ×${count}`)
        .join(", ")
    : "current" in prop
      ? pageValue(prop.current, prop.currentCut)
      : "not set";
  const proposed = prop.proposedUnset ? "unset" : designerValue(prop.proposed);
  const added = prop.writtenAs === "unset" && !prop.proposedUnset ? " (not written at the call site yet: add it)" : "";
  return `${name}: ${current} → ${proposed}${added}`;
}

function changeLine(change: ProposalChange, route: string | null): string {
  const parts = [`${changeLocation(change)}: ${change.props.map(propLine).join("; ")}`];
  if (route) parts.push(`set on ${routeInWords(route)}`);
  if (change.alsoRendersOn.length > 0) parts.push(`also renders on ${change.alsoRendersOn.map(routeInWords).join(", ")}`);
  if (!change.onScreenAtExport) parts.push("not on screen when copied");
  if (change.overriddenBy.length > 0) parts.push(`overridden by ${change.overriddenBy.map((id) => oneLine(id)).join(", ")} where both reach`);
  // The builder quotes the page text in its reasons: this keeps each one on the line.
  if (change.action === "ask-first") parts.push(`Ask because: ${change.askFirst.map((reason) => oneLine(reason)).join("; ")}`);
  if (change.note) parts.push(`Note: ${designerValue(change.note)}`);
  return `- ${oneLine(change.id)}. ${parts.join(" · ")}`;
}

function stateLine(state: ProposalStateShown, route: string | null): string {
  const instance = state.keyPath ? `, Instance ${pageText(state.keyPath, state.keyCut)}` : "";
  const how = state.controlled ? `the app controls it via ${codeName("prop", state.appControlsVia)}` : "the component owns this state";
  const where = route ? ` on ${routeInWords(route)}` : "";
  return `- State shown: ${codeName("prop", state.prop)} held at ${designerValue(state.forced)} on ${componentInWords(state.component)}${instance}${where} (${how}).`;
}

function heldLine(held: ProposalHeld): string {
  const props = held.props
    .map((prop) => `${codeName("prop", prop.name)} → ${prop.proposedUnset ? "unset" : designerValue(prop.proposed)}`)
    .join(", ");
  return `- ${componentInWords(held.component)} at ${nameText("anchor", held.anchor)} (${props}). ${oneLine(held.detail)}.`;
}

/** A fence longer than any run of backticks inside, so a note can't close it. */
function fenceFor(body: string): string {
  const longest = Math.max(0, ...[...body.matchAll(/`+/g)].map((match) => match[0].length));
  return "`".repeat(Math.max(3, longest + 1));
}

function section(title: string, lines: string[]): string[] {
  return lines.length === 0 ? [] : ["", `## ${title}`, ...lines];
}

/** The Copy Proposal text: what the designer pastes into their agent. */
export function proposalText(proposal: Proposal): string {
  const { project } = proposal;
  const commit = project.commit === null ? "unknown commit" : isName("commit", project.commit) ? project.commit.slice(0, 7) : pageText(project.commit);
  const tree = project.dirty ? " (uncommitted changes)" : "";
  const repo = project.repo === null ? "repo" : nameText("repo", project.repo);
  const lines = [`# ${oneLine(proposal.title)}`, `${repo}@${commit}${tree}${proposal.designer ? ` · by ${oneLine(proposal.designer)}` : ""}`];

  const several = proposal.routes.length > 1;
  const [only] = proposal.routes;
  const url = (route: ProposalRoute) => (route.url === null ? null : nameText("url", route.url));
  if (!several && only?.url) lines.push(`${url(only)}`);
  if (several) lines.push(`Pages: ${proposal.routes.map((route) => (route.url ? `${routeInWords(route.route)} ${url(route)}` : routeInWords(route.route))).join(", ")}`);

  lines.push("", INTRO, "", "Rules", ...proposal.howToApply.split("\n").map((rule) => `- ${oneLine(rule)}`));

  const where = (route: ProposalRoute) => (several ? route.route : null);
  const changes = proposal.routes.flatMap((route) => route.changes.map((change) => ({ change, route })));
  const apply = changes.filter(({ change }) => change.action === "apply").map(({ change, route }) => changeLine(change, where(route)));
  const askFirst = changes.filter(({ change }) => change.action === "ask-first").map(({ change, route }) => changeLine(change, where(route)));
  const context = proposal.routes.flatMap((route) => route.statesShown.map((state) => stateLine(state, where(route))));
  const flags = Object.entries(only?.flags ?? {});
  if (flags.length > 0) {
    context.push(`- ${flags.length === 1 ? "Flag preview" : "Flag previews"}: ${flags.map(([key, flag]) => `${codeName("flag", key)} = ${designerValue(flag)}`).join(", ")}.`);
  }
  const held = proposal.heldForReview.map(heldLine);

  if (changes.length === 0 && context.length === 0 && held.length === 0) lines.push("", "No changes proposed.");
  lines.push(...section(SECTIONS.apply, apply), ...section(SECTIONS.askFirst, askFirst));
  lines.push(...section(SECTIONS.context, context), ...section(SECTIONS.held, held));

  const json = jsonBlock(proposal);
  const fence = fenceFor(json);
  lines.push("", `## ${SECTIONS.json}`, `${fence}json`, json, fence);
  return `${lines.join("\n")}\n`;
}
