// @vitest-environment jsdom
// What tells a part from the others in the parts tree (tells.ts): the words it draws, or its
// accessible name, and the prop it differs by from the parts of its name beside it. Whether it is
// hidden takes layout: `tells.browser.test.tsx`.

import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Button, CheckIcon, Row, RowName } from "../../../src/index.js";
import { cleanup, renderInSurface } from "../../../src/surface/render.fixture.js";
import { type Part, readParts } from "./parts.js";
import { tellParts } from "./tells.js";
import { freshView } from "./view.fixture.js";

afterEach(cleanup);

/** Each part of what `drawn` renders, outermost first, as its row reads: its name, its words and its props. */
function rows(drawn: ReactNode): [name: string, words: string, props: string][] {
  freshView();
  const { shadow } = renderInSurface(<div data-testid="content">{drawn}</div>);
  const parts = readParts(shadow.querySelector('[data-testid="content"]') as HTMLElement);
  const tells = tellParts(parts);
  const down = (level: readonly Part[]): [string, string, string][] => level.flatMap((part) => [[part.name, tells.get(part)?.words ?? "", tells.get(part)?.props ?? ""], ...down(part.children)]);
  return down(parts);
}

describe("a row's words", () => {
  it("are what its part draws, on one line", () => {
    expect(
      rows(
        <Button>
          Save <b>all</b>
        </Button>,
      ),
    ).toEqual([["Button", "Save all", ""]]);
  });

  it("are its accessible name where it draws none, and none where it has neither", () => {
    expect(
      rows(
        <button type="button" data-slot="close" aria-label="Close">
          <CheckIcon />
        </button>,
      ),
    ).toEqual([
      ["close", "Close", ""],
      ["CheckIcon", "", ""],
    ]);
  });

  it("are the first of them where they are many, cut between two", () => {
    const [[, words] = ["", ""]] = rows(<Button>Resets every change made on this page and puts back each value the app gave it</Button>);
    expect(words).toBe("Resets every change made on this page and puts back each…");
  });
});

describe("a row's props", () => {
  it("are the one that is different in each part of its name beside it, not those they share", () => {
    expect(
      rows(
        <>
          <Button size="md" variant="soft">
            One
          </Button>
          <Button size="md" variant="primary" disabled>
            Two
          </Button>
        </>,
      ).map(([, , props]) => props),
    ).toEqual(['variant="soft"', 'variant="primary"']);
  });

  it("are every one that differs where none alone tells them all apart", () => {
    expect(
      rows(
        <>
          <Button size="md" variant="soft">
            Go
          </Button>
          <Button size="lg" variant="soft">
            Go
          </Button>
          <Button size="lg" variant="primary">
            Go
          </Button>
        </>,
      ).map(([, , props]) => props),
    ).toEqual(['size="md" variant="soft"', 'size="lg" variant="soft"', 'size="lg" variant="primary"']);
  });

  it("are none for a part alone of its name, nor for two alike", () => {
    expect(
      rows(
        <>
          <Row glyph={<CheckIcon size={12} />}>
            <RowName>Name</RowName>
          </Row>
          <Button variant="soft">Go</Button>
          <Button variant="soft">Go</Button>
        </>,
      ).filter(([, , props]) => props),
    ).toEqual([]);
  });

  it("never say again the words the rows have, nor a mark for a stylesheet", () => {
    expect(
      rows(
        <>
          <Button title="Save" data-first="">
            Save
          </Button>
          <Button title="Reset">Reset</Button>
        </>,
      ).map(([, , props]) => props),
    ).toEqual(["", ""]);
  });
});
