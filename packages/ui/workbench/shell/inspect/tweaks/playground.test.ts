// A Playground's props shared by its page and its isolated view (`playground.ts`), on Button's own
// Playground, whose `size` follows its `variant`: a prop's tweak runs from what the prop is without
// it, the other props as they are now, and a press is the page's, never a tweak.

import { afterEach, describe, expect, it } from "vitest";
import { BUTTON_PLAYGROUND } from "../../../states/button.js";
import { forgetPressed, playgroundState, pressedOf } from "./playground.js";
import { forgetTweaks, setPropTweak, setTweak, tweaksOf } from "./state.js";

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
  it("run from what the prop is now without them: a size set back to md under a primary variant stays a tweak", () => {
    tweak("size", "lg");
    tweak("variant", "primary");
    tweak("size", "md");
    expect(now().props.size).toBe("md");
    expect(records()).toEqual([
      { kind: "prop", target: "size", theme: null, from: "lg", to: "md" },
      { kind: "prop", target: "variant", theme: null, from: "soft", to: "primary" },
    ]);
  });

  it("leave out a tweak the other props bring to its base, and bring it back as they move away", () => {
    tweak("size", "lg");
    tweak("variant", "primary");
    expect(now().props.size).toBe("lg");
    expect(records().map(({ target }) => target)).toEqual(["variant"]);
    expect(now().tweaked).toEqual(new Set(["variant"]));
    tweak("variant", "soft");
    expect(records()).toEqual([{ kind: "prop", target: "size", theme: null, from: "md", to: "lg" }]);
  });

  it("are none once set back to the base", () => {
    tweak("variant", "primary");
    tweak("size", "md");
    tweak("size", "lg");
    expect(records().map(({ target }) => target)).toEqual(["variant"]);
  });
});

describe("a press on the page", () => {
  it("takes a tweak of its prop away, and lets it follow its default only where it is one both as drawn and as pressed", () => {
    tweak("variant", "primary");
    tweak("size", "md");
    // Under the soft variant pressed, lg is no default: kept, though the tweaked variant's default is lg.
    now().press("size", "lg");
    expect(records().map(({ target }) => target)).toEqual(["variant"]);
    expect(pressedOf(FRAME)).toEqual({ size: "lg" });
    // Under the primary variant drawn, md is no default: kept, and drawn.
    now().press("size", "md");
    expect(pressedOf(FRAME)).toEqual({ size: "md" });
    expect(now().props.size).toBe("md");
    // With the variant put back, md is the default either way: it follows it again.
    tweak("variant", "soft");
    now().press("size", "md");
    expect(pressedOf(FRAME)).toEqual({});
  });
});

describe("a Playground's reset", () => {
  it("puts every prop back, pressed or tweaked, and leaves a token's tweak", () => {
    expect(now().changed).toBe(false);
    now().press("variant", "primary");
    tweak("size", "md");
    setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: PART });
    expect(now().changed).toBe(true);
    now().reset();
    expect(pressedOf(FRAME)).toEqual({});
    expect(now().props).toMatchObject({ variant: "soft", size: "md" });
    expect(now().changed).toBe(false);
    expect(tweaksOf(FRAME)).toHaveLength(1);
  });
});
