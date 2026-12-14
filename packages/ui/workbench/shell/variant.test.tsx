// @vitest-environment jsdom
// A variant's hover label (doc.tsx's `Variant`): the props the page's component was given in it,
// read from React as it draws, never a default, in the order its JSX writes them; a component given
// none reads as its JSX, with its words where it has words alone. Inside a Tooltip or a component
// that keeps its own state, the page's component is still the one labelled. Labelled, a board
// has nothing axe objects to.

import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, Chip, ChipGroup, Tag, Tooltip } from "../../src/index.js";
import { axeViolations } from "../../src/surface/render.fixture.js";
import { Example, type Page, propsLine, Variant, Variants, Workbench } from "./index.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};

/** Keeps a value of its own, as a states file's helpers do: the page's component is inside a render function. */
function Kept({ children }: { children(value: string, set: (value: string) => void): ReactNode }) {
  const [value, setValue] = useState("md");
  return <>{children(value, setValue)}</>;
}

const page = (name: string, children: ReactNode): Page => ({ id: name.toLowerCase(), name, group: "Controls", doc: `# ${name}\n\nIt does one thing.\n`, examples: [<Example key="one" title="One">{children}</Example>] });

const PAGES = [
  page(
    "Button",
    <Variants>
      <Variant>
        <Button variant="primary">Primary</Button>
      </Variant>
      <Variant>
        <Button>Soft</Button>
      </Variant>
      <Variant>
        <Tooltip words="Round">
          <Button iconOnly focusableWhenDisabled size="lg" onClick={noop}>
            <span className="sr-only">Round</span>
          </Button>
        </Tooltip>
      </Variant>
      <Variant>
        <Button iconOnly={false} size="lg">
          Corners
        </Button>
      </Variant>
      <Variant>
        <Button>{"a < b {name}"}</Button>
      </Variant>
    </Variants>,
  ),
  page(
    "ChipGroup",
    <Variants>
      <Variant>
        <Kept>
          {(value, set) => (
            <ChipGroup label="size" value={value} onChoose={set}>
              <Chip value="md">md</Chip>
            </ChipGroup>
          )}
        </Kept>
      </Variant>
      <Variant>
        <ChipGroup label="plan" value={null} onChoose={noop}>
          <Chip value="free">Free</Chip>
        </ChipGroup>
      </Variant>
    </Variants>,
  ),
  page(
    "Tag",
    <Variants>
      <Variant>
        <Tag variant="ok" icon={<Glyphed />}>
          Saved
        </Tag>
      </Variant>
    </Variants>,
  ),
  // A row of variants with a line of the workbench's beside it, as the patterns' "Last: …" is.
  page("Aside", [
    <Variants key="row">
      <Variant>
        <Button>One</Button>
      </Variant>
      <Variant>
        <Button>Two</Button>
      </Variant>
    </Variants>,
    <p key="said">Last: copy</p>,
  ]),
];

function Glyphed() {
  return <svg aria-hidden="true" />;
}

let container: HTMLElement;
let root: Root;

function draw(hash: string) {
  location.hash = hash;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={PAGES} stylesheet="" folder="src/" storage="loupe-test-variant" />));
}

/** The light board's surface. */
const lightBoard = () => container.querySelector('.wb-stage-half[data-theme="light"] [data-loupe-surface]') as HTMLElement;

/** The labels of the variants on the light board, in order: each caption's words before its box. */
const labels = () => {
  return [...(lightBoard().shadowRoot?.querySelectorAll(".wb-variant figcaption") ?? [])].map((caption) => caption.firstChild?.nodeType === Node.TEXT_NODE ? caption.firstChild.textContent : "");
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  container.remove();
  history.replaceState(null, "", location.pathname);
});

describe("a frame's name", () => {
  it("counts its variants with a line beside them", () => {
    draw("#aside");
    expect(container.querySelector(".wb-frame-name")?.textContent).toBe("Aside / One · 2");
  });
});

describe("a variant's label", () => {
  it("says the props the page's component was given, never a default, and reads one given none as its JSX", () => {
    draw("#button");
    expect(labels()).toEqual(['variant="primary"', "<Button>Soft</Button>", 'iconOnly focusableWhenDisabled size="lg"', 'iconOnly={false} size="lg"', '<Button>{"a < b {name}"}</Button>']);
  });

  it("leaves a labelled board nothing axe objects to", async () => {
    draw("#button");
    expect(await axeViolations(lightBoard())).toEqual([]);
  });

  it("finds the page's component inside one that keeps its own state, and writes null and an element as JSX does", () => {
    draw("#chipgroup");
    expect(labels()).toEqual(['label="size" value="md"', 'label="plan" value={null}']);
    act(() => root.unmount());
    container.remove();
    draw("#tag");
    expect(labels()).toEqual(['variant="ok" icon={<Glyphed />}']);
  });
});

describe("propsLine", () => {
  it("writes the props as JSX does, in their order, without children, the class or a handler", () => {
    expect(propsLine({ variant: "tool", iconOnly: true, n: 2, open: false, className: "x", children: "Go", onClick: noop, data: { a: 1 }, gone: undefined })).toBe('variant="tool" iconOnly n={2} open={false} data={…}');
    expect(propsLine({})).toBe("");
  });
});
