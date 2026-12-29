// @vitest-environment jsdom
// Anchored client Instances with no Adapter: found by a
// fiber walk and listed inspect-only, once each, never twice for one call site.
import { act, createElement as h, memo, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANCHOR_ATTRIBUTE, callSiteHint, callSiteId, instanceId, SOURCE_ATTRIBUTE } from "../call-site.js";
import { REPO_ROOT } from "../command-line.js";
import type { LayerStatus } from "../layer-status.js";
import { type InspectorBody, type ListBody, panelView } from "../toolbar/panel-view/index.js";
import { createAdapter } from "./adapter.js";
import { debugOf, type LoupeDebug, UNADAPTED_REASON } from "./debug.js";
import { loadedMeta, metaRequestOf, rememberMeta } from "./instance-meta.js";
import { onRegistryChange } from "./registry.js";
import { resetLoupe } from "./slot.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = { title?: string; children?: ReactNode; [key: string]: unknown };

function DsButton(props: Props) {
  return h("button", props);
}
const Button = createAdapter("Button", DsButton);

/** A library part that forwards its props, as Radix's Slot does: never an Instance of its own. */
function Slot(props: Props) {
  return h("div", props);
}

/** A component `generate` has never seen: it forwards the loader's props to Slot. */
function NewCard(props: Props) {
  return h(Slot, props);
}
const MemoCard = memo(function MemoCardInner(props: Props) {
  return h("section", props);
});

const siteAt = (path: string, enclosing: string, component: string, ordinal = 1) => ({ path, enclosing, component, ordinal });
const pageSite = (component: string, n = 1) => siteAt("app/page.tsx", "Page", component, n);
const at = (component: string, n = 1) => callSiteId(pageSite(component, n));
const loader = (component: string, n = 1, line = 10) => ({
  [ANCHOR_ATTRIBUTE]: at(component, n),
  [SOURCE_ATTRIBUTE]: callSiteHint(pageSite(component, n), { line, column: 5, total: 1 }),
});

let container: HTMLDivElement;
let root: Root;
let loupe: LoupeDebug;
const doc = document as unknown as Record<string, unknown>;

beforeEach(() => {
  resetLoupe();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  // Next hydrates the document; `rootFibers` looks for a container there.
  const key = Object.keys(container).find((name) => name.startsWith("__reactContainer$")) as string;
  doc.__reactContainer$test = (container as unknown as Record<string, unknown>)[key];
  loupe = debugOf();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete doc.__reactContainer$test;
});

const NONE_SEEN = { route: "", components: new Set<string>() };

const render = (element: ReactNode) => act(() => root.render(h("main", null, element)));

describe("anchored client Instances without an Adapter", () => {
  it("are listed once each, inspect-only, beside adapted ones", () => {
    render([
      h(Button, { key: "b", ...loader("Button") }, "Save"),
      h(NewCard, { key: "c", title: "Hi", ...loader("NewCard", 1, 12) }, h("span", null, "Body")),
    ]);
    const rows = loupe.list();
    expect(rows.map((row) => [row.component, row.rendered, row.adapted])).toEqual([
      ["Button", "client", true],
      ["NewCard", "client", false],
    ]);
    expect(rows[1]).toMatchObject({
      id: at("NewCard"),
      anchor: at("NewCard"),
      hint: callSiteHint(pageSite("NewCard"), { line: 12, column: 5, total: 1 }),
      editable: false,
      reason: UNADAPTED_REASON,
      overrides: {},
      renders: 0,
      stateProps: [],
    });
    // The server scan stays server-only.
    expect(loupe.scan()).toEqual([]);
  });

  it("never lists an Instance an Adapter registered, also when an anchored wrapper sits between", () => {
    // Base UI's Tooltip.Trigger, as the design system's SidebarMenuButton uses it: the
    // call site's props (anchor included) go to the element handed in as `render`, and
    // the wrapper is itself a call site in the design system, so it carries its own anchor.
    function Trigger({ render }: { render: ReactNode; [key: string]: unknown }) {
      return render;
    }
    function Link(props: Props) {
      return h("a", props);
    }
    function MenuButton(props: Props) {
      return h(Trigger, { [ANCHOR_ATTRIBUTE]: callSiteId(siteAt("ui/sidebar.tsx", "SidebarMenuButton", "Trigger")), render: h(Link, props) });
    }
    const MenuAdapter = createAdapter("MenuButton", MenuButton);
    render(
      h(
        "ul",
        null,
        ["Agentes", "Conversas"].map((key) => h("li", { key }, h(MenuAdapter, loader("MenuButton"), key))),
      ),
    );
    // The wrapper is a call site of its own, so it is listed; the Instance the Adapter
    // registered is listed once, adapted, and not again as the Link carrying its anchor.
    const menuRows = loupe.list().filter((row) => row.anchor === at("MenuButton"));
    expect(menuRows.map((row) => [row.id, row.adapted])).toEqual([
      [instanceId(at("MenuButton"), "Agentes"), true],
      [instanceId(at("MenuButton"), "Conversas"), true],
    ]);
  });

  it("lists an unadapted Instance once when an anchored wrapper sits between its fibers", () => {
    function Trigger({ render }: { render: ReactNode; [key: string]: unknown }) {
      return render;
    }
    function Inner(props: Props) {
      return h("a", props);
    }
    function Outer(props: Props) {
      return h(Trigger, { [ANCHOR_ATTRIBUTE]: callSiteId(siteAt("ui/outer.tsx", "Outer", "Trigger")), render: h(Inner, props) });
    }
    render(h(Outer, loader("Outer")));
    expect(loupe.list().filter((row) => row.anchor === at("Outer")).map((row) => [row.id, row.adapted])).toEqual([
      [at("Outer"), false],
    ]);
  });

  it("names the component as the call site imports it, and keys repeated ones like Adapters", () => {
    render(
      h(
        "ul",
        null,
        ["m1", "m2"].map((key) => h("li", { key }, h(MemoCard, loader("Card")))),
      ),
    );
    expect(loupe.list().map((row) => [row.id, row.component])).toEqual([
      [instanceId(at("Card"), "m1"), "Card"],
      [instanceId(at("Card"), "m2"), "Card"],
    ]);
  });

  it("inspects one as client-rendered with no metadata, and says why there are no controls", () => {
    render(h(NewCard, { title: "Hi", ...loader("NewCard") }));
    const inspection = loupe.inspect(at("NewCard"));
    expect(inspection).toMatchObject({
      component: "NewCard",
      rendered: "client",
      callSite: { path: "app/page.tsx", line: 10, column: 5, ordinal: 1, total: 1 },
      note: "unadapted",
      coverage: { editable: 0, inspectOnly: 1 },
    });
    expect(inspection.rows).toMatchObject([{ name: "title", value: "Hi", editable: false }]);
  });

  it("shows the props meta/ declares once the Toolbar has loaded them, and stays inspect-only", () => {
    render(h(NewCard, { title: "Hi", ...loader("NewCard") }));
    expect(loupe.inspect(at("NewCard")).rows).toMatchObject([{ name: "title", reason: "UNVERIFIED" }]);
    const request = metaRequestOf(at("NewCard"));
    expect(request).toEqual({ path: "app/page.tsx", component: "NewCard" });
    const changed = vi.fn();
    const stop = onRegistryChange(changed);
    rememberMeta([request as NonNullable<typeof request>], [
      {
        title: { editable: false, from: "repo", reason: "OPEN TEXT" },
        tone: { editable: true, from: "repo", kind: "options", status: "verified", options: ["a", "b"], default: { source: "destructure", value: "a" } },
      },
    ]);
    // The same answer again redraws nothing.
    rememberMeta([request as NonNullable<typeof request>], [loadedMeta(at("NewCard"))]);
    stop();
    expect(changed).toHaveBeenCalledTimes(1);
    const inspection = loupe.inspect(at("NewCard"));
    expect(inspection.rows.map((row) => [row.name, row.editable, row.reason ?? null])).toEqual([
      ["title", false, "OPEN TEXT"],
      ["tone", false, "NO ADAPTER"],
    ]);
    expect(inspection.rows[1]?.default).toEqual({ source: "destructure", value: "a" });
    expect(inspection).toMatchObject({ note: "unadapted", coverage: { editable: 0, inspectOnly: 2 } });
    expect(loupe.list()).toMatchObject([{ component: "NewCard", adapted: false, editable: false, reason: UNADAPTED_REASON }]);
    expect(() => loupe.set(at("NewCard"), "tone", "b")).toThrow(/no Adapter/);
  });

  it("gives a server-rendered Instance the props meta/ declares too", () => {
    const anchor = at("Badge");
    const props = { variant: "muted", [ANCHOR_ATTRIBUTE]: anchor };
    const child = { tag: 5, key: null, type: "span", memoizedProps: {}, child: null, sibling: null, alternate: null, stateNode: null, _debugInfo: [{ name: "Badge", env: "Server", props }] };
    const host = { tag: 3, key: null, type: null, memoizedProps: {}, return: null, child, sibling: null, alternate: null, stateNode: null as unknown };
    host.stateNode = { current: host };
    (child as { return?: unknown }).return = host;
    doc.__reactContainer$test = host;
    rememberMeta([{ path: "app/page.tsx", component: "Badge" }], [
      { variant: { editable: true, from: "repo", kind: "options", status: "verified", options: ["default", "muted"] } },
    ]);
    const inspection = loupe.inspect(anchor);
    expect(inspection.rendered).toBe("server");
    expect(inspection.rows).toMatchObject([{ name: "variant", value: "muted", editable: false, reason: "ON THE SERVER" }]);
  });

  it("names no request for an id that isn't a call site", () => {
    expect(metaRequestOf("not an anchor")).toBeNull();
    expect(loadedMeta("not an anchor")).toBeNull();
  });

  it("can be picked and highlighted, and refuses Overrides with the reason", () => {
    render(h(NewCard, { title: "Hi", ...loader("NewCard") }, h("span", null, "Body")));
    const span = container.querySelector("span") as Element;
    expect(loupe.pick(span)).toBe(at("NewCard"));
    expect(loupe.nodes(at("NewCard"))).toEqual([container.querySelector("div")]);
    expect(() => loupe.props(at("NewCard"))).toThrow(/no Adapter/);
    expect(() => loupe.set(at("NewCard"), "title", "Bye")).toThrow(/no Adapter/);
  });

  it("picks an adapted Instance inside an unadapted one, nearest first", () => {
    render(h(NewCard, loader("NewCard"), h(Button, loader("Button"), "Save")));
    expect(loupe.pick(container.querySelector("button") as Element)).toBe(at("Button"));
    expect(loupe.pick(container.querySelector("div") as Element)).toBe(at("NewCard"));
  });

  it("leaves a Server Component's client child to the server scan, so it is listed once", () => {
    const anchor = at("Badge");
    const props = { variant: "muted", [ANCHOR_ATTRIBUTE]: anchor };
    // A client component a Server Component rendered with its props: React records the server one on it.
    const child = { tag: 0, key: null, type: () => null, memoizedProps: props, child: null, sibling: null, alternate: null, stateNode: null, _debugInfo: [{ name: "Badge", env: "Server", props }] };
    const host = { tag: 3, key: null, type: null, memoizedProps: {}, return: null, child, sibling: null, alternate: null, stateNode: null as unknown };
    host.stateNode = { current: host };
    (child as { return?: unknown }).return = host;
    doc.__reactContainer$test = host;
    expect(loupe.list().map((row) => [row.component, row.rendered])).toEqual([["Badge", "server"]]);
  });

  it("picks the nearest Instance, also a server-rendered one inside an unadapted client one", () => {
    const shell = at("Shell");
    const panel = callSiteId(siteAt("app/shell.tsx", "Shell", "Panel"));
    const fiber = (extra: object) => ({ tag: 5, key: null, type: "div", memoizedProps: {}, return: null, child: null, sibling: null, alternate: null, stateNode: null, ...extra }) as Record<string, unknown>;
    const span = document.createElement("span");
    const div = document.createElement("div");
    div.append(span);
    container.append(div);
    const spanFiber = fiber({ type: "span", stateNode: span });
    // React records a Server Component's output on the first fiber it produced.
    const panelFiber = fiber({ stateNode: div, child: spanFiber, _debugInfo: [{ name: "Panel", env: "Server", props: { [ANCHOR_ATTRIBUTE]: panel } }] });
    const shellFiber = fiber({ tag: 0, type: function Shell() {}, memoizedProps: { [ANCHOR_ATTRIBUTE]: shell }, child: panelFiber });
    const host = fiber({ tag: 3, child: shellFiber });
    host.stateNode = { current: host };
    spanFiber.return = panelFiber;
    panelFiber.return = shellFiber;
    shellFiber.return = host;
    (span as unknown as Record<string, unknown>).__reactFiber$test = spanFiber;
    (div as unknown as Record<string, unknown>).__reactFiber$test = panelFiber;
    doc.__reactContainer$test = host;
    expect(loupe.list().map((row) => [row.component, row.rendered])).toEqual([
      ["Shell", "client"],
      ["Panel", "server"],
    ]);
    expect(loupe.pick(span)).toBe(panel);
  });

  it("stays out of group and page scopes, which only Adapters can apply", () => {
    // A Button drawn inside the design system: anchored, never swapped for its Adapter.
    const inside = { [ANCHOR_ATTRIBUTE]: callSiteId(siteAt("ds/ui/sidebar.tsx", "SidebarTrigger", "Button")) };
    render([h(Button, { key: "b", ...loader("Button") }, "Save"), h(DsButton, { key: "d", ...inside }, "Menu")]);
    const rows = loupe.list();
    expect(rows.map((row) => [row.component, row.adapted])).toEqual([
      ["Button", true],
      ["Button", false],
    ]);
    const view = panelView({ debug: loupe, layer: null, selected: instanceId(at("Button"), "b"), scope: "page", seen: NONE_SEEN });
    expect(view.scope).toBe("page");
    expect(view.outline.members?.map((member) => member.id)).toEqual([instanceId(at("Button"), "b")]);
    expect((view.body as InspectorBody).editing?.scopes?.find((option) => option.scope === "page")?.label).toMatch(/· 1$/);
  });

  it("decides Coverage badges without inspecting Instances that have no Adapter", () => {
    render([h(Button, { key: "b", ...loader("Button") }, "Save"), h(NewCard, { key: "c", ...loader("NewCard") })]);
    const inspect = vi.spyOn(loupe, "inspect");
    const view = panelView({ debug: loupe, layer: null, selected: null, scope: "instance", seen: NONE_SEEN });
    const card = (view.body as ListBody).groups.find((group) => group.component === "NewCard");
    expect(card?.verdict).toEqual({
      supported: false,
      reason: "no-adapter",
      reasonText: "No Adapter",
      status: { kind: "inspect-only", text: "Inspect only" },
    });
    // The row's eye and its name say it, with the reason in its tooltip.
    expect(card?.inspectOnly).toBe("inspect only");
    expect(card?.statusTitle).toBe("No Adapter");
    expect(inspect.mock.calls.map(([id]) => id)).not.toContain(at("NewCard"));
  });

  it("says Not generated yet for a component generate hasn't read, in the list and on the Instance's badge", () => {
    render([h(Button, { key: "b", ...loader("Button") }, "Save"), h(NewCard, { key: "c", ...loader("NewCard") })]);
    const layer: LayerStatus = { command: { text: "pnpm exec loupe generate", from: REPO_ROOT }, missing: false, format: null, stale: [], notGenerated: ["NewCard"] };
    const list = panelView({ debug: loupe, layer, selected: null, scope: "instance", seen: NONE_SEEN }).body as ListBody;
    const card = list.groups.find((group) => group.component === "NewCard");
    expect(card?.verdict).toMatchObject({ supported: false, reason: "not-generated", status: { kind: "not-generated", text: "Not generated yet" } });
    // Its first note says it, as the row draws no status chip, with the command to run in its tooltip.
    expect(card?.inspectOnly).toBe("inspect only");
    expect(card?.notes).toEqual([{ kind: "not-generated", text: "Not generated yet" }]);
    expect(card?.statusTitle).toBe("pnpm exec loupe generate");
    // Generated once, then changed: both, the verdict's first.
    const stale = { ...layer, stale: [{ source: "new-card.tsx", components: ["NewCard"], changed: ["new-card.tsx"] }] };
    const changed = (panelView({ debug: loupe, layer: stale, selected: null, scope: "instance", seen: NONE_SEEN }).body as ListBody).groups.find(
      (group) => group.component === "NewCard",
    );
    expect(changed?.notes).toEqual([
      { kind: "not-generated", text: "Not generated yet" },
      { kind: "stale", text: "Source changed" },
    ]);
    expect(list.notGenerated).toMatchObject({ kind: "not-generated", rows: [{ text: "NewCard" }], command: "pnpm exec loupe generate" });

    const body = panelView({ debug: loupe, layer, selected: at("NewCard"), scope: "instance", seen: NONE_SEEN }).body as InspectorBody;
    expect(body.verdict).toMatchObject({ reason: "not-generated", status: { kind: "not-generated", text: "Not generated yet" } });
    expect(body.coverage.notGenerated).toEqual({ tag: { kind: "not-generated", text: "Not generated yet" }, command: "pnpm exec loupe generate", toReadProps: "from the repo root to read its props." });
    // Not "no prop can be Editable": generate hasn't judged its props yet.
    expect(body.note).toBeNull();

    // Once generate has read it, the missing Adapter is the reason, and the note explains it.
    const generated = { ...layer, notGenerated: [] };
    const read = panelView({ debug: loupe, layer: generated, selected: at("NewCard"), scope: "instance", seen: NONE_SEEN }).body as InspectorBody;
    expect(read.verdict).toMatchObject({ reason: "no-adapter", status: { text: "Inspect only" } });
    expect(read.coverage.notGenerated).toBeNull();
    expect(read.note).toMatchObject({ kind: "unadapted", title: "Inspect only · No Adapter" });
  });

  it("lists nothing for unanchored components or plain elements", () => {
    render([h(NewCard, { key: "c", title: "Hi" }), h("div", { key: "d", ...loader("Div") })]);
    expect(loupe.list()).toEqual([]);
  });
});
