// Sample data for the patterns, in their contract's types (`view.ts`): what `panelView()`
// would hand them for a MemberRowMenu Button on /billing, at This instance and at its call
// site, and for the list of /billing with nothing selected, and for the panel's chrome
// around them; and the words it decides, spelled out (`WORDS`). The patterns' tests draw
// it, and so do Loupe's tests (through `@loupe/patterns/testing`) and the package's workbench
// (`workbench/`). Data only: nothing that writes, and never shipped: `dist` leaves it out.

import type {
  CallSiteItem,
  ChangeItem,
  CommandWords,
  CopyWords,
  FlagsCardView,
  FooterView,
  FooterWords,
  GroupItem,
  HeaderView,
  HeaderWords,
  HeldItem,
  IdentityView,
  InspectorWords,
  InspectOnlyView,
  InstanceItem,
  InstanceNoteView,
  LauncherWords,
  ListWords,
  MembersView,
  NoGroupView,
  NoticeView,
  OutlineWords,
  PropItem,
  ResetAllView,
  SheetWords,
  StatusTag,
  StatusText,
  StripView,
  Tag,
  Write,
} from "./view.js";
import type { LauncherPillProps } from "./launcher/launcher.js";
import type { MapBox } from "./page-map/page-map.js";
import type { OutlineBox, PageOutlineProps } from "./page-marks/page-marks.js";

/** "Change 1" and its tooltip: the Inspector's and the list's. */
const change = (n: number) => ({ label: `Change ${n}`, title: `Change ${n} in the Proposal` });

/** The select tools, as the list's start and the header name them. */
const TOOLS: ListWords["tools"] = {
  one: {
    label: "Select one",
    hint: "Click one thing on the page",
    title: "Select one: click an Instance on the page to change it alone (Esc cancels)",
  },
  many: {
    label: "Select multiple",
    hint: "Every Instance from one call site",
    title: "Select multiple: click an Instance on the page to change every one from the same call site (Esc cancels)",
  },
};

/** The copy toast's line and the line under it, said once for both the toast and the announcer. */
const COPIED = "Copied";
const PASTE_IT = "Paste it into your coding agent";
const QUOTE = { open: " “", close: "”" };

/**
 * The words `panelView()` decides whatever is on the page, spelled out (ADR 0012): what a
 * view passes each pattern as `words`. A Loupe test (its `panel-view/samples.test.ts`) holds
 * each bundle equal to `panelView()`'s own, so no test or workbench draws stale copy.
 */
export const WORDS: {
  inspector: InspectorWords;
  list: ListWords;
  header: HeaderWords;
  footer: FooterWords;
  copy: CopyWords;
  command: CommandWords;
  launcher: LauncherWords;
  sheet: SheetWords;
  outline: OutlineWords;
} = {
  inspector: {
    change,
    empty: "empty",
    state: "State prop",
    current: "App value:",
    defaultTitle: "The component’s default: the call site doesn’t set it",
    appValue: "the app’s value",
    designDefault: "the design system’s default",
    onSome: "on some",
    was: (value) => `was ${value}`,
    inside: "Inside",
    run: "Run",
    instances: "Instances",
    untick: "Untick one to leave it out. It keeps its own value.",
    picked: "picked",
    resetScope: "Reset this scope",
    serverRendered: "Server-rendered",
    leftOutUnmounted: "Left out, not mounted",
    legend: { shown: "Shows now", shownAll: "Shows on all", some: "On some", app: "App’s value", default: "Default" },
    hold: (prop) => `Hold ${prop}`,
    resetInstance: "Reset this Instance",
  },
  list: {
    start: { tools: "Start selecting" },
    tools: TOOLS,
    onPage: { title: "On this page · most used first", rows: "Components on this page", map: "Page map", inspectOnly: "inspect only" },
    held: { title: "Held for review", keep: "Keep", keepName: (label) => `Keep ${label}`, discard: "Discard", discardName: (label) => `Discard ${label}` },
    interaction: {
      title: "Appears on interaction",
      meta: "Not on screen yet",
      seen: "Seen on this page, not mounted now. Select its menu or dialog and press Hold open to inspect it.",
    },
    changes: { title: "Changes", meta: "numbered as in the Proposal" },
    change,
  },
  header: {
    back: { label: "All components", title: "Back to every component on this page (Esc)" },
    tools: TOOLS,
    select: "Select",
    marks: {
      label: "Hide marks",
      hide: "Hide marks: take Loupe’s outlines off the page, to judge the change as it will ship. The selection stays.",
      show: "Show marks: outline the selection on the page again",
    },
    dock: { label: "Float panel", float: "Float the panel over the page", dock: "Dock the panel beside the page" },
    hide: { label: "Hide panel", title: "Hide the panel" },
    strip: {
      pick: { one: "Click an Instance on the page", many: "Click an Instance: every one from its call site is selected" },
      cancel: [{ key: "Esc" }, " cancels"],
      covered: "A dialog runs under the panel",
      peek: ["hold ", { key: "Alt" }],
      marksHidden: "Outlines are hidden on the page",
      stays: "The selection stays.",
    },
  },
  footer: {
    resetAll: "Reset all",
    resetAllTitle: "Reset all…",
    cancel: "Cancel",
    confirm: {
      heading: (route) => (route === null ? "Reset everything?" : `Reset everything on ${route}?`),
      sentence: ({ changes, heldOpen, review }) => {
        const parts = [
          changes > 0 ? `${changes} ${changes === 1 ? "change" : "changes"}` : null,
          heldOpen > 0 ? `${heldOpen} ${heldOpen === 1 ? "held-open state" : "held-open states"}` : null,
          review > 0 ? `${review} held for review` : null,
        ].filter((part) => part !== null);
        const listed = parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
        return `${listed} ${changes + heldOpen + review === 1 ? "goes" : "go"} back to the app’s values.`;
      },
      elsewhere: (route) => `on ${route}`,
    },
    noChanges: "No changes",
    countSeparator: "·",
    nothingToCopy: "Nothing to copy yet",
    undo: "Undo",
    offer: {
      reset: (count) => `Reset ${count} ${count === 1 ? "Override" : "Overrides"}`,
      discard: (count) => `Discarded ${count} ${count === 1 ? "held Override" : "held Overrides"}`,
      keep: (count) => `Kept ${count} ${count === 1 ? "held Override" : "held Overrides"}`,
    },
    theme: { label: "Dark theme", toLight: "Switch to light", toDark: "Switch to dark" },
  },
  copy: {
    idle: "Copy Proposal",
    copied: COPIED,
    failed: "Not copied",
    idleSeen: "Copy",
    mainTitle: "Copy the Proposal for your coding agent or an engineer",
    detailsTitle: "Copy with a title and a designer",
    details: "Copy with details",
    title: "Title",
    designer: "Designer",
    optional: "optional",
    designerHint: "Who is asking for this?",
    copyWith: "Copy with these details",
    titleMissing: "Give the Proposal a title: it heads the text your coding agent reads.",
    notCopied: "Couldn’t copy automatically",
    notCopiedTag: "Not copied",
    byHand: "Copy it by hand",
    closeCard: "Close",
    selectAll: "Select all",
    retry: "Try again",
    proposal: "The Proposal",
    pasteIt: PASTE_IT,
    quote: QUOTE,
    copiedText: (title) => `${COPIED}${QUOTE.open}${title}${QUOTE.close}. ${PASTE_IT}.`,
    notCopiedText: (reason, withText) => (withText ? `${reason} Your Proposal is below.` : reason),
  },
  command: {
    prompt: "$ ",
    copy: "Copy",
    copied: "Copied",
    failed: "Copy failed",
    copiedText: (command) => `Copied “${command}”`,
    refused: "Couldn’t reach the clipboard. Select the command and copy it.",
  },
  launcher: {
    label: "Show Loupe",
    title: (shortcut) => `Show Loupe (${shortcut} focuses it) · drag it anywhere, or to a side to keep it there`,
    keys: "The arrow keys move it to the side of the window they point at.",
    docked: { top: "Docked at the top", right: "Docked on the right", bottom: "Docked at the bottom", left: "Docked on the left" },
  },
  sheet: { label: "Loupe", peek: { key: "Alt", text: "Release to bring it back" } },
  outline: { size: (width, height) => `${width} × ${height}` },
};

const ID = "app/billing/member-row-menu.tsx › MemberRowMenu › Button[1]#caio";
const write = (prop: string, scope: Write["scope"] = "instance"): Write => ({ id: ID, prop, scope });

/** A row with nothing on it but its name: each sample says only what it is about. */
const base = (name: string, glyph: PropItem["glyph"]): PropItem => ({
  name,
  glyph,
  label: name,
  title: name,
  overridden: false,
  state: false,
  empty: false,
  value: null,
  counts: null,
  reason: null,
  explanation: null,
  key: null,
  change: null,
  source: null,
  wider: false,
  control: null,
  current: null,
  held: null,
  reset: null,
  keeping: null,
});

const options = (prop: string, values: string[], pressed: string, extra: { isDefault?: string; scope?: Write["scope"]; counts?: Record<string, number>; mixed?: string[] } = {}) => ({
  kind: "options" as const,
  key: extra.scope ?? "instance",
  write: write(prop, extra.scope),
  options: values.map((value) => ({
    value,
    label: `"${value}"`,
    pressed: value === pressed,
    count: extra.counts ? (extra.counts[value] ?? 0) : null,
    mixed: extra.mixed?.includes(value) ?? false,
    isDefault: value === extra.isDefault,
  })),
});

/** A changed row's way back under its name, as panel-view's `resetBack` says it to the app's value: "Reset to false", named by the prop after it. */
const back = (value: string, prop: string) => ({ label: `Reset to ${value}`, name: `Reset to ${value} for ${prop}` });

/** Overridden here: change 2, from "ghost" to "outline", with the app's value ringed and the default dotted. */
export const VARIANT: PropItem = {
  ...base("variant", "variant"),
  label: "variant",
  overridden: true,
  key: 2,
  change: { from: '"ghost"', to: '"outline"' },
  source: "from This instance",
  control: options("variant", ["solid", "ghost", "outline", "link"], "outline", { isDefault: "solid" }),
  current: null,
  reset: { label: "Reset", name: "Reset variant", back: back('"ghost"', "variant"), write: write("variant"), inNotice: false },
};

/** The app's own value, from a group Override: the row names where it comes from. */
export const SIZE: PropItem = {
  ...base("size", "size"),
  key: 1,
  change: { from: '"md"', to: '"sm"' },
  source: "from All in MemberRowMenu",
  wider: true,
  control: options("size", ["sm", "md", "lg"], "sm"),
};

/** A true/false prop: a switch at the line's end. */
export const DISABLED: PropItem = {
  ...base("disabled", "off"),
  control: {
    kind: "options",
    key: "instance",
    write: write("disabled"),
    options: [
      { value: true, label: "true", pressed: false, count: null, mixed: false, isDefault: false },
      { value: false, label: "false", pressed: true, count: null, mixed: false, isDefault: true },
    ],
  },
};

/** Label text, left empty under an Override. */
export const CHILDREN: PropItem = {
  ...base("children", "text"),
  label: "Text",
  title: "Text",
  overridden: true,
  empty: true,
  key: 3,
  change: { from: '"Remove"', to: '""' },
  source: "from This instance",
  control: { kind: "text", key: "instance", write: write("children"), value: "" },
  reset: { label: "Reset", name: "Reset children", back: back('"Remove"', "children"), write: write("children"), inNotice: false },
};

/** A State prop the app tried to close while an Override holds it open: the notice carries Reset. */
export const OPEN: PropItem = {
  ...base("open", "state"),
  overridden: true,
  state: true,
  control: { kind: "refused", refusal: "state-only", text: "A State prop changes per Instance." },
  current: { kind: "set", text: "false" },
  held: {
    before: "Your Override holds this at",
    value: "true",
    middle: "; the app tried to set",
    tried: "false",
    after: ".",
    text: "Your Override holds this at true; the app tried to set false.",
  },
  reset: { label: "Reset", name: "Reset open", back: back("false", "open"), write: write("open"), inNotice: true },
};

/** At a scope: the members differ, and one keeps its own value. Its chips count all four, so no counts line. */
export const TONE_AT_SCOPE: PropItem = {
  ...base("tone", "colour"),
  source: "from the app",
  control: options("tone", ["neutral", "danger"], "", { scope: "group", counts: { neutral: 2, danger: 2 }, mixed: ["neutral", "danger"] }),
  keeping: { text: "1 of 4 keeps its own value", ids: ["dani"], select: "dani" },
};

/** Changed at a scope: three show the new value, and one keeps its own. */
export const SIZE_AT_SCOPE: PropItem = {
  ...base("size", "size"),
  overridden: true,
  key: 1,
  change: { from: '"md"', to: '"sm"' },
  source: "from All in MemberRowMenu",
  control: options("size", ["sm", "md", "lg"], "sm", { scope: "group", counts: { sm: 3, lg: 1 }, mixed: ["lg"] }),
  reset: { label: "Reset", name: "Reset size", back: back('"md"', "size"), write: write("size", "group"), inNotice: false },
  keeping: { text: "1 of 4 keeps its own value", ids: ["dani"], select: "dani" },
};

/** At a scope whose members differ over many values, most of them no chip offers: the counts line says them all, under the line, wrapping from the name's edge. */
export const ICON_AT_SCOPE: PropItem = {
  ...base("icon", "other"),
  counts: ['"bot"', '"messages"', '"bookOpen"', '"lifeBuoy"', '"send"'].map((value) => `${value}\u00a01`).join("\u00a0· "),
  source: "from the app",
  control: options("icon", ["bookOpen", "bot", "check"], "", { scope: "page", counts: { bookOpen: 1, bot: 1 }, mixed: ["bookOpen", "bot"] }),
};

/** A true/false prop changed here, under a long name: what it was and Reset beside the switch. */
export const SWITCH_CHANGED: PropItem = {
  ...base("focusableWhenDisabled", "focus"),
  overridden: true,
  key: 4,
  change: { from: "false", to: "true" },
  source: "from This instance",
  control: {
    kind: "options",
    key: "instance",
    write: write("focusableWhenDisabled"),
    options: [
      { value: true, label: "true", pressed: true, count: null, mixed: false, isDefault: false },
      { value: false, label: "false", pressed: false, count: null, mixed: false, isDefault: true },
    ],
  },
  reset: { label: "Reset", name: "Reset focusableWhenDisabled", back: back("false", "focusableWhenDisabled"), write: write("focusableWhenDisabled"), inNotice: false },
};

/** A true/false prop changed at group scope, one of four keeping its own value: its counts stay, as a switch counts nothing itself. */
export const SWITCH_AT_SCOPE: PropItem = {
  ...SWITCH_CHANGED,
  counts: "true\u00a03\u00a0· false\u00a01",
  source: "from All in MemberRowMenu",
  control: {
    kind: "options",
    key: "group",
    write: write("focusableWhenDisabled", "group"),
    options: [
      { value: true, label: "true", pressed: true, count: 3, mixed: false, isDefault: false },
      { value: false, label: "false", pressed: false, count: 1, mixed: true, isDefault: true },
    ],
  },
  reset: { label: "Reset", name: "Reset focusableWhenDisabled", back: back("false", "focusableWhenDisabled"), write: write("focusableWhenDisabled", "group"), inNotice: false },
  keeping: { text: "1 of 4 keeps its own value", ids: ["4"], select: "4" },
};

/** Inspect only, in a pair: the value, and why it can't change here. */
export const TYPE_INSPECT_ONLY: PropItem = {
  ...base("type", "other"),
  value: { kind: "default", text: '"button"' },
  title: "The library sets it on every Button.",
  reason: "set by the library",
};

export const PROP_ITEMS: readonly PropItem[] = [VARIANT, SIZE, CHILDREN, DISABLED, OPEN];

/** A row that shows only its value: one for each glyph `PROP_ITEMS` doesn't draw. */
const shown = (name: string, glyph: PropItem["glyph"], text: string): PropItem => ({ ...base(name, glyph), value: { kind: "set", text } });

/** Every other glyph, a row each: colour, focus, a true/false prop, alignment, side, layer, code and anything else. */
export const GLYPH_ITEMS: readonly PropItem[] = [
  shown("tone", "colour", '"danger"'),
  shown("autoFocus", "focus", "false"),
  shown("loop", "toggle", "true"),
  shown("align", "align", '"start"'),
  shown("side", "side", '"bottom"'),
  shown("modal", "layer", "true"),
  shown("className", "code", '"w-full"'),
  shown("type", "other", '"button"'),
];

const SUPPORTED: StatusTag = { kind: "supported", text: "Supported" };
const NOT_VISIBLE: Tag = { kind: "not-visible", text: "Not visible now" };
const NOT_MOUNTED: Tag = { kind: "not-mounted", text: "No Instance mounted" };
const LEFT_OUT: Tag = { kind: "left-out", text: "Left out" };
const ON_THE_SERVER: Tag = { kind: "server", text: "On the server" };
const NOT_ON_THE_PAGE: StatusText = { text: "Not on the page now" };

/** The Inspector's identity for that Button: everything `panelView()` decides for the block. */
export const IDENTITY: IdentityView = {
  status: SUPPORTED,
  keys: [1, 2, 3],
  name: "Remove Caio from the workspace",
  nameTitle: "Remove Caio from the workspace",
  ownName: true,
  where: { file: "member-row-menu.tsx", line: ":37 · use 2 of 3" },
  whereTitle: `app/billing/member-row-menu.tsx:37\n${ID}`,
  id: ID,
  note: null,
  tags: [NOT_VISIBLE],
  chips: ["Also in All on page"],
  held: null,
  notGenerated: null,
  crumbs: [
    { id: "menu", label: "MemberRowMenu" },
    { id: "row", label: "MemberRow" },
    { id: "list", label: "MembersList" },
  ],
};

const LONG_ID = "app/billing/workspace-member-row-actions-menu.tsx › WorkspaceMemberRowActionsMenu › Button[1]#caio";

/** That Button inside long names, at a long call site, for a card too narrow for any of them. */
export const IDENTITY_LONG: IdentityView = {
  ...IDENTITY,
  whereTitle: `app/billing/workspace-member-row-actions-menu.tsx:137\n${LONG_ID}`,
  id: LONG_ID,
  name: "Remove Caio from the workspace and revoke the invitation",
  nameTitle: "Remove Caio from the workspace and revoke the invitation",
  keys: [1, 2, 3, 12],
  where: { file: "workspace-member-row-actions-menu.tsx", line: ":137 · use 2 of 3" },
  tags: [],
  chips: [],
  crumbs: [
    { id: "actions", label: "WorkspaceMemberRowActionsMenuWithInvitationControls" },
    { id: "row", label: "WorkspaceMembersSettingsTableRow" },
    { id: "list", label: "MembersList" },
  ],
};

/** The same Button once it is gone: its call site, and what it still holds. The view adds Reset this Instance. */
export const GONE: IdentityView = {
  status: NOT_ON_THE_PAGE,
  keys: [],
  name: "Button",
  nameTitle: ID,
  ownName: false,
  where: "member-row-menu.tsx:37",
  whereTitle: ID,
  id: null,
  note: "It shows here again when it mounts. To keep a menu or dialog open, select it and press Hold open.",
  tags: [NOT_MOUNTED],
  chips: [],
  held: ['variant "outline"', 'children ""'],
  notGenerated: null,
  crumbs: [],
};

/** The same Button, never generated: the warning says what to run. */
export const NOT_GENERATED: StatusTag = { kind: "not-generated", text: "Not generated yet" };

/** A component Loupe draws but can't change. */
const INSPECT_ONLY_STATUS: StatusTag = { kind: "inspect-only", text: "Inspect only" };

/** Every status chip's variant: Supported (drawn with its tick), Inspect only, Not generated yet, and a plain status. */
export const STATUSES: readonly StatusText[] = [SUPPORTED, INSPECT_ONLY_STATUS, NOT_GENERATED, NOT_ON_THE_PAGE];

/** One tag of each kind `panelView()` writes, in its words. */
export const TAGS: readonly Tag[] = [
  ON_THE_SERVER,
  { kind: "suspended", text: "Held for review" },
  NOT_MOUNTED,
  { kind: "stale", text: "Source changed" },
  LEFT_OUT,
  { kind: "left-out-unmounted", text: "Left out · not mounted" },
  NOT_VISIBLE,
];

const member = (id: string, name: string, out = false): MembersView["members"][number] => ({
  id,
  label: id,
  name,
  out,
  tag: out ? LEFT_OUT : null,
  toggle: out ? "include" : "exclude",
});

/** Its call site's scope: four Instances, one left out, and the page has three more. */
export const MEMBERS: MembersView = {
  scope: "group",
  name: "All in MemberRowMenu",
  nameTitle: null,
  instancesText: "4 Instances",
  widen: { scope: "page", text: "Widen to All on page · 7", title: "All on page · 7" },
  countText: "3 of 4 previewed",
  pickedText: "3 of 4 picked",
  hue: 0,
  reach: { lead: "Reaches", included: 3, total: 4, page: 7, moreText: "3 more on this page", serverText: null, countText: "3 of 4" },
  suspended: false,
  members: [member("ana", "Remove Ana"), member("bia", "Remove Bia"), member(ID, "Remove Caio"), member("dani", "Remove Dani", true)],
  sites: null,
  server: [],
  outUnmounted: [],
  reset: { target: { scope: "group", anchor: "app/billing/member-row-menu.tsx:37" }, enabled: true, meta: "1 change · 3 Instances" },
};

/** The page's scope: the page's seven Instances by call site, one server-rendered; MemberRowMenu's call site mixed, Dani left out. */
export const PAGE_MEMBERS: MembersView = {
  ...MEMBERS,
  scope: "page",
  name: "All on page",
  instancesText: "6 Instances",
  countText: "5 of 6 previewed",
  pickedText: "5 of 6 picked",
  widen: { scope: "group", text: "Narrow to All in MemberRowMenu · 4", title: "All in MemberRowMenu · 4" },
  reach: { lead: "Reaches", included: 5, total: 6, page: 7, moreText: null, serverText: "+1 on the server", countText: "5 of 6" },
  members: [...MEMBERS.members, member("eva", "Invite"), member("fia", "Cancel")],
  sites: [
    {
      anchor: "app/billing/member-row-menu.tsx:37",
      label: "member-row-menu.tsx:37",
      count: 4,
      allIn: "mixed",
      members: MEMBERS.members,
      toggle: { action: "include", ids: ["dani"] },
    },
    {
      anchor: "app/billing/invite-form.tsx:12",
      label: "invite-form.tsx:12",
      count: 2,
      allIn: true,
      members: [member("eva", "Invite"), member("fia", "Cancel")],
      toggle: { action: "exclude", ids: ["eva", "fia"] },
    },
  ],
  server: [{ id: "footer", label: "Footer Button", tag: ON_THE_SERVER }],
  // Dani left out at the page is the page scope's record, holding no change, so it can be reset.
  reset: { target: { scope: "page", route: "/billing", component: "Button" }, enabled: true, meta: "1 left out" },
};

/**
 * All on page for a component under a long name, at long call sites, its Instances long-named too: Narrow, the sites and
 * the chips wrap inside the card. Bia is left out, so it opens on its sites, and its counts are its own three's.
 */
export const PAGE_MEMBERS_LONG: MembersView = {
  ...PAGE_MEMBERS,
  instancesText: "3 Instances",
  countText: "2 of 3 previewed",
  pickedText: "2 of 3 picked",
  reach: { lead: "Reaches", included: 2, total: 3, page: 3, moreText: null, serverText: null, countText: "2 of 3" },
  widen: {
    scope: "group",
    text: "Narrow to All in WorkspaceMembersSettingsTableRow · WorkspaceMemberRowActionsMenu 1 of 5",
    title: "All in WorkspaceMembersSettingsTableRow · WorkspaceMemberRowActionsMenu 1 of 5",
  },
  members: [member("ana", "Remove Ana Souza from the workspace"), member("bia", "Remove Bia", true), member("eva", "Resend the invitation to eva@example.com")],
  sites: [
    {
      anchor: "app/settings/workspace/members/workspace-member-row-actions-menu.tsx:137",
      label: "workspace-member-row-actions-menu.tsx:137",
      count: 2,
      allIn: "mixed",
      members: [member("ana", "Remove Ana Souza from the workspace"), member("bia", "Remove Bia", true)],
      toggle: { action: "include", ids: ["bia"] },
    },
    {
      anchor: "app/settings/workspace/members/pending-invitations-table.tsx:58",
      label: "pending-invitations-table.tsx:58",
      count: 1,
      allIn: true,
      members: [member("eva", "Resend the invitation to eva@example.com")],
      toggle: { action: "exclude", ids: ["eva"] },
    },
  ],
  server: [],
  // Bia left out at the page is its record, holding no change, so it can be reset.
  reset: { target: { scope: "page", route: "/settings/workspace", component: "Button" }, enabled: true, meta: "1 left out" },
};

// ── The list ───────────────────────────────────────────────────────────────

/** A mounted Instance as the list holds it: its block on the map named "Inspect Button 2 of 3, Ana Souza". */
const mounted = (component: string, id: string, label: string, name: string | null, nth: number, of: number, keys: number[] = []): InstanceItem => ({
  id,
  label,
  name,
  keys,
  mounted: true,
  tags: [],
  values: [],
  block: { lead: `Inspect ${component} ${nth} of ${of}, `, who: name ?? label, own: name !== null },
});

const site = (anchor: string, label: string, instances: { id: string; label: string }[], supported = true): CallSiteItem => {
  const names = instances.length > 2 ? `${instances[0]?.label}, ${instances[1]?.label} +${instances.length - 2}` : instances.map((one) => one.label).join(", ");
  return {
    anchor,
    label,
    names,
    ids: instances.map((one) => one.id),
    inspect: `Inspect ${label}: ${names}`,
    instances: instances.map((one) => ({ ...one, inspect: `Inspect ${one.label}` })),
    select: instances[0]?.id ?? "",
    supported,
  };
};

const BUTTONS = [
  mounted("Button", "ana", "member-row-menu.tsx:37#ana", "Actions for Ana Souza", 1, 6, [1]),
  mounted("Button", "bia", "member-row-menu.tsx:37#bia", "Actions for Bia Costa", 2, 6),
  mounted("Button", "caio", "member-row-menu.tsx:37#caio", "Actions for Caio Prado", 3, 6),
  mounted("Button", "dani", "member-row-menu.tsx:37#dani", "Actions for Dani Reis", 4, 6),
  mounted("Button", "eva", "invite-form.tsx:12#eva", null, 5, 6),
  mounted("Button", "fia", "invite-form.tsx:12#fia", "Resend to fia@example.com", 6, 6),
];

/** An Instance as its call site's card names it: what it shows on screen, else its call site and key. */
const onScreen = (item: InstanceItem) => ({ id: item.id, label: item.name ?? item.label });

/** The most used component on /billing: six Buttons from two call sites, one of them changed. */
export const BUTTON_GROUP: GroupItem = {
  component: "Button",
  count: "×6",
  mountedCount: 6,
  share: 1,
  inspectOnly: null,
  sitesText: "2 call sites · pick one to inspect",
  sites: [
    site("app/billing/member-row-menu.tsx › MemberRowMenu › Button[1]", "member-row-menu.tsx:37", BUTTONS.slice(0, 4).map(onScreen)),
    site("app/billing/invite-form.tsx › InviteForm › Button[1]", "invite-form.tsx:12", BUTTONS.slice(4).map(onScreen)),
  ],
  verdict: { supported: true, status: SUPPORTED },
  statusTitle: null,
  notes: [{ kind: "overrides", text: "1 Instance changed" }],
  outlineIds: BUTTONS.map((one) => one.id),
  instances: BUTTONS,
  hue: 0,
  mapTitle: "Button ×6",
};

/** A menu's items, never generated: one is mounted, the other holds an Override and has gone. */
export const MENU_ITEM_GROUP: GroupItem = {
  component: "DropdownMenuItem",
  count: "×1",
  mountedCount: 1,
  share: 1 / 6,
  inspectOnly: WORDS.list.onPage.inspectOnly,
  sitesText: "1 call site · pick it to inspect",
  sites: [site("app/billing/member-row-menu.tsx › MemberRowMenu › DropdownMenuItem[1]", "member-row-menu.tsx:41", [{ id: "item-1", label: "Change role" }], false)],
  verdict: { supported: false, reason: "not-generated", reasonText: "Not generated yet", status: NOT_GENERATED },
  statusTitle: "npx loupe generate",
  notes: [
    { kind: "not-generated", text: NOT_GENERATED.text },
    { kind: "stale", text: "Source changed" },
    { kind: "not-mounted", text: "1 not mounted" },
  ],
  outlineIds: ["item-1"],
  instances: [
    mounted("DropdownMenuItem", "item-1", "member-row-menu.tsx:41#m1", "Change role", 1, 1),
    {
      id: "item-2",
      label: "member-row-menu.tsx:42#m1",
      name: null,
      keys: [2],
      mounted: false,
      tags: [NOT_MOUNTED],
      values: ['children "Remover" · Current "Remove" (last seen)'],
      block: null,
    },
  ],
  hue: 1,
  mapTitle: "DropdownMenuItem ×1",
};

/** A badge never generated whose source has changed since: its row says both, "Not generated yet · Source changed". */
export const NOT_GENERATED_GROUP: GroupItem = {
  component: "PlanBadge",
  count: "×2",
  mountedCount: 2,
  share: 2 / 6,
  inspectOnly: WORDS.list.onPage.inspectOnly,
  sitesText: "1 call site · pick it to inspect",
  sites: [
    site("app/billing/plan-card.tsx › PlanCard › PlanBadge[1]", "plan-card.tsx:8", [
      { id: "badge-1", label: "Pro" },
      { id: "badge-2", label: "Team" },
    ], false),
  ],
  verdict: { supported: false, reason: "not-generated", reasonText: "Not generated yet", status: NOT_GENERATED },
  statusTitle: "npx loupe generate",
  notes: [
    { kind: "not-generated", text: NOT_GENERATED.text },
    { kind: "stale", text: "Source changed" },
  ],
  outlineIds: ["badge-1", "badge-2"],
  instances: [mounted("PlanBadge", "badge-1", "plan-card.tsx:8#pro", "Pro", 1, 2), mounted("PlanBadge", "badge-2", "plan-card.tsx:8#team", "Team", 2, 2)],
  hue: 2,
  mapTitle: "PlanBadge ×2",
};

/** The card's count, its components alone: "2 components". */
export const LIST_SUMMARY = "2 components";

/** Every component on /billing, most used first. */
export const LIST_GROUPS: readonly GroupItem[] = [BUTTON_GROUP, MENU_ITEM_GROUP];

/** Where those Instances sit on the page, for the map: the menu's item over the second row. */
export const LIST_BOXES: ReadonlyMap<string, MapBox> = new Map([
  ["ana", { left: 680, top: 96, width: 32, height: 32 }],
  ["bia", { left: 680, top: 152, width: 32, height: 32 }],
  ["caio", { left: 680, top: 208, width: 32, height: 32 }],
  ["dani", { left: 680, top: 264, width: 32, height: 32 }],
  ["eva", { left: 680, top: 380, width: 32, height: 32 }],
  ["fia", { left: 560, top: 380, width: 110, height: 32 }],
  ["item-1", { left: 560, top: 132, width: 152, height: 30 }],
]);

/** The page map's own sample: two components, the reading order btn-1, btn-2, btn-3, card. */
export const MAP_GROUPS: readonly GroupItem[] = [
  {
    ...BUTTON_GROUP,
    count: "×3",
    mapTitle: "Button ×3",
    instances: [
      mounted("Button", "btn-1", "members.tsx:btn-1", "Ana Souza", 1, 3),
      mounted("Button", "btn-2", "members.tsx:btn-2", "Bruno Lima", 2, 3),
      mounted("Button", "btn-3", "members.tsx:btn-3", null, 3, 3),
    ],
  },
  { ...BUTTON_GROUP, component: "Card", count: "×1", mapTitle: "Card ×1", hue: 1, instances: [mounted("Card", "card-1", "members.tsx:card-1", "Team", 1, 1)] },
];

/** Where the map's sample sits: the largest first in the DOM puts the card first there. */
export const MAP_BOXES: ReadonlyMap<string, MapBox> = new Map([
  ["btn-1", { left: 0, top: 0, width: 40, height: 20 }],
  ["btn-2", { left: 60, top: 0, width: 40, height: 20 }],
  ["btn-3", { left: 0, top: 40, width: 100, height: 30 }],
  ["card-1", { left: 0, top: 90, width: 200, height: 100 }],
]);

/** The Instances of one component on the sample page, each with its box. */
const placed = (component: string, hue: number, boxes: [left: number, top: number, width: number, height: number][]) => ({
  group: {
    ...BUTTON_GROUP,
    component,
    hue,
    count: `×${boxes.length}`,
    mapTitle: `${component} ×${boxes.length}`,
    instances: boxes.map((_, at) => mounted(component, `${component}-${at + 1}`, `page.tsx:${component}-${at + 1}`, null, at + 1, boxes.length)),
  },
  boxes: boxes.map(([left, top, width, height], at): [string, MapBox] => [`${component}-${at + 1}`, { left, top, width, height }]),
});
const ROWS = [360, 420, 480, 540];
const PAGE = [
  placed("Button", 0, [[1020, 250, 140, 36], ...ROWS.map((top): [number, number, number, number] => [1120, top + 16, 28, 28])]),
  placed("Icon", 1, [...ROWS.map((top): [number, number, number, number] => [1126, top + 22, 16, 16]), ...[90, 130, 170].map((top): [number, number, number, number] => [20, top + 8, 16, 16])]),
  placed("Row", 2, ROWS.map((top) => [280, top, 880, 60])),
  placed("Avatar", 3, ROWS.map((top) => [296, top + 14, 32, 32])),
  placed("Badge", 4, ROWS.map((top) => [900, top + 18, 90, 24])),
  placed("NavItem", 5, [90, 130, 170].map((top) => [10, top, 220, 32])),
  placed("Header", 6, [[240, 0, 960, 180]]),
  placed("Shell", 0, [[0, 0, 1200, 900]]),
];

/** A page as an app draws one, 1200 × 900: a shell that holds it, a header, rows with their icons, badges and buttons. */
export const PAGE_GROUPS: readonly GroupItem[] = PAGE.map((one) => one.group);
export const PAGE_BOXES: ReadonlyMap<string, MapBox> = new Map(PAGE.flatMap((one) => one.boxes));

/** Records Suspended for review: a call site whose total changed, and an id that names two Instances. */
export const HELD: HeldItem[] = [
  {
    target: { scope: "group", anchor: "app/billing/invite-form.tsx › InviteForm › Button[1]" },
    label: "All from invite-form.tsx › InviteForm › Button[1]",
    full: "All from app/billing/invite-form.tsx › InviteForm › Button[1]",
    why: "Code changed here: this call site had 2 uses, now 3.",
    values: ['variant "outline"'],
    keepable: true,
  },
  {
    target: { scope: "instance", id: "app/billing/members.tsx › Members › Badge[1]#ana" },
    label: "members.tsx › Members › Badge[1]#ana",
    full: "app/billing/members.tsx › Members › Badge[1]#ana",
    why: "Matches more than one Instance (ana): discard it and set it again on the one you mean.",
    values: ['tone "danger" · Current "neutral" (last seen)', 'children "Owner" · Current "Admin" (last seen)'],
    keepable: false,
  },
];

/** "2 · apply to nothing". */
export const HELD_META = "2 · apply to nothing";

/** Components seen on /billing with nothing mounted now: a dialog's parts. */
export const INTERACTION: readonly string[] = ["AlertDialogAction", "AlertDialogCancel", "AlertDialogTitle"];

// ── Notices, the Inspector's leftovers, the change list and the flags (wave 3) ──

/** A command as `generate` names it: a quoted path with two spaces, which the line keeps as written. */
export const COMMAND = 'pnpm -C "apps/Web  App" exec loupe generate';

/** What follows the command of a component that isn't generated. */
export const TO_READ_PROPS = "from the repo root to read its props.";

/** A line that isn't a command: what to set, shown without a prompt, its Copy only the name. */
export const SECRET_LINE = { text: "FLAGS_SECRET=… in .env.local", copy: "FLAGS_SECRET=" } as const;

/** Two of the design system's sources changed since `generate` read them. */
export const STALE_NOTICE: NoticeView = {
  kind: "stale",
  tone: "amber",
  glyph: "warning",
  title: "Source changed",
  meta: "3 components",
  body: "3 components changed since the last generate. Their props here may be out of date. Run the command below from the repo root.",
  rows: [
    { key: "ds/components/ui/button.tsx", text: "Button, ButtonGroup", value: "ui/button.tsx", valueTitle: "ds/components/ui/button.tsx" },
    { key: "ds/components/ui/badge.tsx", text: "Badge", value: "ui/badge.tsx", valueTitle: "ds/components/ui/badge.tsx" },
  ],
  command: "pnpm -C apps/app exec loupe generate",
};

/** A component on the page `generate` has never read. */
export const NOT_GENERATED_NOTICE: NoticeView = {
  kind: "not-generated",
  tone: "amber",
  glyph: "warning",
  title: "Not generated yet",
  meta: "1 component",
  body: "1 component on this page is not generated yet, so it has no prop metadata and no Adapter. Run the command below from the repo root.",
  rows: [{ key: "not-generated", text: "MemberNote", value: null, valueTitle: null }],
  command: "pnpm -C apps/app exec loupe generate",
};

/** adapt-list.json went missing, as after a branch switch. */
export const MISSING_NOTICE: NoticeView = {
  kind: "missing",
  tone: "alert",
  glyph: "layers-dashed",
  title: "Product layer missing",
  meta: null,
  body: "adapt-list.json is gone, so files that reload lose their Adapters and their Instances drop out of this panel. A branch switch can remove it. Restore it with git, or write it again with the command below.",
  rows: [],
  command: "pnpm -C apps/app exec loupe generate --design-system <dir> --app <dir>",
};

/** The Product layer was generated by another Loupe: Paper draws no glyph for it, so the warning. */
export const FORMAT_NOTICE: NoticeView = {
  kind: "format",
  tone: "alert",
  glyph: "warning",
  title: "Generated by a newer Loupe",
  meta: "Format 2 ≠ 1",
  body: "The Product layer was generated by a newer Loupe (formatVersion 2, and this Loupe reads 1). Upgrade Loupe to the version that wrote it, or regenerate it with this one from the repo root:",
  rows: [],
  command: "pnpm -C apps/app exec loupe generate",
};

/** The React self-check failed: no row, no command. */
export const OVERRIDES_OFF_NOTICE: NoticeView = {
  kind: "overrides-off",
  tone: "alert",
  glyph: "circle-slash",
  title: "Overrides are off",
  meta: null,
  body: "Everything is inspect-only: this React build isn’t supported (React reported no fiber while an Adapter rendered.).",
  rows: [],
  command: null,
};

/** An Instance no Adapter renders: why nothing on it can change. */
export const NOTE: InstanceNoteView = {
  glyph: "no-adapter",
  title: "Inspect only · No Adapter",
  body: "No Adapter renders this Instance, so it is inspect-only: `loupe generate` writes Adapters only for components with a prop that can be Editable.",
};

/** Rendered by a Server Component: its props show, nothing changes them. */
export const NOTE_SERVER: InstanceNoteView = {
  glyph: "server",
  title: "On the server",
  body: "Rendered by a Server Component, so Loupe can show its props but can’t change them.",
};


/** The call site spreads props: a reason with no glyph of its own, so the warning, as for Overrides off, no prop metadata or no Editable prop. */
export const NOTE_SPREADS: InstanceNoteView = {
  glyph: "other",
  title: "Props spread here",
  body: "This call site spreads props, so library props can’t be separated from the app’s here.",
};

/** Every Instance note, one per glyph. */
export const NOTES: readonly InstanceNoteView[] = [NOTE_SERVER, NOTE, NOTE_SPREADS];

/** The Button's Inspect only, folded: its props named after the title, and the library's two. */
export const INSPECT_ONLY: InspectOnlyView = {
  title: "Inspect only · 2",
  names: "type, onClick",
  meta: null,
  open: false,
  shared: null,
  rows: [TYPE_INSPECT_ONLY, { ...TYPE_INSPECT_ONLY, name: "onClick", label: "onClick", title: "A function, such as an event handler: there is no value to try.", reason: "FUNCTION" }],
  empty: "None",
  injected: {
    summary: "2 set by the library",
    rows: [
      { name: "aria-expanded", value: "false" },
      { name: "data-slot", value: '"button"' },
    ],
  },
};

/** Nothing on it can change, every prop for one reason: open, the reason said once, Overrides off at the right. */
export const INSPECT_ONLY_SHARED: InspectOnlyView = {
  ...INSPECT_ONLY,
  meta: "Overrides off",
  open: true,
  shared: { reason: "OPEN TEXT", title: "Any text fits here, so there is no set of options to choose from." },
  rows: INSPECT_ONLY.rows.map((row) => ({ ...row, reason: null, title: row.label })),
  injected: null,
};

/** Select multiple on an Instance with no call site: alone, and the page one press away. */
export const NO_GROUP: NoGroupView = {
  text: "No call site was anchored here, so it has no group.",
  widen: { scope: "page", text: "Widen to All on page · 11", title: "All on page · 11" },
};

/** The page's numbered changes: an Instance's, a call site's, and one whose Instance isn't mounted. */
export const CHANGES: readonly ChangeItem[] = [
  { n: 1, props: "variant, size", detail: 'variant "ghost" → "outline", size "icon" → "sm"', where: "Actions for Ana Souza", select: "ana", reached: ["ana"] },
  { n: 2, props: "variant", detail: 'variant "ghost" → "secondary"', where: "⁨Actions for eva@example.com⁩ and 1 more", select: "eva", reached: ["eva", "fabio"] },
  { n: 3, props: "variant", detail: 'variant "default" → "destructive"', where: "Change role", select: null, reached: [] },
];

const FLAG_LASTS = "A preview lasts 8 hours, in a cookie every app on localhost shares. Clear it before switching projects.";

/** Three flags, one previewed, and a write the dev server refused. */
export const FLAGS: FlagsCardView = {
  title: "Feature flags",
  meta: "3 declared · 1 previewing",
  loading: null,
  off: null,
  empty: null,
  rows: [
    {
      key: "beta-banner",
      glyph: "toggle",
      previewing: false,
      description: null,
      note: "No options declared: offered as on and off.",
      options: [
        { label: "Off", value: false },
        { label: "On", value: true },
      ],
      checked: null,
      state: "App decides",
      clear: null,
    },
    {
      key: "plan-tier",
      glyph: "tag",
      previewing: true,
      description: "Which plan the workspace is on.",
      note: null,
      options: [
        { label: "Free", value: "free" },
        { label: "Pro", value: "pro" },
        { label: "Team", value: "team" },
      ],
      checked: 1,
      state: "Previewing Pro",
      clear: "Clear",
    },
  ],
  error: "Failed to fetch",
  lasts: FLAG_LASTS,
  clearAll: { label: "Clear flag previews", enabled: true },
};

/** One flag with more, and longer, options than fit beside what shows now: the state drops under them. */
export const FLAGS_CROWDED: FlagsCardView = {
  ...FLAGS,
  meta: "1 declared · 1 previewing",
  rows: [
    {
      key: "region",
      glyph: "tag",
      previewing: true,
      description: "Where the workspace's data lives.",
      note: null,
      options: [
        { label: "North America", value: "na" },
        { label: "Europe", value: "eu" },
        { label: "Asia Pacific", value: "apac" },
        { label: "Latin America", value: "latam" },
      ],
      checked: 2,
      state: "Previewing Asia Pacific",
      clear: "Clear",
    },
  ],
  error: null,
};

/** A toggle previewed and a tag not: each flag glyph the other way from `FLAGS`. */
export const FLAGS_GLYPHS: FlagsCardView = {
  ...FLAGS,
  meta: "2 declared · 1 previewing",
  rows: [
    {
      key: "beta-banner",
      glyph: "toggle",
      previewing: true,
      description: null,
      note: "No options declared: offered as on and off.",
      options: [
        { label: "Off", value: false },
        { label: "On", value: true },
      ],
      checked: 1,
      state: "Previewing On",
      clear: "Clear",
    },
    {
      key: "plan-tier",
      glyph: "tag",
      previewing: false,
      description: "Which plan the workspace is on.",
      note: null,
      options: [
        { label: "Free", value: "free" },
        { label: "Pro", value: "pro" },
        { label: "Team", value: "team" },
      ],
      checked: null,
      state: "App decides",
      clear: null,
    },
  ],
  error: null,
};

/** Previews off: FLAGS_SECRET isn't set, and the fix goes in .env.local. */
export const FLAGS_OFF: FlagsCardView = {
  title: "Feature flags",
  meta: "Unavailable",
  loading: null,
  off: {
    title: "Flag previews are off",
    why: " · why",
    reason: "FLAGS_SECRET isn't set on the dev server. The Flags SDK encrypts flag overrides with it, so previews need it.",
    fix: { text: "FLAGS_SECRET=… in .env.local", copy: "FLAGS_SECRET=" },
  },
  empty: null,
  rows: [],
  error: null,
  lasts: null,
  clearAll: null,
};

// ── The chrome: the header, the footer and Copy Proposal ─────────────────────

/** The header's page while nothing is selected: its name, and its route, which is its tooltip too. */
export const HEADER_PAGE: HeaderView = { kind: "page", name: "Billing", route: "/org/acme/settings/billing" };

/** A page whose name and route outrun the header at 288px: the route is cut short first, then the name. */
export const HEADER_PAGE_LONG: HeaderView = {
  kind: "page",
  name: "Notification preferences",
  route: "/org/acme-corporation/settings/notification-preferences",
};

/** The header while the Button is selected: its component, in its hue (the list's first). */
export const HEADER_INSTANCE: HeaderView = { kind: "instance", component: "Button", hue: 0, title: "Button" };

/** A component whose name outruns the header at 344px, cut short with its full name in the tooltip. */
export const HEADER_INSTANCE_LONG: HeaderView = {
  kind: "instance",
  component: "NotificationPreferencesChannelToggleGroup",
  hue: 4,
  title: "NotificationPreferencesChannelToggleGroup",
};

/** The strip while Select one is armed, as panel-view's `stripView()` builds it: the line, and Esc at its right. */
export const STRIP_PICK_ONE: StripView = { kind: "pick", text: WORDS.header.strip.pick.one, aside: WORDS.header.strip.cancel, detail: null };

/** The strip while Select multiple is armed: a longer line, which wraps beside its aside at 288px. */
export const STRIP_PICK_MANY: StripView = { kind: "pick", text: WORDS.header.strip.pick.many, aside: WORDS.header.strip.cancel, detail: null };

/** The strip while a dialog of the app's runs under the panel: hold Alt at its right. */
export const STRIP_COVERED: StripView = { kind: "covered", text: WORDS.header.strip.covered, aside: WORDS.header.strip.peek, detail: null };

/** The strip while Hide marks is pressed: no aside, and what stays on a second line. */
export const STRIP_MARKS_HIDDEN: StripView = { kind: "marks-hidden", text: WORDS.header.strip.marksHidden, aside: [], detail: WORDS.header.strip.stays };

/** The footer with two numbered changes and a State prop held open: Reset all reaches both records. */
export const FOOTER: FooterView = {
  count: { changes: "2 changes", heldOpen: "1 held open" },
  countText: "2 changes · 1 held open",
  resetAll: [
    { scope: "instance", id: ID },
    { scope: "group", anchor: "app/billing/member-row-menu.tsx › MemberRowMenu › Button[1]" },
  ],
  confirm: null,
  copyEnabled: true,
};

/** The footer with nothing changed: nothing to reset, nothing to copy. */
export const FOOTER_EMPTY: FooterView = {
  count: { changes: "No changes", heldOpen: null },
  countText: "No changes",
  resetAll: [],
  confirm: null,
  copyEnabled: false,
};

/** The Reset all confirm on /billing: two changes, a state held open and a record held for review. */
export const RESET_ALL_SHORT: ResetAllView = {
  heading: "Reset everything on /billing?",
  sentence: "2 changes, 1 held-open state and 1 held for review go back to the app’s values.",
  items: [
    { kind: "change", component: "Button", text: 'variant "ghost" → "outline", size "icon" → "sm"', glyph: "other", elsewhere: null },
    { kind: "change", component: "Badge", text: 'tone "neutral" → "success"', glyph: "colour", elsewhere: null },
    { kind: "held-open", component: "DropdownMenu", text: "open held at true" },
    { kind: "review", component: "Button", text: "Code changed here: this call site had 2 uses, now 3.", elsewhere: null },
  ],
};

/**
 * The Reset all confirm with more than its box holds: what it lists scrolls, and its answers stay
 * pinned. Some of it is on another route, which its rows name, so its question names none; and a
 * scope that only leaves an Instance out is a change too.
 */
export const RESET_ALL_LONG: ResetAllView = {
  heading: "Reset everything?",
  sentence: "10 changes, 2 held-open states and 2 held for review go back to the app’s values.",
  items: [
    { kind: "change", component: "Button", text: 'variant "ghost" → "outline"', glyph: "variant", elsewhere: null },
    { kind: "change", component: "Button", text: 'size "md" → "sm"', glyph: "size", elsewhere: null },
    { kind: "change", component: "Badge", text: 'tone "neutral" → "success"', glyph: "colour", elsewhere: null },
    { kind: "change", component: "Input", text: 'disabled false → true', glyph: "off", elsewhere: "on /settings" },
    { kind: "change", component: "Tooltip", text: 'side "top" → "bottom"', glyph: "side", elsewhere: null },
    { kind: "change", component: "Button", text: 'children "Invite" → "Invite member"', glyph: "text", elsewhere: null },
    { kind: "change", component: "Avatar", text: 'size "md" → "lg"', glyph: "size", elsewhere: "on /settings" },
    { kind: "change", component: "Select", text: 'align "start" → "end"', glyph: "align", elsewhere: null },
    { kind: "change", component: "NotificationPreferencesChannelToggleGroup", text: 'variant "outline" → "ghost"', glyph: "variant", elsewhere: "on /settings/notifications" },
    { kind: "change", component: "Badge", text: "Left out of All on page", glyph: "other", elsewhere: null },
    { kind: "held-open", component: "DropdownMenu", text: "open held at true" },
    { kind: "held-open", component: "Dialog", text: "open held at true" },
    { kind: "review", component: "Button", text: "Code changed here: this call site had 2 uses, now 3.", elsewhere: null },
    { kind: "review", component: "Badge", text: "Matches more than one Instance (ana): discard it and set it again on the one you mean.", elsewhere: "on /settings" },
  ],
};

/** What the footer's undo bar says after Reset all dropped three Overrides: "Reset 3 Overrides", in the offer's own words. */
export const UNDO_OFFER = WORDS.footer.offer.reset(3);

/** The title a copy went under, as the toast shows it. */
export const COPIED_TITLE = "Button variant in MemberRowMenu";

/** A copy the clipboard refused, and the Proposal's text it held for copying by hand. */
export const REFUSED = {
  reason: "Document is not focused.",
  text: "# Button variant in MemberRowMenu\n\nDesigner: Dana\n\n## Change 1\nButton variant \"ghost\" → \"outline\"",
} as const;

/** What the pill draws from, without its words: docked on the right of a 1280 × 860 window, low, parked (its sides' bodies 24px further out than its gaps). */
export const PILL_DOCKED = {
  edge: "right",
  dragging: false,
  settling: false,
  leaving: false,
  at: { x: 1230, y: 384 },
  gaps: { left: 1254, right: 30, top: 408, bottom: 468 },
} as const satisfies Omit<LauncherPillProps, "words">;

/** The pill held under the pointer in the middle of the same window: free, each side's body its real gap away. */
export const PILL_HELD = {
  edge: "free",
  dragging: true,
  settling: false,
  leaving: false,
  at: { x: 478, y: 384 },
  gaps: { left: 478, right: 758, top: 384, bottom: 444 },
} as const satisfies Omit<LauncherPillProps, "words">;

/**
 * The pill in a 320 × 88 stage (the workbench's): docked on the left and parked, its sides'
 * bodies 24px further out than its gaps, so the neck has let go; held 4px off the left side,
 * each body its real gap away, so the neck fills in; and free in the middle, parked.
 */
export const PILL_IN_STAGE = {
  docked: { edge: "left", dragging: false, settling: false, leaving: false, at: { x: 6, y: 28 }, gaps: { left: 30, right: 294, top: 52, bottom: 52 } },
  neck: { edge: "free", dragging: true, settling: false, leaving: false, at: { x: 4, y: 28 }, gaps: { left: 4, right: 272, top: 28, bottom: 28 } },
  free: { edge: "free", dragging: false, settling: false, leaving: false, at: { x: 138, y: 28 }, gaps: { left: 162, right: 162, top: 52, bottom: 52 } },
} as const satisfies Record<string, Omit<LauncherPillProps, "words">>;

/** What stands in the sheet is this wide: the sheet's 360px, less its 8px padding either side. */
export const SHEET_WIDTH = 344;

/** The sheet's own width, as the view sets it: what stands in it, plus its 8px padding either side. */
export const SHEET_OUTER_WIDTH = SHEET_WIDTH + 16;

/** An Instance's box on the page, stood off by 3px: a 32px menu button. */
const box = (top: number, left = 24, width = 38, height = 38): OutlineBox => ({ top, left, width, height });

/**
 * Select multiple on a MemberRowMenu Button at its call site: the one picked, solid with
 * corner marks and tagged; two more it reaches, dashed with corners; one left out, dotted.
 */
export const OUTLINES: readonly (PageOutlineProps & { key: string })[] = [
  { key: "caio", kind: "ring", box: box(40), quiet: false, tag: { name: "Button", size: "32 × 32", below: false, end: false } },
  { key: "ana", kind: "member", box: box(92), quiet: false, tag: null },
  { key: "bruno", kind: "member", box: box(144), quiet: false, tag: null },
  { key: "dora", kind: "out", box: box(196), quiet: false, tag: null },
];

/** A row of the panel pointed at, and picking: what a click would select. Both a thin line. */
export const HOVER_OUTLINE: PageOutlineProps = { kind: "hover", box: box(40, 24, 90, 38), quiet: false, tag: null };
export const PICK_OUTLINE: PageOutlineProps = { kind: "pick", box: box(40, 24, 90, 38), quiet: false, tag: null };

/** An Instance two changes reach, numbered as in the Proposal, and its box. */
export const CHANGE_OUTLINE = { keys: "1 2", box: box(40, 24, 64, 38) } as const;

/** The pick tag on the Instance under the pointer in Select multiple, and in Select one where no Override reaches. */
export const PICK_TAG = { id: ID, name: "Button", detail: "4 from this call site", place: { top: 14, left: 24 } } as const;
export const PICK_TAG_INSPECT_ONLY = { id: ID, name: "Badge", detail: "Inspect only", place: { top: 14, left: 24 } } as const;

/** The size of the Instance under the pointer, on its pill. */
export const PICK_SIZE = { size: "90 × 38", place: { top: 82, left: 40 } } as const;
