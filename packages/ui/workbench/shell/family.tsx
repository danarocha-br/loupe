// The workbenches as one set of docs: the switch between them at the side's head, and a page's
// pages in the other, under its lead. Each workbench runs on its own dev server, so a link to the
// other is to its port, on the host this page was opened on: `localhost` as the reader opens it,
// `127.0.0.1` as the visual check does. What each workbench passes is `workbench/family.ts`'s.

import { useId } from "react";

/** A workbench of the family, which the switch links to: its title, as its `mountWorkbench` names it, and the port its dev server listens on. */
export type FamilyMember = { title: string; port: number };
export type Family = {
  /** What the side's brand names: the family's name. */
  name: string;
  /** Each workbench, this one among them by its title, in the switch's order. */
  members: readonly FamilyMember[];
};

/** A page of another workbench: its id, its address there, and its name. */
export type RelatedPage = { id: string; name: string };
/** A page's pages in another workbench of the family. */
export type Related = {
  /** The other workbench's title, which the family gives its port. */
  in: string;
  /** What the line says before them: `Built with`. */
  words: string;
  /** By this workbench's page id, the other's pages. */
  pages: Readonly<Record<string, readonly RelatedPage[]>>;
};

/** A workbench's address, on this page's host, at a fragment of its own (`#button`) or its front page. */
export function addressOf(member: FamilyMember, hash = ""): string {
  return `${location.protocol}//${location.hostname}:${member.port}/${hash}`;
}

/**
 * The switch at the side's head: each workbench of the family, this one marked current and
 * linking to its own front page, the other to its own. Links, not tabs: each is a page of its own.
 */
export function FamilySwitch({ family, current }: { family: Family; current: string }) {
  return (
    <nav className="wb-family" aria-label={`${family.name} workbenches`}>
      <ul>
        {family.members.map((member) => (
          <li key={member.title}>
            {member.title === current ? (
              <a href="#all" aria-current="true">
                {member.title}
              </a>
            ) : (
              <a href={addressOf(member)}>{member.title}</a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * A page's pages in the other workbench, under its lead: what the line's words say, then a link
 * to each, named as its page and where it is, with an arrow that says it leaves this workbench.
 * Nothing for a page with none, or when the family doesn't know where the other workbench is.
 */
export function RelatedLine({ related, family, page }: { related: Related; family: Family | undefined; page: string }) {
  const id = useId();
  const pages = related.pages[page];
  const member = family?.members.find((each) => each.title === related.in);
  if (!pages?.length || !member) return null;
  return (
    <div className="wb-related">
      <p id={id} className="wb-related-words">
        {related.words}
      </p>
      <ul aria-labelledby={id}>
        {pages.map((each) => (
          <li key={each.id}>
            <a href={addressOf(member, `#${each.id}`)} aria-label={`${each.name}, in ${related.in}`}>
              {each.name}
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M4 3h5v5M8.75 3.25 3 9" />
              </svg>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
