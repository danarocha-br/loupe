// A Playground's props shared by its page and its isolated view (`playground.ts`), on Button's own
// Playground, whose `size` follows its `look`: a prop's tweak runs from what the prop is without
// it, the other props as they are now, and a press is the page's, never a tweak.

import { afterEach, describe, expect, it } from "vitest";
import { BUTTON_PLAYGROUND } from "../../../states/button.js";
import { forgetPressed, playgroundState, pressedOf } from "./playground.js";
import { forgetTweaks, setPropTweak, tweaksOf } from "./state.js";

const FRAME = "button/playground";
const PART = { name: "Button", theme: "light" as const, path: [0] };

const now = () => playgroundState(BUTTON_PLAYGROUND, FRAME, pressedOf(FRAME), tweaksOf(FRAME));
/** A prop changed in the view's Props section, as its field does. */
const tweak = (prop: string, to: string | boolean) => setPropTweak(FRAME, { prop, from: now().baseOf(prop), to, part: PART });
const records = () => now().tweaks.map(({ record }) => record);

afterEach(() => {
  forgetTweaks();
  forgetPressed();
});

describe("a Playground's prop tweaks", () => {
  it("run from what the prop is now without them: a size set back to md under a primary look stays a tweak", () => {
    tweak("size", "lg");
    tweak("look", "primary");
    tweak("size", "md");
    expect(now().props.size).toBe("md");
    expect(records()).toEqual([
      { kind: "prop", target: "size", theme: null, from: "lg", to: "md" },
      { kind: "prop", target: "look", theme: null, from: "soft", to: "primary" },
    ]);
  });

  it("leave out a tweak the other props bring to its base, and bring it back as they move away", () => {
    tweak("size", "lg");
    tweak("look", "primary");
    expect(now().props.size).toBe("lg");
    expect(records().map(({ target }) => target)).toEqual(["look"]);
    expect(now().tweaked).toEqual(new Set(["look"]));
    tweak("look", "soft");
    expect(records()).toEqual([{ kind: "prop", target: "size", theme: null, from: "md", to: "lg" }]);
  });

  it("are none once set back to the base", () => {
    tweak("look", "primary");
    tweak("size", "md");
    tweak("size", "lg");
    expect(records().map(({ target }) => target)).toEqual(["look"]);
  });
});

describe("a press on the page", () => {
  it("takes a tweak of its prop away, and lets it follow its default only where it is one both as drawn and as pressed", () => {
    tweak("look", "primary");
    tweak("size", "md");
    // Under the soft look pressed, lg is no default: kept, though the tweaked look's default is lg.
    now().press("size", "lg");
    expect(records().map(({ target }) => target)).toEqual(["look"]);
    expect(pressedOf(FRAME)).toEqual({ size: "lg" });
    // Under the primary look drawn, md is no default: kept, and drawn.
    now().press("size", "md");
    expect(pressedOf(FRAME)).toEqual({ size: "md" });
    expect(now().props.size).toBe("md");
    // With the look put back, md is the default either way: it follows it again.
    tweak("look", "soft");
    now().press("size", "md");
    expect(pressedOf(FRAME)).toEqual({});
  });
});
