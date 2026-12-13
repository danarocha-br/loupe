// What a page's states file writes for the page's numbered sections: its Playground, a live
// copy of the thing whose props the reader presses, and its Examples, one section each, every
// variant labelled with the props it was given, read from React as it draws. A page that has
// them draws them in place of one frame of every state (`States`).
//
// An Example is data the page reads, never drawn where it is written: its title and note go
// on the page, its children on a stage in each theme, and its code behind View code. That
// code is the children's own JSX, as the states file writes it, with each `Variant` taken off
// (`exampleCode`, in the workbench's dev server): nothing is written twice.

import { createContext, isValidElement, type ReactNode, useContext, useLayoutEffect, useRef, useState } from "react";
import type { FrameWidthValue } from "./frame.js";
import { NOT_SHOWN, nameOf, passedProps, type Rendered } from "./inspect/parts.js";

export type ExampleProps = {
  /** Its heading, and its address: `Variants` is `#button/variants`. */
  title: string;
  /** A sentence or two: what it is for, or what to try. */
  note?: string;
  /** Its children's JSX as written, which the workbench's dev server fills in. Without it the example has no View code. */
  code?: string;
  /** The width its stage gives what it draws, as a frame's: a number of px, or `"fluid"`. */
  width?: FrameWidthValue;
  /** On the ground rather than a card: a card never sits on a card. */
  bare?: boolean;
  children: ReactNode;
};

/** One example of a page. Read by the page, never drawn itself. */
export function Example(_props: ExampleProps): null {
  return null;
}

/** An example's variants in one row, centred on its stage. */
export function Variants({ children }: { children: ReactNode }) {
  return <div className="wb-variants">{children}</div>;
}

/** The component a page is about, by name (`Button`): its examples' variants are labelled by the props it was given. */
const PageComponent = createContext<string | undefined>(undefined);

/** Labels the variants inside it by the props the component named `name` was given in each. */
export function VariantsOf({ name, children }: { name: string; children: ReactNode }) {
  return <PageComponent.Provider value={name}>{children}</PageComponent.Provider>;
}

/** A prop's value as JSX writes it in a label: `{null}`, `{<CheckIcon />}`, `{…}` for an object or a list. */
function written(prop: string, value: unknown): string {
  if (value === null) return `${prop}={null}`;
  if (isValidElement(value)) {
    return `${prop}={<${typeof value.type === "string" ? value.type : (nameOf(value.type) ?? "…")} />}`;
  }
  return typeof value === "object" ? `${prop}={…}` : attribute(prop, value);
}

/** The props a component was given, each by name with how its JSX writes it, in the order they were written. A handler, and what it draws inside it, are left out. */
export function writtenProps(props: Readonly<Record<string, unknown>>): [prop: string, written: string][] {
  return Object.entries(props)
    .filter(([prop, value]) => !NOT_SHOWN.has(prop) && value !== undefined && typeof value !== "function")
    .map(([prop, value]) => [prop, written(prop, value)]);
}

/** The props a component was given, on one line (`writtenProps`): `iconOnly size="lg"`. Empty where it was given none to write. */
export function propsLine(props: Readonly<Record<string, unknown>>): string {
  return writtenProps(props)
    .map(([, each]) => each)
    .join(" ");
}

/**
 * The first element of a component named `name` in `node`, as the JSX writes it, with its props:
 * what was written, before a wrapper clones it with props of its own (a Tooltip's trigger). None
 * inside a render function, which only React's tree has drawn.
 */
function writtenElement(node: ReactNode, name: string): Pick<Rendered, "name" | "props"> | undefined {
  if (Array.isArray(node)) {
    for (const each of node) {
      const found = writtenElement(each, name);
      if (found) return found;
    }
    return undefined;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return undefined;
  if (nameOf(node.type) === name) return { name, props: node.props };
  return writtenElement(node.props.children as ReactNode, name);
}

/** A component given no props but what it draws, as its JSX writes it: `<Kbd>Esc</Kbd>` for words alone, else `<Kbd>`. */
function bareLine(name: string, children: unknown): string {
  if (typeof children === "string") return `<${name}>${jsxText(children)}</${name}>`;
  if (typeof children === "number") return `<${name}>${children}</${name}>`;
  return `<${name}>`;
}

/** The room a variant's tag keeps from the edge of what clips it. */
const TAG_EDGE = 8;

/** An element's parent, or, at the top of a shadow root, its host. */
function parentAcrossShadow(element: Element): Element | null {
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

/** What clips `element`: its nearest ancestor, through shadow roots, that doesn't let it overflow. */
function clipOf(element: Element): HTMLElement | undefined {
  for (let at = parentAcrossShadow(element); at; at = parentAcrossShadow(at)) {
    if (at instanceof HTMLElement && getComputedStyle(at).overflowX !== "visible") return at;
  }
  return undefined;
}

/**
 * Keeps a variant's tag inside what clips it (its frame): moved inward from the edge it would
 * pass, and, wider than the frame, wrapped to its width.
 */
function placeTag(tag: HTMLElement): void {
  tag.style.removeProperty("--wb-inspect-shift");
  tag.style.removeProperty("--wb-inspect-max");
  delete tag.dataset.wrap;
  const clip = clipOf(tag);
  if (!clip) return;
  // Its client box, as drawn: what it shows, a scrollbar's room left out.
  const box = clip.getBoundingClientRect();
  const room = { left: box.left + clip.clientLeft, right: box.left + clip.clientLeft + clip.clientWidth };
  // Nothing laid out (jsdom, a frame not drawn yet): nothing to keep it inside.
  if (room.right <= room.left) return;
  const widest = room.right - room.left - 2 * TAG_EDGE;
  if (widest > 0 && tag.getBoundingClientRect().width > widest) {
    tag.dataset.wrap = "";
    tag.style.setProperty("--wb-inspect-max", `${widest}px`);
  }
  const at = tag.getBoundingClientRect();
  const past = Math.max(0, at.right - (room.right - TAG_EDGE)) - Math.max(0, room.left + TAG_EDGE - at.left);
  if (past !== 0) tag.style.setProperty("--wb-inspect-shift", `${-past}px`);
}

/**
 * One variant, as Loupe inspects a component on a page: pointed at or focused, it is outlined
 * in the selection's colour, with a tag of the props it was given (`variant="select"`), read from
 * React, never a default, and its measured box. Its component is the page's (`VariantsOf`), the
 * first so named in its JSX, else in what React drew of it (inside a render function), else the
 * outermost Loupe component; one given no props reads as its JSX, `<Kbd>Esc</Kbd>` or `<Button>`.
 * At rest the tag is hidden, so a row reads by the variants' own words; in the isolated view it
 * stays hidden, since the view names and measures a part itself. Near a frame's edge, the
 * tag moves inward to stay whole (`placeTag`).
 */
export function Variant({ children }: { children: ReactNode }) {
  const name = useContext(PageComponent);
  const item = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLElement>(null);
  const [label, setLabel] = useState<string>();
  const [box, setBox] = useState<string>();
  const read = () => {
    const passed = (name !== undefined ? writtenElement(children, name) : undefined) ?? (item.current ? passedProps(item.current, name) : undefined);
    setLabel(passed && (propsLine(passed.props) || bareLine(passed.name, passed.props.children)));
  };
  // Read once drawn, and again on each look: a variant's own state may change what it was given.
  useLayoutEffect(read, []);
  const measure = () => {
    read();
    const drawn = item.current?.firstElementChild?.getBoundingClientRect();
    if (!drawn) return;
    setBox(`${Math.round(drawn.width)} × ${Math.round(drawn.height)}`);
    // The frame may have changed width since: place it again, as drawn now.
    if (tag.current) placeTag(tag.current);
  };
  // Placed as its words change: once read, and once its box joins them.
  useLayoutEffect(() => {
    if (tag.current) placeTag(tag.current);
  }, [label, box]);
  return (
    <figure className="wb-variant" onPointerEnter={measure} onFocus={measure}>
      <div ref={item} className="wb-variant-item">
        {children}
      </div>
      <figcaption ref={tag} className="wb-inspect">
        {label}
        {box && <span className="wb-inspect-box">{label ? " · " : ""}{box}</span>}
      </figcaption>
    </figure>
  );
}

/** A prop's value the Playground can press: a word, a number, or on and off. */
export type Value = string | number | boolean;

/** The props a Playground draws with, by name. */
export type Props = Record<string, Value>;

/** One prop the reader can press, a chip for each of its values. */
export type Control<P extends Props> = {
  prop: keyof P & string;
  values: readonly P[keyof P][];
  /** The value the component gives it unless pressed, so the code line leaves it out: a constant, or one that follows the props before it (Button's `size` follows its `variant`). A required prop's is the value it starts at. */
  default: Value | ((props: Partial<P>) => Value);
  /** A prop the component has no default for (Dot's `tone`): the code line always writes it, and no chip is marked the default. */
  required?: boolean;
};

export type PlaygroundSpec<P extends Props> = {
  /** The component's name in the code line: `Button`. */
  name: string;
  /** In the order they are drawn, and resolved: a default may read only the props before it. */
  controls: readonly Control<P>[];
  /** The component with these props, on the stage. `set` writes a prop as the reader's own press does, for a preview that changes itself (a Switch turned on the stage), so the props, the inspector and the code line stay one. */
  render(props: P, set: <K extends keyof P & string>(prop: K, value: P[K]) => void): ReactNode;
  /** Its children in the code line. */
  children(props: P): string;
};

/** A Playground, typed by its props. */
export function playground<P extends Props>(spec: PlaygroundSpec<P>): PlaygroundSpec<Props> {
  return spec as unknown as PlaygroundSpec<Props>;
}

/** The default a control has, with the props before it. */
export function defaultOf<P extends Props>(control: Control<P>, before: Partial<P>): Value {
  return typeof control.default === "function" ? control.default(before) : control.default;
}

/** Every prop's value: what the reader pressed, or its default. */
export function resolve<P extends Props>(spec: PlaygroundSpec<P>, pressed: Partial<P>): P {
  const props: Partial<P> = {};
  for (const control of spec.controls) {
    const value = pressed[control.prop] ?? defaultOf(control, props);
    (props as Props)[control.prop] = value;
  }
  return props as P;
}

/** Whether a prop is only on or off, so a switch draws it. */
export const isSwitch = (values: readonly Value[]): boolean => values.length === 2 && values.every((value) => typeof value === "boolean");

/** A prop's value in words, as its Playground and the Part panel say it: `md`, `2`, `true`, or `none` for `false` among words (Toggle's `tone`). */
export function valueWords(value: Value, values: readonly Value[]): string {
  return value === false && values.some((option) => typeof option === "string") ? "none" : String(value);
}

/** A character reference, which JSX reads as the character it names in a quoted attribute and between tags: `&amp;`, `&#38;`. A lone `&` is itself. */
const REFERENCE = /&#?\w+;/;

/**
 * A prop as JSX writes it: `size="sm"`, `iconOnly`, `n={2}`. A `"` or a line break (a newline, `\r`,
 * U+2028 or U+2029) can't sit in a quoted attribute, and a character reference there is read as the
 * character it names, so each is written as a JS string: `value={"a\nb"}`. So is a `\`, `<` or `{`,
 * which the quotes would hold, to read as the plain characters they are and not as an escape or markup.
 */
export function attribute(prop: string, value: unknown): string {
  if (value === true) return prop;
  if (value === false || typeof value === "number") return `${prop}={${value}}`;
  if (typeof value === "string" && (/["\\<{\n\r\u2028\u2029]/.test(value) || REFERENCE.test(value))) return `${prop}={${JSON.stringify(value)}}`;
  return `${prop}="${value}"`;
}

/**
 * Words between tags. JSX text where that text is those words, else a JS string, `{"a < b"}`.
 * TypeScript rejects `>` and `}` as text, a line break there becomes a space, and a character reference
 * the character it names.
 */
export function jsxText(text: string): string {
  return /[<>{}\n\r\u2028\u2029]/.test(text) || REFERENCE.test(text) ? `{${JSON.stringify(text)}}` : text;
}

/** The props a Playground's code writes, each as JSX: those that differ from their default, and a required one always. */
function writtenParts<P extends Props>(spec: PlaygroundSpec<P>, props: P): string[] {
  const parts: string[] = [];
  const before: Partial<P> = {};
  for (const control of spec.controls) {
    const value = props[control.prop];
    if (control.required || value !== defaultOf(control, before)) {
      parts.push(attribute(control.prop, value));
    }
    (before as Props)[control.prop] = value as Value;
  }
  return parts;
}

/**
 * The Playground's code line: the component with the props pressed that differ from their default, and a required one always. Props the Playground doesn't press (a handler, a label) are left out, so it isn't always a whole call.
 * `more`, props it doesn't press that Tweak mode changed (Part panel), come after them. A tweaked `children` is
 * the words between the tags; the Playground's own `children()` is the JSX its author wrote, left as it is.
 */
export function codeLine<P extends Props>(spec: PlaygroundSpec<P>, props: P, more: Readonly<Record<string, Value>> = {}): string {
  const parts = writtenParts(spec, props);
  for (const [prop, value] of Object.entries(more)) if (prop !== "children") parts.push(attribute(prop, value));
  const open = [spec.name, ...parts].join(" ");
  const children = more.children === undefined || typeof more.children === "boolean" ? spec.children(props) : jsxText(String(more.children));
  return children === "" ? `<${open} />` : `<${open}>${children}</${spec.name}>`;
}

/** The longest a Playground's code stays on one line. */
const LINE = 60;

/**
 * The Playground's code as a file would hold it, for View code and Copy code: its line (`codeLine`) while that is
 * short, else its children on a line of their own, and its props one a line where they are still too many for one.
 */
export function codeBlock<P extends Props>(spec: PlaygroundSpec<P>, props: P): string {
  const line = codeLine(spec, props);
  if (line.length <= LINE) return line;
  const parts = writtenParts(spec, props);
  const children = spec.children(props);
  const end = children === "" ? " />" : ">";
  const open = [`<${spec.name}`, ...parts].join(" ");
  const opened = open.length + end.length <= LINE || parts.length === 0 ? `${open}${end}` : [`<${spec.name}`, ...parts.map((part) => `  ${part}`), end.trim()].join("\n");
  return children === "" ? opened : `${opened}\n  ${children}\n</${spec.name}>`;
}
