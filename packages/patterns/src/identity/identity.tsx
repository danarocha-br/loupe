// Identity (ADR 0003, DESIGN.md "Identity"): the top of the Inspector card, which says
// what is selected. Where it is written, with its verdict at its right; its visible name
// as the headline, its change numbers at the end of its line; then only the exceptions:
// tags, the scopes acting on it, what to run when it isn't generated and the actions that
// can act on it; and at its foot, the adapted Instances it is inside. The same block heads
// "Not on the page now".
//
// It draws `panelView()`'s `IdentityView`, in its words, and builds none. Back and the
// component are the header's (header/). The actions are the view's (they write, and offer to
// undo): it places them. See identity.md.

import type { CSSProperties, ReactNode, Ref } from "react";
import type { IdentityView, InspectorWords } from "../view.js";
import { FileIcon, Tag } from "@loupe/ui";
import { Keys, StatusChip, TagChip } from "../marks/marks.js";

export type IdentityProps = {
  /** What `panelView()` decided the block says: the Inspector's, or "Not on the page now"'s. */
  identity: IdentityView;
  words: InspectorWords;
  /** The app's language, for a name it wrote (`identity.ownName`): a screen reader reads it in that voice. */
  nameLang?: string;
  /** The headline, for the view that moves focus to it. */
  heading?: Ref<HTMLHeadingElement>;
  /** The view's buttons that act on it: Hold open, Reset this Instance. */
  actions?: ReactNode;
  /** The view's, after its actions: where Select multiple can't group it. */
  children?: ReactNode;
  /** An Instance it is inside, pressed: select it. */
  onCrumb?(id: string): void;
};

export function Identity({ identity, words, nameLang, heading, actions, children, onCrumb }: IdentityProps) {
  const { status, keys, name, nameTitle, where, whereTitle, id, note, tags, chips, held, notGenerated, crumbs } = identity;
  return (
    <div data-identity="" data-inside={crumbs.length > 0 ? "" : undefined}>
      {(where || status) && (
        <div data-identity-title="">
          {where && (
            <div data-identity-where="" data-testid="instance-id" data-id={id ?? undefined} title={whereTitle}>
              <FileIcon size={12} />
              <span>{typeof where === "string" ? where : `${where.file}${where.line}`}</span>
            </div>
          )}
          <div data-identity-status="">{status && <StatusChip status={status} />}</div>
        </div>
      )}
      {/* The change numbers end the headline's line and wrap with it. Beside the heading, not in it, whose name is the Instance's alone. */}
      <div data-identity-headline="" dir="auto">
        <h2 data-identity-name="" data-view-heading="" tabIndex={-1} ref={heading} title={nameTitle} lang={identity.ownName ? nameLang : undefined}>
          {name}
        </h2>
        {keys.length > 0 && " "}
        <Keys keys={keys} words={words} />
      </div>
      {note && <p data-identity-note="">{note}</p>}
      {(tags.length > 0 || chips.length > 0) && (
        <div data-identity-tags="" data-testid="chips">
          {tags.map((tag) => (
            <TagChip key={tag.kind} tag={tag} />
          ))}
          {chips.map((chip) => (
            <Tag key={chip}>{chip}</Tag>
          ))}
        </div>
      )}
      {held && held.length > 0 && (
        <ul role="list" data-identity-held="" data-testid="held-values">
          {held.map((value, index) => (
            <li key={index}>{value}</li>
          ))}
        </ul>
      )}
      {notGenerated && (
        <div data-identity-not-generated="" data-testid="not-generated">
          <span data-identity-not-generated-title="">{notGenerated.tag.text}</span> {words.run} <span data-identity-command="">{notGenerated.command}</span>{" "}
          {words.fromRootToReadProps}
        </div>
      )}
      {actions && <div data-identity-actions="">{actions}</div>}
      {children}
      {crumbs.length > 0 && (
        <div data-identity-inside="" data-testid="inside">
          <span data-identity-inside-label="">{words.inside}</span>
          <ol role="list" style={{ "--step-count": crumbs.length - 1 } as CSSProperties}>
            {/* Outermost first, each after the first a step further in, joined by an elbow; its parent last. */}
            {[...crumbs].reverse().map((crumb, depth) => (
              <li key={crumb.id} style={{ "--depth": depth } as CSSProperties}>
                <button type="button" onClick={() => onCrumb?.(crumb.id)}>
                  {crumb.label}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
