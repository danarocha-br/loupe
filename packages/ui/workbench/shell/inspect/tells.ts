// What tells a part from the others in the parts tree (tree.tsx), where its name alone can't: five
// Buttons are five rows reading `Button`.
//
// - The words it draws (`Primary`), which are what the eye matches with the board; a part that
//   draws none, an icon-only button, by the name it has for a screen reader.
// - The prop it differs by from the parts of its name beside it, as the board's chip writes it
//   (`variant="soft"`): never one they share, nor one whose values are words already in the rows.
// - Whether it is hidden now: a closed Tooltip's words are in the DOM, so it is a part, but
//   nothing of it is on the board.

import { useEffect, useState } from "react";
import { writtenProps } from "../doc.js";
import { liveComponent, ownComponentName, type Part } from "./parts.js";

export type Tell = {
  /** The first words it draws (`WORDS_MOST`), or its accessible name; none where it has neither. */
  words: string;
  /** The props it differs by, as JSX writes them; none where nothing differs. */
  props: string;
  /** Not drawn now: hidden `itself`, or `inside` a part that is. */
  hidden?: "itself" | "inside";
};

const oneLine = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

/**
 * The name `element` carries for a screen reader in its own attributes: none of what its contents
 * give it, which are its words, nor its `title`, which a board takes off while the pointer is over it
 * (`titleHolder`, pick.tsx).
 */
function nameGiven(element: Element): string {
  const root = element.getRootNode() as Document | ShadowRoot;
  const labels = (element.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean);
  return oneLine(labels.map((id) => root.getElementById(id)?.textContent ?? "").join(" ")) || oneLine(element.getAttribute("aria-label"));
}

/** Whether `element` is drawn on the page: one with no box of its own (`display: contents`), by the words and the elements in it. */
function isDrawn(element: Element): boolean {
  if (!element.checkVisibility || element.checkVisibility({ visibilityProperty: true })) return true;
  const { display, visibility } = getComputedStyle(element);
  if (display !== "contents") return false;
  return [...element.childNodes].some((node) => {
    if (node instanceof Element) return isDrawn(node);
    if (node.nodeType !== Node.TEXT_NODE || visibility !== "visible") return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getClientRects().length > 0;
  });
}

/** The words `element` draws, on one line; every word in it where it isn't drawn now. */
function wordsOf(element: Element): string {
  // `innerText` is the words as drawn: a closed popup's inside it left out. jsdom has none, nor has
  // an SVG element, and in a closed fold (`hidden="until-found"`) it is empty.
  const drawn = (element as Partial<HTMLElement>).innerText ?? element.textContent;
  return oneLine(drawn) || (isDrawn(element) ? "" : oneLine(element.textContent)) || nameGiven(element);
}

/** The most a row says of a part's words, in characters: a dialog's are every word in it. */
const WORDS_MOST = 60;

/** `words` cut at the last word that fits, and said to be. */
function cut(words: string): string {
  if (words.length <= WORDS_MOST) return words;
  const most = words.slice(0, WORDS_MOST);
  return `${most.slice(0, most.lastIndexOf(" ") > 0 ? most.lastIndexOf(" ") : WORDS_MOST)}…`;
}

type Told = { part: Part; words: string; props: ReadonlyMap<string, string>; values: ReadonlyMap<string, unknown> };

function told(part: Part): Told {
  const name = ownComponentName(part);
  const given = name === undefined ? {} : (liveComponent(part.element, name)?.props ?? {});
  // A `data-` attribute marks a part for a stylesheet or a test: it tells a reader nothing.
  const props = new Map(writtenProps(given).filter(([prop]) => !prop.startsWith("data-")));
  return { part, words: wordsOf(part.element), props, values: new Map(Object.entries(given)) };
}

/**
 * The props that tell `alike`, the parts of one name beside each other, apart: the first that is
 * different in each of them, else every one that differs between any two.
 */
function propsApart(alike: readonly Told[]): string[] {
  const words = new Set<unknown>(alike.map((each) => each.words));
  const written = (prop: string) => new Set(alike.map((each) => each.props.get(prop)));
  // A Tooltip's `words`, a Button's `title`: in the rows already.
  const said = (prop: string) => alike.every((each) => !each.props.has(prop) || words.has(oneLine(String(each.values.get(prop)))));
  const apart = [...new Set(alike.flatMap((each) => [...each.props.keys()]))].filter((prop) => written(prop).size > 1 && !said(prop));
  const alone = apart.find((prop) => written(prop).size === alike.length);
  return alone === undefined ? apart : [alone];
}

/** What tells each of `parts`, and of the parts in them, from the others, as the board draws them now. */
export function tellParts(parts: readonly Part[]): ReadonlyMap<Part, Tell> {
  const tells = new Map<Part, Tell>();
  const down = (level: readonly Part[], inHidden: boolean) => {
    const byName = new Map<string, Told[]>();
    for (const part of level) byName.set(part.name, [...(byName.get(part.name) ?? []), told(part)]);
    for (const alike of byName.values()) {
      const apart = propsApart(alike);
      for (const { part, words, props } of alike) {
        const hidden = inHidden ? "inside" : isDrawn(part.element) ? undefined : "itself";
        tells.set(part, { words: cut(words), props: apart.flatMap((prop) => props.get(prop) ?? []).join(" "), hidden });
      }
    }
    for (const part of level) down(part.children, tells.get(part)?.hidden !== undefined);
  };
  down(parts, false);
  return tells;
}

const BOARDS_OWN = new Set(["style", "title"]);

/**
 * Counts the changes drawn where `parts` are that add or remove no element, which reads the parts
 * again by itself (`useBoardParts`): words changed, a popup opened or closed, a prop tweaked. A
 * `style` is the trace's and the tools' own, set and taken back as they measure, and a `title` the
 * board's, off while the pointer is over it.
 */
export function useDrawn(parts: readonly Part[]): number {
  const [drawn, setDrawn] = useState(0);
  const root = parts[0]?.element.getRootNode();
  useEffect(() => {
    if (!root || typeof MutationObserver === "undefined") return;
    const again = () => setDrawn((count) => count + 1);
    const observer = new MutationObserver((records) => {
      if (records.some((record) => record.type === "characterData" || !BOARDS_OWN.has(record.attributeName ?? ""))) again();
    });
    observer.observe(root, { subtree: true, characterData: true, attributes: true });
    // A popup opened in the top layer changes no attribute; its toggle doesn't bubble.
    root.addEventListener("toggle", again, true);
    return () => {
      observer.disconnect();
      root.removeEventListener("toggle", again, true);
    };
  }, [root]);
  return drawn;
}
