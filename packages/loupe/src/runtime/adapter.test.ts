// @vitest-environment jsdom
import {
  act,
  cloneElement,
  createContext,
  createElement as h,
  type ReactElement,
  type Ref,
  memo,
  useContext,
  useRef,
  useState,
} from "react";
import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANCHOR_ATTRIBUTE, callSiteHint, callSiteId, instanceId, SOURCE_ATTRIBUTE, uniqueId } from "../call-site.js";
import { createAdapter } from "./adapter.js";
import { debugOf, type LoupeDebug } from "./debug.js";
import { resetLoupe } from "./slot.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ButtonProps = {
  variant?: string;
  disabled?: boolean;
  children?: React.ReactNode;
  ref?: Ref<HTMLButtonElement>;
  onClick?: () => void;
};

function DsButton({ variant = "default", ref, ...props }: ButtonProps) {
  return h("button", { ...props, ref, "data-variant": variant });
}
DsButton.slot = "button";

const Button = createAdapter("Button", DsButton);
const buttonSite = (ordinal: number) => ({ path: "app/page.tsx", enclosing: "Page", component: "Button", ordinal });
const anchor = (n: number) => callSiteId(buttonSite(n));
// What the id becomes when a second Instance mounts under it with no key to tell them apart.
const duplicate = (id: string) => uniqueId(id, new Set([id]));

let container: HTMLDivElement;
let root: Root;
let loupe: LoupeDebug;

beforeEach(() => {
  resetLoupe();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  loupe = debugOf();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const render = (element: ReactElement) => act(() => root.render(element));
const buttons = () => [...container.querySelectorAll("button")];

describe("createAdapter", () => {
  it("registers each Instance as anchor plus app-authored key path, and repeated Instances stay independent", () => {
    render(
      h(
        "ul",
        null,
        ["m1", "m2"].map((id) =>
          h("li", { key: id }, h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps)),
        ),
      ),
    );
    expect(loupe.list().map((row) => row.id)).toEqual([instanceId(anchor(1), "m1"), instanceId(anchor(1), "m2")]);
    expect(loupe.status).toEqual({ overrides: true });

    act(() => {
      loupe.set(instanceId(anchor(1), "m2"), "variant", "destructive");
    });
    expect(buttons().map((button) => button.dataset.variant)).toEqual(["ghost", "destructive"]);

    act(() => {
      loupe.reset(instanceId(anchor(1), "m2"));
    });
    expect(buttons().map((button) => button.dataset.variant)).toEqual(["ghost", "ghost"]);
  });

  it("reports the live Current value next to the Override, and keeps the anchor in the DOM", () => {
    function Page() {
      const [count, setCount] = useState(0);
      return h(
        Button,
        { disabled: count > 0, onClick: () => setCount(count + 1), [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps,
        `clicked ${count}`,
      );
    }
    render(h(Page));
    act(() => {
      loupe.set(anchor(1), "variant", "outline");
    });
    expect(loupe.props(anchor(1))).toMatchObject({
      current: { disabled: false, children: "clicked 0" },
      overrides: { variant: "outline" },
      sources: { variant: "instance", disabled: "app" },
    });

    act(() => buttons()[0]?.click());
    expect(loupe.props(anchor(1)).current).toMatchObject({ disabled: true, children: "clicked 1" });
    expect(buttons()[0]?.dataset.variant).toBe("outline");
    expect(buttons()[0]?.getAttribute(ANCHOR_ATTRIBUTE)).toBe(anchor(1));
  });

  it("passes refs through, with an Override applied", () => {
    let node: HTMLButtonElement | null = null;
    function Page() {
      const ref = useRef<HTMLButtonElement>(null);
      node = null;
      React.useEffect(() => {
        node = ref.current;
      });
      return h(Button, { ref, [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps);
    }
    render(h(Page));
    act(() => {
      loupe.set(anchor(1), "variant", "outline");
    });
    expect(node).toBe(buttons()[0]);
  });

  it("works as a cloned `render` element: library keys and props pass through, the key is not app-authored", () => {
    // Shaped like Base UI's useRender: clones the element with a generated key,
    // its own ref and its own props.
    function Trigger({ render: element }: { render: ReactElement<ButtonProps> }) {
      const ref = useRef<HTMLButtonElement>(null);
      return cloneElement(element, {
        key: "base-ui-_R_abc_",
        ref,
        onClick: () => {},
        "aria-haspopup": "menu",
      } as ButtonProps & { key: string });
    }
    render(
      h(
        "div",
        { key: "row-1" },
        h(Trigger, { render: h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps) }),
      ),
    );
    // `row-1` is the app's key; Base UI's generated one is left out.
    const [row] = loupe.list();
    expect(row?.id).toBe(instanceId(anchor(1), "row-1"));
    act(() => {
      loupe.set(instanceId(anchor(1), "row-1"), "variant", "destructive");
    });
    expect(buttons()[0]?.getAttribute("aria-haspopup")).toBe("menu");
    expect(buttons()[0]?.dataset.variant).toBe("destructive");
  });

  it("leaves context alone", () => {
    const Theme = createContext("light");
    const Themed = createAdapter("Themed", (props: { label: string }) =>
      h("span", null, `${props.label}:${useContext(Theme)}`),
    );
    const themed = callSiteId({ path: "x", enclosing: "X", component: "Themed", ordinal: 1 });
    render(h(Theme.Provider, { value: "dark" }, h(Themed, { label: "a", [ANCHOR_ATTRIBUTE]: themed } as { label: string })));
    act(() => {
      loupe.set(themed, "label", "b");
    });
    expect(container.textContent).toBe("b:dark");
  });

  it("applies an Override behind a React.memo parent that does not rerender", () => {
    const Row = memo(function Row() {
      return h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps);
    });
    render(h(Row));
    act(() => {
      loupe.set(anchor(1), "variant", "destructive");
    });
    expect(buttons()[0]?.dataset.variant).toBe("destructive");
  });

  it("adapts a memo component without becoming one, and hoists its statics", () => {
    const renders = vi.fn();
    const MemoButton = memo(function MemoButton(props: ButtonProps) {
      renders();
      return h("button", { "data-variant": props.variant });
    });
    const Adapted = createAdapter("MemoButton", MemoButton);
    expect(typeof Adapted).toBe("function");
    expect((Adapted as unknown as { $$typeof?: unknown }).$$typeof).toBeUndefined();
    expect((Button as unknown as typeof DsButton).slot).toBe("button");

    const memoButton = callSiteId({ path: "x", enclosing: "X", component: "MemoButton", ordinal: 1 });
    render(h(Adapted, { variant: "ghost", [ANCHOR_ATTRIBUTE]: memoButton } as ButtonProps));
    act(() => {
      loupe.set(memoButton, "variant", "outline");
    });
    expect(buttons()[0]?.dataset.variant).toBe("outline");
  });

  it("re-registers under the new id when the call site's anchor changes", () => {
    render(h(Button, { [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps));
    render(h(Button, { [ANCHOR_ATTRIBUTE]: anchor(2) } as ButtonProps));
    expect(loupe.list().map((row) => row.id)).toEqual([anchor(2)]);
  });

  it("keeps an Override across an unmount and remount under the same id", () => {
    render(h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps));
    act(() => {
      loupe.set(anchor(1), "variant", "destructive");
    });
    render(h("div"));
    render(h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps));
    expect(buttons()[0]?.dataset.variant).toBe("destructive");
  });

  describe("group and page scopes", () => {
    // Two call sites of Button: a repeated row trigger, and a second, single one.
    const rows = (ids: string[], extra?: ReactElement) =>
      h(
        "div",
        null,
        ids.map((id) => h("div", { key: id }, h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps))),
        h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(2) } as ButtonProps),
        extra,
      );
    const variants = () => buttons().map((button) => button.dataset.variant);

    it("a group Override changes every Instance of its call site and no other; page scope reaches both", () => {
      render(rows(["m1", "m2", "m3"]));
      act(() => {
        loupe.set(instanceId(anchor(1), "m2"), "variant", "outline", "group");
      });
      expect(variants()).toEqual(["outline", "outline", "outline", "ghost"]);
      expect(loupe.props(instanceId(anchor(1), "m1")).sources.variant).toBe("group");

      act(() => {
        loupe.set(anchor(2), "variant", "secondary", "page");
      });
      expect(variants()).toEqual(["outline", "outline", "outline", "secondary"]);
      expect(loupe.props(anchor(2)).sources.variant).toBe("page");

      act(() => {
        loupe.reset(instanceId(anchor(1), "m1"), undefined, "group");
      });
      expect(variants()).toEqual(["secondary", "secondary", "secondary", "secondary"]);
    });

    it("a write back to what every Instance in the scope shows anyway drops that scope's Override", () => {
      render(rows(["m1", "m2"]));
      const m1 = instanceId(anchor(1), "m1");
      // At This instance: ghost → outline → ghost leaves no change.
      act(() => loupe.set(m1, "variant", "outline"));
      expect(loupe.records()).toHaveLength(1);
      act(() => loupe.set(m1, "variant", "ghost"));
      expect(loupe.records()).toEqual([]);
      expect(variants()).toEqual(["ghost", "ghost", "ghost"]);
      // Writing the app's own value makes no change in the first place.
      act(() => loupe.set(m1, "variant", "ghost", "group"));
      expect(loupe.records()).toEqual([]);

      // At a group, only when every member would show it: m1 holds its own value, so the
      // group's ghost still changes nothing m2 shows, and goes; m1's own stays.
      act(() => {
        loupe.set(m1, "variant", "secondary");
        loupe.set(m1, "variant", "outline", "group");
      });
      act(() => loupe.set(m1, "variant", "ghost", "group"));
      expect(loupe.records().map((record) => record.target.scope)).toEqual(["instance"]);
      expect(variants()).toEqual(["secondary", "ghost", "ghost"]);

      // A narrower scope written back to what the wider one shows drops too: the page's value wins again.
      act(() => {
        loupe.reset(m1, "variant");
        loupe.set(m1, "variant", "outline", "page");
        loupe.set(m1, "variant", "secondary");
      });
      act(() => loupe.set(m1, "variant", "outline"));
      expect(loupe.records().map((record) => record.target.scope)).toEqual(["page"]);
      expect(variants()).toEqual(["outline", "outline", "outline"]);
    });

    it("counts an unset prop as its default only where the metadata knows it", () => {
      const Known = createAdapter("Known", DsButton, {
        props: {
          variant: {
            editable: true,
            from: "repo",
            kind: "options",
            status: "verified",
            options: ["default", "outline"],
            default: { source: "destructure", value: "default" },
          },
        },
      });
      const site = callSiteId({ path: "app/page.tsx", enclosing: "Page", component: "Known", ordinal: 1 });
      render(h("div", null, h(Known, { [ANCHOR_ATTRIBUTE]: site } as ButtonProps), h(Button, { [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps)));
      // Not set, its default known: outline, then default again, is no change.
      act(() => loupe.set(site, "variant", "outline"));
      act(() => loupe.set(site, "variant", "default"));
      expect(loupe.records()).toEqual([]);
      // Not set and no default known: "default" is a value written, so it stays a change.
      act(() => loupe.set(anchor(1), "variant", "default"));
      expect(loupe.records()).toHaveLength(1);
    });

    it("an Instance that mounts later joins its group and page on its first frame", () => {
      render(rows(["m1"]));
      act(() => {
        loupe.set(instanceId(anchor(1), "m1"), "variant", "outline", "group");
        loupe.set(instanceId(anchor(1), "m1"), "disabled", true, "page");
      });
      render(rows(["m1", "m2"]));
      expect(variants()).toEqual(["outline", "outline", "ghost"]);
      expect(buttons().map((button) => button.disabled)).toEqual([true, true, true]);
    });

    it("an excluded Instance keeps its exclusion through a rerender and a remount", () => {
      render(rows(["m1", "m2"]));
      act(() => {
        loupe.set(instanceId(anchor(1), "m1"), "variant", "outline", "group");
        loupe.exclude(instanceId(anchor(1), "m1"), "group");
      });
      expect(variants()).toEqual(["ghost", "outline", "ghost"]);

      render(rows(["m1", "m2"], h("span", null, "rerendered")));
      expect(variants()).toEqual(["ghost", "outline", "ghost"]);

      render(h("div"));
      render(rows(["m1", "m2"]));
      expect(variants()).toEqual(["ghost", "outline", "ghost"]);
      expect(loupe.records()).toEqual([
        {
          target: { scope: "group", anchor: anchor(1) },
          values: { variant: "outline" },
          excluded: [instanceId(anchor(1), "m1")],
          suspended: null,
          mounted: [instanceId(anchor(1), "m2")],
        },
      ]);

      act(() => {
        loupe.include(instanceId(anchor(1), "m1"), "group");
      });
      expect(variants()).toEqual(["outline", "outline", "ghost"]);
    });

    it("a page Override stops reaching an Instance that outlives a navigation to another route", async () => {
      history.replaceState(null, "", "/members");
      render(rows(["m1"]));
      act(() => {
        loupe.set(anchor(2), "variant", "secondary", "page");
      });
      expect(variants()).toEqual(["secondary", "secondary"]);
      try {
        await act(async () => history.pushState(null, "", "/billing"));
        expect(variants()).toEqual(["ghost", "ghost"]);
      } finally {
        history.replaceState(null, "", "/");
      }
    });

    it("a navigation from an insertion effect, as Next makes one, schedules no update inside it", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      history.replaceState(null, "", "/members");
      function Navigate({ to }: { to: string }) {
        React.useInsertionEffect(() => {
          if (location.pathname !== to) history.pushState(null, "", to);
        });
        return null;
      }
      try {
        render(rows(["m1"], h(Navigate, { to: "/members" })));
        act(() => {
          loupe.set(anchor(2), "variant", "secondary", "page");
        });
        await act(async () => root.render(rows(["m1"], h(Navigate, { to: "/billing" }))));
        expect(variants()).toEqual(["ghost", "ghost"]);
        expect(error).not.toHaveBeenCalledWith(expect.stringContaining("useInsertionEffect must not schedule updates"));
      } finally {
        history.replaceState(null, "", "/");
      }
    });

    it("refuses a group for an Instance with no anchored call site", () => {
      render(h(Button, { variant: "ghost" }));
      const [row] = loupe.list();
      expect(() => loupe.set(row?.id ?? "", "variant", "outline", "group")).toThrow(/no group/);
    });
  });

  it("mounts a component again when a hold on a State prop the app leaves to it starts and ends", () => {
    type MenuProps = { open?: boolean; onOpenChange?: (open: boolean) => void };
    // Like a menu root: it keeps its own open state unless the app controls it.
    const Menu = createAdapter(
      "Menu",
      ({ open }: MenuProps) => {
        const [own] = React.useState(false);
        return h("div", { "data-open": String(open ?? own) });
      },
      { state: ["open"] },
    );
    const id = callSiteId({ path: "app/page.tsx", enclosing: "Page", component: "Menu", ordinal: 1 });
    render(h(Menu, { [ANCHOR_ATTRIBUTE]: id } as MenuProps));
    const node = () => container.querySelector("div") as HTMLElement;
    const before = node();
    expect(before.dataset.open).toBe("false");
    act(() => {
      loupe.set(id, "open", true);
    });
    expect(node().dataset.open).toBe("true");
    expect(node()).not.toBe(before);
    const held = node();
    act(() => {
      loupe.reset(id, "open");
    });
    // Uncontrolled again, from its own first render: closed.
    expect(node().dataset.open).toBe("false");
    expect(node()).not.toBe(held);
  });

  it("keeps a component mounted when the app controls the State prop an Override holds", () => {
    type MenuProps = { open?: boolean; onOpenChange?: (open: boolean) => void };
    const Menu = createAdapter("Menu", ({ open }: MenuProps) => h("div", { "data-open": String(open) }), { state: ["open"] });
    const id = callSiteId({ path: "app/page.tsx", enclosing: "Page", component: "Menu", ordinal: 1 });
    render(h(Menu, { open: false, onOpenChange: () => {}, [ANCHOR_ATTRIBUTE]: id } as MenuProps));
    const before = container.querySelector("div");
    act(() => {
      loupe.set(id, "open", true);
    });
    expect(container.querySelector("div")).toBe(before);
    expect((before as HTMLElement).dataset.open).toBe("true");
  });

  it("names a picked DOM node's Instance", () => {
    render(h("div", { key: "a" }, h(Button, { [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps, h("i", null, "x"))));
    const icon = container.querySelector("i") as Element;
    expect(loupe.pick(icon)).toBe(instanceId(anchor(1), "a"));
  });

  it("tells apart Instances from one call site with no key, and suspends an Override that now matches both", () => {
    const row = () => h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps);
    render(h("div", null, row()));
    act(() => {
      loupe.set(anchor(1), "variant", "destructive");
    });
    render(h("div", null, row(), h("span", null, row())));
    expect(loupe.list().map((r) => r.id)).toEqual([anchor(1), duplicate(anchor(1))]);
    // `~2` is mount order: never applied to a guess.
    expect(buttons().map((button) => button.dataset.variant)).toEqual(["ghost", "ghost"]);
    expect(loupe.records()[0]?.suspended).toEqual({ reason: "ambiguous", ids: [anchor(1)] });
    expect(() => loupe.reapply({ scope: "instance", id: anchor(1) })).toThrow(/more than one Instance/);
    act(() => {
      loupe.discard({ scope: "instance", id: anchor(1) });
    });
    expect(loupe.records()).toEqual([]);
  });

  it("suspends an Override when a duplicate takes the free id while `~2` is still mounted", () => {
    const row = () => h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps);
    render(h("div", null, h("p", null, row()), h("p", null, row())));
    expect(loupe.list().map((r) => r.id)).toEqual([anchor(1), duplicate(anchor(1))]);
    act(() => {
      loupe.set(duplicate(anchor(1)), "variant", "destructive");
    });
    // The first unmounts; a new one mounts in its place and takes the free base id.
    render(h("div", null, null, h("p", null, row())));
    render(h("div", null, h("section", null, row()), h("p", null, row())));
    expect(loupe.list().map((r) => r.id).sort()).toEqual([anchor(1), duplicate(anchor(1))]);
    expect(buttons().map((button) => button.dataset.variant)).toEqual(["ghost", "ghost"]);
    expect(loupe.records()[0]?.suspended).toEqual({ reason: "ambiguous", ids: [duplicate(anchor(1))] });
  });

  describe("kept across unmount, suspended for review", () => {
    // A dialog: its confirm Button mounts only while it is open. 2nd of `total` Buttons.
    const source = (total: number) => callSiteHint(buttonSite(2), { line: 12, column: 7, total });
    const dialog = (open: boolean, total = 2) =>
      h(
        "div",
        null,
        open
          ? h(Button, { variant: "default", [ANCHOR_ATTRIBUTE]: anchor(2), [SOURCE_ATTRIBUTE]: source(total) } as ButtonProps)
          : null,
      );
    const confirm = { scope: "instance", id: anchor(2) } as const;

    it("an Override on a dialog's confirm Button survives close and reopen, and is listed while closed", () => {
      render(dialog(true));
      act(() => {
        loupe.set(anchor(2), "variant", "destructive");
      });
      render(dialog(false));
      expect(buttons()).toEqual([]);
      expect(loupe.records()).toEqual([
        { target: confirm, values: { variant: "destructive" }, excluded: [], suspended: null, mounted: [] },
      ]);
      render(dialog(true));
      expect(buttons()[0]?.dataset.variant).toBe("destructive");
      expect(loupe.records()[0]?.mounted).toEqual([anchor(2)]);
    });

    it("a call added before it while the dialog is closed suspends the Override on reopen; the record stays", () => {
      render(dialog(true));
      act(() => {
        loupe.set(anchor(2), "variant", "destructive");
      });
      render(dialog(false));
      render(dialog(true, 3));
      expect(buttons()[0]?.dataset.variant).toBe("default");
      expect(loupe.props(anchor(2)).sources.variant).toBe("app");
      expect(loupe.records()[0]).toMatchObject({
        values: { variant: "destructive" },
        suspended: { reason: "code-changed", anchor: anchor(2), was: 2, now: 3 },
      });
      expect(() => loupe.set(anchor(2), "size", "sm")).toThrow(/suspended/);
      // Writing the app's own value is refused too, rather than dropping the held change.
      expect(() => loupe.set(anchor(2), "variant", "default")).toThrow(/suspended/);
      expect(loupe.records()[0]?.values).toEqual({ variant: "destructive" });

      act(() => {
        loupe.reapply(confirm);
      });
      expect(buttons()[0]?.dataset.variant).toBe("destructive");
    });

    it("a call added while it is mounted suspends it on that render, before paint", () => {
      render(dialog(true));
      act(() => {
        loupe.set(anchor(2), "variant", "destructive");
      });
      render(dialog(true, 3));
      expect(buttons()[0]?.dataset.variant).toBe("default");
      expect(loupe.records()[0]?.suspended).toMatchObject({ reason: "code-changed" });
    });

    // The confirm Button, plus a second one from its call site with no key to tell them apart.
    const twice = (total: number) => {
      const confirmButton = () =>
        h(Button, { variant: "default", [ANCHOR_ATTRIBUTE]: anchor(2), [SOURCE_ATTRIBUTE]: source(total) } as ButtonProps);
      return h("div", null, confirmButton(), h("span", null, confirmButton()));
    };

    const secondDuplicate = { scope: "instance", id: duplicate(anchor(2)) } as const;
    // At 3 uses, a record pinned at 2 is held for changed code.
    const cases = [
      ["held for changed code", 3],
      ["not held", 2],
    ] as const;

    it.each(cases)("a discarded record %s comes back ambiguous when a second Instance took its id while it was away", (_, total) => {
      render(dialog(true));
      act(() => {
        loupe.set(anchor(2), "variant", "destructive");
      });
      render(dialog(true, total));
      const saved = loupe.records();
      act(() => {
        loupe.discard(confirm);
      });
      render(twice(total));
      act(() => {
        loupe.restore(saved);
      });
      expect(loupe.records()[0]).toMatchObject({
        values: { variant: "destructive" },
        suspended: { reason: "ambiguous", ids: [anchor(2)] },
      });
      expect(() => loupe.reapply(confirm)).toThrow(/more than one Instance/);
      expect(buttons().map((button) => button.dataset.variant)).toEqual(["default", "default"]);
    });

    it("a discarded record comes back held for changed code when its call site changed while it was away", () => {
      render(dialog(true));
      act(() => {
        loupe.set(anchor(2), "variant", "destructive");
      });
      const saved = loupe.records();
      act(() => {
        loupe.discard(confirm);
      });
      render(dialog(true, 3));
      act(() => {
        loupe.restore(saved);
      });
      expect(loupe.records()[0]?.suspended).toEqual({ reason: "code-changed", anchor: anchor(2), was: 2, now: 3 });
      expect(buttons()[0]?.dataset.variant).toBe("default");
      act(() => {
        loupe.reapply(confirm);
      });
      expect(buttons()[0]?.dataset.variant).toBe("destructive");
    });

    it("it comes back ambiguous too when the second Instance has left again, as had it never been discarded", () => {
      render(dialog(true));
      act(() => {
        loupe.set(anchor(2), "variant", "destructive");
      });
      const saved = loupe.records();
      act(() => {
        loupe.discard(confirm);
      });
      render(twice(2));
      render(dialog(true));
      act(() => {
        loupe.restore(saved);
      });
      expect(loupe.records()[0]?.suspended).toEqual({ reason: "ambiguous", ids: [anchor(2)] });
      expect(buttons()[0]?.dataset.variant).toBe("default");
    });

    it.each(cases)("a record %s, set on a duplicate that was mounted already, comes back as it was", (_, total) => {
      render(twice(2));
      act(() => {
        loupe.set(duplicate(anchor(2)), "variant", "destructive");
      });
      render(twice(total));
      const saved = loupe.records();
      act(() => {
        loupe.discard(secondDuplicate);
      });
      act(() => {
        loupe.restore(saved);
      });
      expect(loupe.records()).toEqual(saved);
      expect(buttons()[1]?.dataset.variant).toBe(total === 2 ? "destructive" : "default");
    });

    it("a fresh registry, as after a reload, holds nothing", () => {
      render(dialog(true));
      act(() => {
        loupe.set(anchor(2), "variant", "destructive");
      });
      act(() => root.unmount());
      resetLoupe();
      root = createRoot(container);
      loupe = debugOf();
      render(dialog(true));
      expect(loupe.records()).toEqual([]);
      expect(buttons()[0]?.dataset.variant).toBe("default");
    });
  });

  it("lists server-rendered Instances from _debugInfo, inspect-only, with their key path", () => {
    const badgeSite = { path: "app/page.tsx", enclosing: "MembersPage", component: "Badge", ordinal: 1 };
    const BADGE = callSiteId(badgeSite);
    const BADGE_HINT = callSiteHint(badgeSite, { line: 26, column: 13, total: 1 });
    const fiber = (key: string | null, extra: object = {}) => ({
      tag: 5,
      key,
      type: "span",
      memoizedProps: {},
      return: null,
      child: null,
      sibling: null,
      alternate: null,
      stateNode: null,
      ...extra,
    });
    const badge = fiber(null, {
      _debugInfo: [
        { name: "MembersPage", env: "Server", props: {} },
        {
          name: "Badge",
          env: "Server",
          props: { variant: "muted", [ANCHOR_ATTRIBUTE]: BADGE, [SOURCE_ATTRIBUTE]: BADGE_HINT },
        },
      ],
    });
    const row = fiber("m2", { child: badge });
    badge.return = row as never;
    const host = fiber(null, { tag: 3, child: row });
    (host as { stateNode: unknown }).stateNode = { current: host };
    row.return = host as never;
    const doc = document as unknown as Record<string, unknown>;
    doc.__reactContainer$test = host;
    try {
      expect(loupe.scan()).toEqual([
        {
          id: instanceId(BADGE, "m2"),
          component: "Badge",
          anchor: BADGE,
          hint: BADGE_HINT,
          env: "Server",
          props: { variant: "muted" },
        },
      ]);
      expect(loupe.list()).toMatchObject([{ rendered: "server", editable: false }]);
      expect(() => loupe.set(instanceId(BADGE, "m2"), "variant", "default")).toThrow(
        /Server Component/,
      );
    } finally {
      delete doc.__reactContainer$test;
    }
  });

  it("goes inspect-only when React names a different fiber than the rendering Adapter", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const internals = (React as unknown as Record<string, Record<string, unknown>>)
      .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE as Record<string, unknown>;
    let dispatcher: unknown = internals.A;
    const stranger = { tag: 0, key: null, type: () => null, memoizedProps: {}, return: null };
    Object.defineProperty(internals, "A", {
      configurable: true,
      get: () => (dispatcher ? { ...(dispatcher as object), getOwner: () => stranger } : dispatcher),
      set: (value) => {
        dispatcher = value;
      },
    });
    try {
      render(h(Button, { [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps));
      await act(async () => {});
      expect(loupe.status).toEqual({
        overrides: false,
        reason: "React reported a different fiber than the Adapter rendering.",
      });
    } finally {
      Object.defineProperty(internals, "A", { configurable: true, writable: true, value: dispatcher });
    }
  });

  it("goes inspect-only when React's internals don't identify the rendering Adapter", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // React installs its dispatcher only for the length of a render: break
    // getOwner() on whatever dispatcher it installs.
    const internals = (React as unknown as Record<string, Record<string, unknown>>)
      .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE as Record<string, unknown>;
    let dispatcher: unknown = internals.A;
    Object.defineProperty(internals, "A", {
      configurable: true,
      get: () => (dispatcher ? { ...(dispatcher as object), getOwner: () => null } : dispatcher),
      set: (value) => {
        dispatcher = value;
      },
    });

    render(h(Button, { variant: "ghost", [ANCHOR_ATTRIBUTE]: anchor(1) } as ButtonProps));
    await act(async () => {});
    expect(loupe.status.overrides).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("This React build isn't supported"));
    expect(loupe.list()[0]).toMatchObject({ editable: false });
    expect(() => loupe.set(anchor(1), "variant", "destructive")).toThrow(/inspect-only/);
    expect(buttons()[0]?.dataset.variant).toBe("ghost");
    Object.defineProperty(internals, "A", { configurable: true, writable: true, value: dispatcher });
  });
});
