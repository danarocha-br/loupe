// What a page scope says of the Instances it can't reach: the ones rendered on the server. They are counted
// beside "Reaches 6 of 6", never inside it: no Override can change them.

import { describe, expect, it } from "vitest";
import type { InstanceRow } from "../../runtime/debug.js";
import { membersView, scopeView, type ScopeView } from "./scopes.js";
import { onTheServer } from "./words.js";

const ANCHOR = "app/billing/member-row-menu.tsx:37";

/** A page scope over `client` Instances and `server` more rendered on the server, nothing left out. */
function pageView(client: number, server: number): ScopeView {
  return {
    scope: "page",
    target: { scope: "page", route: "/org/acme/settings/billing", component: "Button" },
    label: "All on page",
    name: "All on page",
    members: Array.from({ length: client }, (_, index) => ({ id: `c${index}`, out: false })),
    server: Array.from({ length: server }, (_, index) => ({ id: `s${index}`, anchor: ANCHOR }) as InstanceRow),
    outUnmounted: [],
    record: null,
  };
}

describe("onTheServer", () => {
  it("counts the server-rendered Instances, and says nothing for none", () => {
    expect(onTheServer(0)).toBeNull();
    expect(onTheServer(1)).toBe("+1 on the server");
    expect(onTheServer(2)).toBe("+2 on the server");
  });
});

describe("membersView's reach", () => {
  it("adds the server-rendered Instances to the page's line, outside the count", () => {
    const { reach } = membersView(pageView(6, 1), "c0", []);
    expect(reach).toEqual({ lead: "Reaches", included: 6, total: 6, page: 7, moreText: null, serverText: "+1 on the server", countText: "6 of 6" });
    expect(membersView(pageView(5, 2), "c0", []).reach.serverText).toBe("+2 on the server");
  });

  it("says nothing of the server when the page has none", () => {
    expect(membersView(pageView(6, 0), "c0", []).reach.serverText).toBeNull();
  });

  it("says nothing at a call site, whose scope never counts the server", () => {
    const row = (id: string, rendered: InstanceRow["rendered"]) =>
      ({ id, component: "Button", anchor: ANCHOR, hint: null, rendered, adapted: rendered === "client" }) as InstanceRow;
    const rows = [row("c0", "client"), row("c1", "client"), row("s0", "server")];
    const [client] = rows;
    const group = scopeView(rows, [], client as InstanceRow, "group") as ScopeView;
    expect(group.server).toEqual([]);
    expect(membersView(group, "c0", rows).reach).toMatchObject({ total: 2, serverText: null });
    // The page, over the same Instances, counts the server one beside the two.
    const page = scopeView(rows, [], client as InstanceRow, "page") as ScopeView;
    expect(membersView(page, "c0", rows).reach).toMatchObject({ total: 2, serverText: "+1 on the server" });
  });
});
