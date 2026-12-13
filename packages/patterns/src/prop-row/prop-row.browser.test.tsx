// A change number on a prop's row, as Chromium draws it: it pops in when a write from the row
// is what brought it, and is just drawn when it was there already, or comes as another Instance
// is chosen into the row.

import { afterEach, expect, it } from "vitest";
import { act, useState } from "react";
import { cleanup, renderInSurface } from "../testing.fixture.js";
import { SIZE, WORDS } from "../samples.js";
import type { PropItem } from "../view.js";
import { PropRow } from "./prop-row.js";

afterEach(cleanup);

const nothing = () => {};
const UNCHANGED: PropItem = { ...SIZE, key: null, change: null };
let show: (item: PropItem) => void;

function Kept({ initial, written }: { initial: PropItem; written: PropItem }) {
  const [item, setItem] = useState(initial);
  show = setItem;
  return <PropRow item={item} words={WORDS.inspector} onSet={() => setItem(written)} onText={nothing} onReset={nothing} onSelect={nothing} onHover={nothing} />;
}

/** The row, drawn from one view; `written` is the view a write from it brings. */
function draw(initial: PropItem, written: PropItem = SIZE) {
  const screen = renderInSurface(<Kept initial={initial} written={written} />);
  const badge = () => screen.queryByRole("img", { name: /^Change/ });
  const popping = () => {
    void getComputedStyle(badge()!).scale;
    return badge()!.getAnimations().length > 0;
  };
  const choose = async () => {
    await act(async () => screen.getByRole("radio", { name: /^lg/ }).click());
  };
  const become = async (item: PropItem) => {
    await act(async () => show(item));
  };
  return { badge, popping, choose, become };
}

it("pops the number a write from the row brings", async () => {
  const { badge, popping, choose } = draw(UNCHANGED);
  expect(badge()).toBeNull();
  await choose();
  expect(popping()).toBe(true);
});

it("just draws one that was there, or that comes with another Instance", async () => {
  const { popping, choose, become } = draw(SIZE);
  expect(popping()).toBe(false);
  await become({ ...UNCHANGED });
  await choose();
  expect(popping()).toBe(true);
  // Reset takes it; a number that then arrives with no write here is just drawn.
  await become({ ...UNCHANGED });
  await become(SIZE);
  expect(popping()).toBe(false);
});

it("forgets a write that brought no number", async () => {
  const { popping, choose, become } = draw(UNCHANGED, { ...UNCHANGED });
  await choose();
  await become(SIZE);
  expect(popping()).toBe(false);
});
