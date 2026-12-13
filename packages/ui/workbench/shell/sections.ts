// A page's `.md` cut into what the page draws from it: the lead (its first
// paragraph, under the name), the rest of what comes before its first `##` (under the lead),
// and one section per `##` heading, each drawn as a numbered section of the page. A `##`
// inside a fenced block is code, not a heading.

export type Section = {
  /** Its address on the page, from its heading: `ARIA and keys` → `aria-and-keys`. */
  id: string;
  heading: string;
  /** What is under the heading, as written. */
  body: string;
};

export type DocParts = {
  /** The first paragraph after the title, on one line. */
  lead: string;
  /** What follows the lead before the first section, as written. */
  intro: string;
  sections: Section[];
};

/** The id of a page's section on the page, `button--variants`: its anchor, and where a frame's isolated view finds the frame. */
export function sectionId(page: string, section: string): string {
  return `${page}--${section}`;
}

/** A heading as an address: lower case, words joined by hyphens. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The `.md`'s parts, in the order the file writes them. */
export function parseDoc(source: string): DocParts {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  let titled = false;
  const before: string[] = [];
  const sections: { heading: string; lines: string[] }[] = [];
  let inFence = false;
  for (const line of lines) {
    if (line.startsWith("```")) inFence = !inFence;
    const h1 = !inFence && /^# (.*)$/.exec(line);
    const h2 = !inFence && /^## (.*)$/.exec(line);
    // The file's `#` title is the page's name, which the page draws from its entry: it is left out.
    if (h1 && !titled && sections.length === 0) titled = true;
    else if (h2) sections.push({ heading: (h2[1] as string).trim(), lines: [] });
    else (sections.at(-1)?.lines ?? before).push(line);
  }
  // The lead: the first run of plain lines, a paragraph, before anything else.
  let at = 0;
  while (at < before.length && (before[at] as string).trim() === "") at += 1;
  const lead: string[] = [];
  while (at < before.length && (before[at] as string).trim() !== "" && !/^(```|\||- |\d+\. |#)/.test((before[at] as string).trimStart())) lead.push((before[at++] as string).trim());
  return {
    lead: lead.join(" "),
    intro: before.slice(at).join("\n").trim(),
    sections: sections.map(({ heading, lines: body }) => ({ id: slug(heading), heading, body: body.join("\n").trim() })),
  };
}
