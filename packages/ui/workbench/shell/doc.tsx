// What a page's states file writes for the page's numbered sections: its Playground, a live
// copy of the thing whose props the reader presses, and its Examples, one section each, every
// variant labelled with the prop that draws it. A page that has them draws them in place of
// one frame of every state (`States`).
//
// An Example is data the page reads, never drawn where it is written: its title and note go
// on the page, its children on a stage in each theme, and its code behind View code. That
// code is the children's own JSX, as the states file writes it, with each `Variant` taken off
// (`exampleCode`, in the workbench's dev server): nothing is written twice.

import { type ReactNode, useRef, useState } from "react";
import type { FrameWidthValue } from "./frame.js";

export type ExampleProps = {
  /** Its heading, and its address: `Looks` is `#button/looks`. */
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

/**
 * One variant, as Loupe inspects a component on a page: pointed at or focused, it is outlined
 * in the selection's colour, with a tag of the prop that draws it (`look="select"`) and its
 * measured box. At rest the tag is hidden, so a row reads by the variants' own words.
 */
export function Variant({ label, children }: { label: string; children: ReactNode }) {
  const item = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<string>();
  const measure = () => {
    const at = item.current;
    const drawn = at?.firstElementChild?.getBoundingClientRect();
    if (!at || !drawn) return;
    // In CSS px whatever an isolated view magnifies it by: the item's own box says by how much.
    const scale = at.offsetWidth ? at.getBoundingClientRect().width / at.offsetWidth : 1;
    setBox(`${Math.round(drawn.width / scale)} × ${Math.round(drawn.height / scale)}`);
  };
  return (
    <figure className="wb-variant" onPointerEnter={measure} onFocus={measure}>
      <div ref={item} className="wb-variant-item">
        {children}
      </div>
      <figcaption className="wb-inspect">
        {label}
        {box && <span className="wb-inspect-box"> · {box}</span>}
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
  /** The value the component gives it unless pressed, so the code line leaves it out: a constant, or one that follows the props before it (Button's `size` follows its `look`). A required prop's is the value it starts at. */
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

/** A prop as the Playground's code line writes it: `size="sm"`, `round`, `n={2}`. */
/** A prop's value in words, as its Playground and the Part panel say it: `md`, `2`, `true`, or `none` for `false` among words (Toggle's `tone`). */
export function valueWords(value: Value, values: readonly Value[]): string {
  return value === false && values.some((option) => typeof option === "string") ? "none" : String(value);
}

export function attribute(prop: string, value: unknown): string {
  if (value === true) return prop;
  if (value === false || typeof value === "number") return `${prop}={${value}}`;
  return `${prop}="${value}"`;
}

/** The Playground's code line: the component with the props pressed that differ from their default, and a required one always. Props the Playground doesn't press (a handler, a label) are left out, so it isn't always a whole call. */
export function codeLine<P extends Props>(spec: PlaygroundSpec<P>, props: P): string {
  const parts: string[] = [];
  const before: Partial<P> = {};
  for (const control of spec.controls) {
    const value = props[control.prop];
    if (control.required || value !== defaultOf(control, before)) {
      parts.push(attribute(control.prop, value));
    }
    (before as Props)[control.prop] = value as Value;
  }
  const open = [spec.name, ...parts].join(" ");
  const children = spec.children(props);
  return children === "" ? `<${open} />` : `<${open}>${children}</${spec.name}>`;
}
