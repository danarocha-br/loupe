// The patterns' view contract (ADR 0012): everything a pattern can be given to draw, as
// types, in one place. `panelView()` is the adapter: it reads Loupe's runtime and returns
// these, so a runtime type that stops fitting fails to compile there, never here. This
// module imports nothing: the few runtime words a pattern draws are declared below as
// plain unions and shapes.

/** Which Instances an Override reaches: one Instance, its call site's group, or every one on the page. */
export type Scope = "instance" | "group" | "page";

/** What one Override record applies to. */
export type ScopeTarget =
  | { scope: "instance"; id: string }
  /** The call-site id (`data-ds-anchor`). */
  | { scope: "group"; anchor: string }
  /** `route` is the page's pathname. */
  | { scope: "page"; route: string; component: string };

/** A select tool's mode: pick one Instance, or select multiple. */
export type SelectMode = "one" | "many";

/** A feature flag's value, as the app declares it. */
export type FlagValue = string | number | boolean | null | FlagValue[] | { [key: string]: FlagValue };

/** One of a prop's options, as the metadata reads it. */
export type OptionValue = string | number | boolean;

/** What a write needs: `__loupe.set(id, prop, value, scope)` or `__loupe.reset(id, prop, scope)`. */
export type Write = { id: string; prop: string; scope: Scope };

/** Why an Instance or a component is inspect only, closest to Supported last. */
export type InspectOnlyReason = "not-mounted" | "not-generated" | "server" | "overrides-off" | "no-adapter" | "no-editable";

export type StatusTag = { kind: "supported" | "inspect-only" | "not-generated"; text: string };

/** A status in words: a verdict, or a plain one ("Not on the page now") when it has no kind. */
export type StatusText = { kind?: StatusTag["kind"]; text: string };

/** Supported, or Inspect only with one reason, for an Instance or a component. */
export type Verdict =
  | { supported: true; status: StatusTag }
  /** `status` is null for a component with no Instance mounted: the list shows it no tag. */
  | { supported: false; reason: InspectOnlyReason; reasonText: string; status: StatusTag | null };

/** A tag a view styles by kind and shows by its text. */
export type Tag = {
  kind: "server" | "suspended" | "not-mounted" | "stale" | "left-out" | "left-out-unmounted" | "not-visible";
  text: string;
};

/**
 * What the footer draws: its count, seen and heard as one string, what Reset all discards, the
 * Reset all confirm, and whether Copy Proposal has anything to copy.
 */
export type FooterView = {
  /**
   * The count in its two parts, each drawn as decided: the numbered changes ("2 changes", "No
   * changes"), then the State props held open ("1 held open"), or null while none is. The
   * held-open part follows `FooterWords.countSeparator`.
   */
  count: { changes: string; heldOpen: string | null };
  /** The count as one phrase, its parts and separator as drawn: "2 changes · 1 held open". Said once as it changes. */
  countText: string;
  /** Every record "Reset all" discards; empty while there is nothing to reset, and ↺ is hidden. */
  resetAll: ScopeTarget[];
  /** The Reset all confirm while it stands, and null while it doesn't. */
  confirm: ResetAllView | null;
  /** Copy Proposal is on while there is a record. */
  copyEnabled: boolean;
};

/**
 * The Reset all confirm (DESIGN.md "Reset all"): its question, what answering drops counted by
 * kind, and a row for each thing it drops, changes first, then the states held open, then the
 * records held for review.
 */
export type ResetAllView = {
  /** "Reset everything on /billing?", which names it; "Reset everything?" when anything it lists is on another route. */
  heading: string;
  /** "2 changes, 1 held-open state and 1 held for review go back to the app's values.", which describes it. */
  sentence: string;
  items: ResetItem[];
};

/**
 * One thing Reset all drops, led by its component's name as written in code: a change, with its
 * prop's glyph, or a scope that only leaves Instances out; a State prop held open, which the lock
 * marks; or a record held for review, which review's own ring marks. `elsewhere` names the route
 * a change or a record is on when that isn't this page's ("on /settings"); null on this page, or
 * where its route isn't known.
 */
export type ResetItem =
  /**
   * `text` is each prop from the app's value to the Override's: 'size "md" → "sm"'; or the scope
   * left out of: "Left out of All on page", which sets no prop, so its glyph is `other`.
   */
  | { kind: "change"; component: string; text: string; glyph: PropGlyph; elsewhere: string | null }
  /** `text` is the state held: "open held at true". Always on this page. */
  | { kind: "held-open"; component: string; text: string }
  /** `text` is why it is held. */
  | { kind: "review"; component: string; text: string; elsewhere: string | null };

/** What Reset all drops, by kind: what the confirm's sentence counts. */
export type ResetCount = { changes: number; heldOpen: number; review: number };

export type GroupItem = {
  component: string;
  /** "×4". */
  count: string;
  /** Its mounted Instances. */
  mountedCount: number;
  /** Its bar: its count over the most used component's, 0 to 1. */
  share: number;
  /**
   * No Override can reach it: `ListWords.onPage.inspectOnly`, which its row's name says in words, since the row draws it
   * as a grey name and the eye; its reason is in the row's tooltip. Null while an Override can reach it, or while nothing
   * is mounted.
   */
  inspectOnly: string | null;
  /** "3 call sites · pick one to inspect". */
  sitesText: string;
  /** Its mounted Instances by call site, each a card to pick one from. */
  sites: CallSiteItem[];
  verdict: Verdict;
  /** The row's tooltip: the command for "Not generated yet", and where to run it unless that is the repo root; the reason for "Inspect only". */
  statusTitle: string | null;
  /** Under its name, only what is exceptional: "Not generated yet", "1 Instance changed", "Source changed", "1 not mounted". */
  notes: { kind: "not-generated" | "overrides" | "stale" | "not-mounted"; text: string }[];
  /** The mounted Instances, outlined while the row is hovered. */
  outlineIds: string[];
  instances: InstanceItem[];
  /** Its hue, one of the map's, by its place in the list: the row's swatch, bar and dots, and its blocks on the map. */
  hue: number;
  /** Its blocks' tooltip on the page map: "Button ×7". */
  mapTitle: string;
};

/** A call site of a component on the page: where it is written, and what its Instances show. */
export type CallSiteItem = {
  anchor: string;
  /** Its file and line: "member-row-menu.tsx:37". */
  label: string;
  /** What its Instances show, the first two by name: "Ana Souza, Bruno Lima +2". */
  names: string;
  ids: string[];
  /** The card's name for a screen reader: "Inspect member-row-menu.tsx:37: Ana Souza, Bruno Lima +2". */
  inspect: string;
  /** Each Instance, a dot on the card: its tooltip, and its name for a screen reader ("Inspect Ana Souza"). */
  instances: { id: string; label: string; inspect: string }[];
  /** The Instance its card selects: the first. */
  select: string;
  /** False when no Override can reach its Instances: drawn with the inspect-only eye. */
  supported: boolean;
};

/** One numbered change: "1 · variant · Actions for Ana Souza". */
export type ChangeItem = {
  n: number;
  /** The props it changes: "variant, size". */
  props: string;
  /** Each prop from the app's value to the Override's: 'variant "ghost" → "outline"'. */
  detail: string;
  /** What it reaches: an Instance's name, or its scope's. */
  where: string;
  /** The mounted Instance its row selects: the Instance, or the first one its scope reaches. */
  select: string | null;
  /** Every mounted Instance it reaches, outlined on the page while its row is pointed at. */
  reached: string[];
};

export type InstanceItem = {
  id: string;
  /** "members.tsx:11#bia". */
  label: string;
  /** What it is called on screen; null when unmounted or it shows no name. */
  name: string | null;
  /** The numbered changes that reach it. */
  keys: number[];
  /** False for an Instance that holds an Override but isn't mounted: nothing to outline. */
  mounted: boolean;
  tags: Tag[];
  /** A held record's values, each beside its last-seen Current value. */
  values: string[];
  /**
   * Its block on the page map, named for a screen reader: Loupe's words ("Inspect Button 2 of 7, "),
   * then `who`, what it shows on screen (`own`: the app's words) or its call site. Null while it isn't mounted.
   */
  block: { lead: string; who: string; own: boolean } | null;
};

/**
 * The identity block at the top of the Inspector's card, and of "Not on the page now"
 * (DESIGN.md "Identity"): what is selected, where it is written, and only the exceptions.
 */
export type IdentityView = {
  /** Its verdict ("Supported"), or a plain status ("Not on the page now"). */
  status: StatusText | null;
  /** The numbered changes that reach it. */
  keys: number[];
  /** The headline: its visible name in full, else its component. */
  name: string;
  /** The headline's tooltip. */
  nameTitle: string;
  /** The headline is the app's own words, in whatever script it writes: the view gives it the app's language. */
  ownName: boolean;
  /** Where it is written: a file and its line, apart; or one line of words. */
  where: { file: string; line: string } | string | null;
  /** The full path and key, on hover. */
  whereTitle: string;
  /** Its id, on the where line, for the view's own queries; null once it is gone. */
  id: string | null;
  /** What it says once it is gone. */
  note: string | null;
  tags: Tag[];
  /** The scopes acting on it, and the ones it was left out of; none while the scope's own section names them. */
  chips: string[];
  /** What a gone Instance still holds. */
  held: string[] | null;
  /**
   * Its component isn't generated yet: the tag, the command that would read it, and the words after it, which say where
   * to run it: "from the repo root to read its props."
   */
  notGenerated: { tag: StatusTag; command: string; toReadProps: string } | null;
  /** The adapted Instances around it, nearest first. */
  crumbs: { id: string; label: string }[];
};

/**
 * Inspect only (DESIGN.md "Inspect only"): the props an Instance shows but can't change
 * here, folded to one row. One cause for them all is said once, under the row.
 */
export type InspectOnlyView = {
  /** "Inspect only · 6". */
  title: string;
  /** Its props by name, said after the title while it is folded, with no dot before it: "children, className". Null when it has none. */
  names: string | null;
  /** "Overrides off", at the row's right. */
  meta: string | null;
  /** Open as it first draws: nothing else on the Instance can change. */
  open: boolean;
  /** The one reason every prop shares, said once under the row with what it means; its rows then carry none. */
  shared: { reason: string; title: string | null } | null;
  rows: PropItem[];
  /** Said in place of the rows when it has none. */
  empty: string;
  /** The props the library sets, folded under the rest: "2 set by the library". */
  injected: { summary: string; rows: { name: string; value: string }[] } | null;
};

/**
 * A notice card (DESIGN.md "Notices and status"): something about the page or the panel
 * the reader should know before they change anything, and the command that fixes it.
 */
export type NoticeView = {
  /** Which notice; its look follows its `tone`. */
  kind: "overrides-off" | "missing" | "format" | "stale" | "not-generated";
  /** Red for what stops Loupe working, amber for what may be out of date. */
  tone: "alert" | "amber";
  /** Its kind's glyph, at the head's left: the Product layer's missing, a warning for what is wrong or may be out of date, or Overrides' off. */
  glyph: NoticeGlyph;
  title: string;
  /** What counts it at the head's right: "2 components", "Format 0 ≠ 1". */
  meta: string | null;
  body: string;
  /**
   * A line each: the components, and for a changed module its file at the right, its changed
   * files in the tooltip. `key` tells the lines apart: a changed module's full source path.
   */
  rows: { key: string; text: string; value: string | null; valueTitle: string | null }[];
  /** The command that would fix it: Loupe names it and never runs it. */
  command: string | null;
};

/** A notice's glyph, by its kind. */
export type NoticeGlyph = "layers-dashed" | "warning" | "circle-slash";

/** A command's Copy button and what it says (DESIGN.md "Notices and status"). */
export type CommandWords = {
  /** Before the command, for the eye only. */
  prompt: string;
  copy: string;
  copied: string;
  failed: string;
  /** What a screen reader hears once the copy lands: what went on the clipboard. */
  copiedText(command: string): string;
  /** Said under the command, and by the announcer, when the clipboard refuses it. */
  refused: string;
};

/**
 * The words the list's patterns draw whatever is on the page (DESIGN.md "Start", "On this
 * page"): decided by `panelView()`, so a pattern builds none.
 */
export type ListWords = {
  /** The start: the name of its two tiles' group. */
  start: { tools: string };
  /** Each select tool: its name, what it does in a few words, and its tooltip. */
  tools: Record<SelectMode, { label: string; hint: string; title: string }>;
  /**
   * "On this page": its title, the list's heading, which says the rows' order too ("On this page · most used first"); its
   * rows' list; the page map's toolbar; and what an inspect-only row's name says after the component's.
   */
  onPage: { title: string; rows: string; map: string; inspectOnly: string };
  /**
   * "Held for review": its title, and the buttons that answer a held record, Keep (it applies
   * again) and Discard (it is dropped), each with its name, what it acts on after its word.
   */
  held: { title: string; keep: string; keepName(label: string): string; discard: string; discardName(label: string): string };
  /** "Appears on interaction": its title, what it counts, and what each row says under its name. */
  interaction: { title: string; meta: string; seen: string };
  /** The change list: its title, and what it says of its numbers. */
  changes: { title: string; meta: string };
  /** A change's number: "Change 1", and its tooltip, as the Inspector says it. */
  change: InspectorWords["change"];
};

/**
 * What the header names at its left (DESIGN.md "Layout"): the page while nothing is selected, its name then its
 * route; or, after Back, the selected Instance's component in its hue, also once the Instance is gone. `title` is
 * the component's full name, for the capsule's tooltip; `hue` is its place among the map's hues, null when the
 * list never had it.
 */
export type HeaderView =
  | { kind: "page"; name: string; route: string }
  | { kind: "instance"; component: string; hue: number | null; title: string };

/** A piece of the status strip's aside: its words, or a key drawn in `kbd`. */
export type StripPart = string | { key: string };

/**
 * The status strip under the header, what the page is doing (DESIGN.md "Status strip"): decided by panel-view's
 * `stripView()` from the view's own state (picking, a dialog under the panel, the marks hidden), beside `panelView()`.
 * `kind` chooses its glyph, which is for the eye alone: `pick`, picking with a select tool; `covered`, a dialog of
 * the app's under the panel; `marks-hidden`, Hide marks pressed. `text` is its line, `aside` what sits at the line's
 * right, its keys drawn in `kbd` (empty for none), and `detail` an optional second line.
 */
export type StripView = {
  kind: "pick" | "covered" | "marks-hidden";
  text: string;
  aside: readonly StripPart[];
  detail: string | null;
};

/**
 * The words the header and its status strip draw (DESIGN.md "Select tools", "Hide marks"): decided by `panelView()`, so a
 * pattern builds none. The select tools' own words are the list's (`ListWords.tools`).
 */
export type HeaderWords = {
  /** Back to the list, while an Instance is selected: its name, and its tooltip, which names its key (Esc). */
  back: { label: string; title: string };
  /** Each select tool: its name, and its tooltip, as the list's start names them. */
  tools: ListWords["tools"];
  /** The select tools' radio group. */
  select: string;
  /** Hide marks: its name, and its tooltip while the marks show and while they are hidden. */
  marks: { label: string; hide: string; show: string };
  /**
   * Float panel: its name, the same pressed or not, and its tooltip, what a press does: while docked, float the panel
   * over the page; while floating, dock it beside the page.
   */
  dock: { label: string; float: string; dock: string };
  /** The button that hides the panel: its name and tooltip. */
  hide: { label: string; title: string };
  /**
   * The strip under the header (`StripView`'s words): picking with each tool and how to stop (`cancel`), an app's
   * dialog under the panel and how to see through the panel (`peek`), and the marks hidden and what stays (`stays`).
   */
  strip: {
    pick: Record<SelectMode, string>;
    cancel: readonly StripPart[];
    covered: string;
    peek: readonly StripPart[];
    marksHidden: string;
    stays: string;
  };
};

/** The words the footer draws around its count (DESIGN.md "Layout", "Undo"): decided by `panelView()`, so a pattern builds none. */
export type FooterWords = {
  /** ↺'s name, and its tooltip. */
  resetAll: string;
  resetAllTitle: string;
  /** The Reset all confirm's way out; its way on is `resetAll`. */
  cancel: string;
  /**
   * The Reset all confirm's question, naming the page by its route ("Reset everything on
   * /billing?") while everything it lists is on it, else none ("Reset everything?"); what
   * answering drops, counted by kind; and the route a row is on, when it isn't this page's
   * ("on /settings").
   */
  confirm: { heading(route: string | null): string; sentence(count: ResetCount): string; elsewhere(route: string): string };
  /** The count's changes with nothing changed: "No changes". */
  noChanges: string;
  /** Between the count's changes and what is held open: "·". */
  countSeparator: string;
  /** Copy Proposal's tooltip while there is nothing to copy. */
  nothingToCopy: string;
  /** The undo offer's button, after what the offer says was done. */
  undo: string;
  /**
   * What the undo offer says was done: "Reset 2 Overrides" (Reset all, a scope's or an Instance's
   * reset), "Discarded 1 held Override", "Kept 1 held Override".
   */
  offer: { reset(count: number): string; discard(count: number): string; keep(count: number): string };
  /** Light or dark: its name, and its tooltip in each theme. */
  theme: { label: string; toLight: string; toDark: string };
};

/**
 * Copy Proposal's words (DESIGN.md "Copy Proposal"): the split button's, the details' form,
 * a refused copy's, and the toast's, and what the announcer says of them.
 */
export type CopyWords = {
  /**
   * The copy button's main half in each state: its name, the same in both drawings, closed and
   * split. Split, `copied` and `failed` are its words too.
   */
  idle: string;
  copied: string;
  failed: string;
  /** The split's words while idle: the name, `idle`, starts with them, so a voice command that says them reaches it. */
  idleSeen: string;
  mainTitle: string;
  detailsTitle: string;
  /** The chevron's name, and the details popover's. */
  details: string;
  title: string;
  designer: string;
  optional: string;
  designerHint: string;
  copyWith: string;
  /** Under the title field when the details' copy is pressed with none. */
  titleMissing: string;
  /** A refused copy's card, at the top of the middle: its heading. */
  notCopied: string;
  /** The tag under the card's reason. The same words as `failed` today, which names the button: two places, kept apart. */
  notCopiedTag: string;
  /** Over the Proposal's text in it: what to do with it. */
  byHand: string;
  /** The card's ×: its name and tooltip. */
  closeCard: string;
  selectAll: string;
  retry: string;
  /** The Proposal's text in a refused copy, as its field is named. */
  proposal: string;
  /** Under the toast's title: what to do with the copy. */
  pasteIt: string;
  /** Around the copied title in the toast's title: `Copied “title”`. */
  quote: { open: string; close: string };
  /** What a screen reader hears once a copy lands: the toast's words. */
  copiedText(title: string): string;
  /** Why a copy was refused, as the card says it: with "Your Proposal is below." when it holds the text. */
  notCopiedText(reason: string, withText: boolean): string;
};

/** Select multiple on an Instance with no call site to group by: why, and the way to the page when that scope applies. */
export type NoGroupView = { text: string; widen: ScopeMove | null };

/** A button that moves the selection to another scope: what it says, and what it can't change, for its tooltip. */
export type ScopeMove = { scope: Scope; text: string; title: string };

/**
 * The words the Inspector's patterns draw whatever is on the page (DESIGN.md "Layers"):
 * decided by `panelView()`, so a pattern builds none.
 */
export type InspectorWords = {
  /** A change's number: "Change 1", and its tooltip. */
  change(n: number): { label: string; title: string };
  /** Label text left empty. */
  empty: string;
  /** The tag on a State prop's row. */
  state: string;
  /** Before the app's own value under an Override. */
  current: string;
  /** A value that is the component's default, for its tooltip. */
  defaultTitle: string;
  /** A chip's marks, said to a screen reader and in its tooltip: the app's value, the design system's default, and a value some Instances hold and others don't. */
  appValue: string;
  designDefault: string;
  onSome: string;
  /** On a changed row, before the value the prop had: `was "ghost"`. */
  was(value: string): string;
  /** Before the adapted Instances around it. */
  inside: string;
  /** Before the command of a component that isn't generated: "Run `loupe generate` from the repo root to read its props." */
  run: string;
  /** The scope's Instances, opened: their heading, the hint at their foot, and the word after the one in hand. */
  instances: string;
  untick: string;
  picked: string;
  resetScope: string;
  serverRendered: string;
  leftOutUnmounted: string;
  /** What a chip's marks mean, said once under the options: what shows is `shown` on one Instance, `shownAll` across several, where `some` marks a value only some hold. */
  legend: { shown: string; shownAll: string; some: string; app: string; default: string };
  /** At a wider scope, the toggle that holds a State prop: "Hold open", held or not (it is pressed while it holds). */
  hold(prop: string): string;
  /** Drops the selected Instance's own Overrides. */
  resetInstance: string;
};

export type MembersView = {
  scope: "group" | "page";
  /** The scope's name, "All in MemberRowMenu", and what it can't change, for its tooltip. */
  name: string;
  nameTitle: string | null;
  /** "4 Instances": the fold's trigger. */
  instancesText: string;
  /** Widen a call site to the page, or narrow the page back to it: "Widen to All on page · 7". */
  widen: ScopeMove | null;
  /** "3 of 4 previewed". */
  countText: string;
  /** "3 of 4 picked": beside the Instances' heading, opened. */
  pickedText: string;
  /** The component's hue (`GroupItem.hue`), for the meter's dots; null without one, and they draw in ink. */
  hue: number | null;
  /**
   * How far the scope reaches: "Reaches", its members in and in all, the component's on the page, and the rest said:
   * `moreText`, "3 more on this page", and `serverText`, "+1 on the server", the Instances no Override reaches (only the page scope has
   * any). Each is null when there is nothing to say.
   */
  reach: { lead: string; included: number; total: number; page: number; moreText: string | null; serverText: string | null; countText: string };
  /** The scope's record is Suspended: shown, never changed. */
  suspended: boolean;
  members: MemberItem[];
  /** At page scope, the members by call site, each with one box for the whole site. */
  sites: SiteItem[] | null;
  /** `label`: what it is called on screen, else its call site's file and line. */
  server: { id: string; label: string; tag: Tag }[];
  outUnmounted: { id: string; tag: Tag }[];
  /** Reset this scope, a row at the card's foot while the scope holds a record: what the record holds, "1 change · 3 Instances". */
  reset: { target: ScopeTarget; enabled: boolean; meta: string };
};

export type MemberItem = {
  id: string;
  label: string;
  /** What it is called on screen. */
  name: string | null;
  out: boolean;
  tag: Tag | null;
  toggle: "include" | "exclude";
};

export type SiteItem = {
  anchor: string;
  label: string;
  count: number;
  /** Every member in, none, or `"mixed"`: some left out, as a call site can be. */
  allIn: boolean | "mixed";
  members: MemberItem[];
  /** What the site's box does: all in, it leaves every member out; mixed or none in, it brings back the ones left out. */
  toggle: { action: "include" | "exclude"; ids: string[] };
};

/**
 * Which marks the card's chips draw, so the legend says those: `several` at a scope, where
 * what shows is on its Instances; `some`, a value only some of them hold; `app`, a ringed
 * app's value; `default`, the design system's dot.
 */
export type LegendMarks = { several: boolean; some: boolean; app: boolean; default: boolean };

/** The app's value as a row shows it: written, the metadata's default, or not set. */
export type ValueText = { kind: "set" | "default" | "unset"; text: string };

/**
 * A prop's glyph on its row, by what the prop does: its size, its variant, its colour, an off
 * state, focus, label text, a State prop, a true/false prop, its alignment, the side it opens
 * on, whether it draws over the page, a class name or a style, or anything else.
 */
export type PropGlyph = "size" | "variant" | "colour" | "off" | "focus" | "text" | "state" | "toggle" | "align" | "side" | "layer" | "code" | "other";

export type PropItem = {
  name: string;
  glyph: PropGlyph;
  /**
   * What the prop is called in words: `Text` for label text, otherwise its name. The row shows
   * `name`, as written in code; a text field is described by this.
   */
  label: string;
  /**
   * The row's tooltip, on its name: `label`, and what `reason` means where no line under the
   * row says it ("A function, such as an event handler: there is no value to try.").
   */
  title: string;
  overridden: boolean;
  state: boolean;
  /** Label text held at "". */
  empty: boolean;
  /** At This instance, the app's value on the row's line, unless an Override replaces it there. */
  value: ValueText | null;
  /**
   * At a group or page scope, how the members' values differ: "SAME ON ALL 4". Null on a row
   * of chips the scope changes: each chip counts, and `was …` takes the counts' place.
   */
  counts: string | null;
  /** Why it has no control, a word at the row's right: "FUNCTION", "set by the library". */
  reason: string | null;
  /** A line under the row that says what its reason means. */
  explanation: string | null;
  /** The number of the change whose value this row shows; null when the app's value shows. */
  key: number | null;
  /**
   * While an Override's value shows: the app's value and the Override's. A row whose control
   * shows the Override's says only what it was (`InspectorWords.was`); one without reads
   * both, as from → to.
   */
  change: { from: string; to: string } | null;
  /** "from All in Members". */
  source: string | null;
  /** The value comes from a wider scope than the one in view: the row names `source`, under its head. */
  wider: boolean;
  control: Control | null;
  /** "Current:" with the app's own value, under a row an Override holds. */
  current: ValueText | null;
  /** A State prop the app tried to change while an Override holds it: the notice's sentence around the two values. */
  /** `text`: the whole sentence, for the announcer; the rest draws it with its values in `code`. */
  held: { before: string; value: string; middle: string; tried: string; after: string; text: string } | null;
  /**
   * Reset: `label`, where it resets to, its tooltip on the row's line and its words in the
   * held notice (a switch row's is the glyph alone there too); its name, the prop it resets after that ("Reset variant"), so a row's Reset
   * tells apart from the next. `inNotice`: it sits in the held notice, not on the line.
   * `back`: the same Reset as one action under the name, where a control shows the new value,
   * saying what it goes back to: "Reset to false" (to the scope underneath, "Reset to group
   * value"), named after it by the prop, "Reset to false for focusableWhenDisabled".
   */
  reset: { label: string; name: string; back: { label: string; name: string }; write: Write; inNotice: boolean } | null;
  /** The members a narrower scope keeps at their own value; `select` is the one the note selects. */
  keeping: { text: string; ids: string[]; select: string } | null;
};

export type Control =
  /** `key` resets the control when it changes: another Instance, or another scope. */
  | {
      kind: "options";
      key: string;
      write: Write;
      /**
       * `isDefault`: the design system's default, which the metadata knows; shown with a dot.
       * `mixed`: at a scope, a value some of its Instances hold and others don't, other than
       * the one that shows now.
       */
      options: { value: OptionValue; label: string; pressed: boolean; count: number | null; mixed: boolean; isDefault: boolean }[];
    }
  | { kind: "text"; key: string; write: Write; value: string }
  /** A prop this scope can't change: `refusal` says which rule, `text` says it. */
  | { kind: "refused"; refusal: "state-only" | "per-call-site"; text: string };

/**
 * The Feature flags card (DESIGN.md "Notices and status"), from the flags store: the app's
 * flags, each one's options and whether it is previewed. The card writes nothing: its
 * callbacks ask the store, in the view.
 */
export type FlagsCardView = {
  title: string;
  /** "3 declared · 1 previewing", or "Unavailable". */
  meta: string | null;
  /** Reading the app's flags: what the card says meanwhile. Null once it has read them. */
  loading: string | null;
  /** Previews are off: one line until it is opened, then why, and the one fix made in a file. */
  off: { title: string; why: string; reason: string; fix: { text: string; copy: string } | null } | null;
  /** Ready: said when the app declares no flag. */
  empty: string | null;
  rows: FlagRowView[];
  /** The last write the dev server refused, said under the flags. */
  error: string | null;
  /** How long a preview lasts, and where it is kept. Null until the flags are read. */
  lasts: string | null;
  /** Clears every preview; off while nothing is previewed. Null until the flags are read. */
  clearAll: { label: string; enabled: boolean } | null;
};

/** One flag: its key, what it does, its options as one radio group, and what shows now. */
export type FlagRowView = {
  key: string;
  /** `toggle` for a flag that is on or off, `tag` for one with other options. */
  glyph: "toggle" | "tag";
  previewing: boolean;
  description: string | null;
  /** "No options declared: offered as on and off." */
  note: string | null;
  options: { label: string; value: FlagValue }[];
  /** The option previewed, by its place in `options`; null while the app decides. */
  checked: number | null;
  /** "Previewing Pro", "App decides". */
  state: string;
  /** "Clear", while it is previewed. */
  clear: string | null;
};

/** The collapsed pill's words (DESIGN.md "Collapsed"): its name, and its tooltip, which names the focus shortcut. */
/**
 * The collapsed pill's words: its name, its tooltip, what its arrow keys do (its
 * description, for a screen reader), and the side it docked on, said as a key docks it.
 */
export type LauncherWords = {
  label: string;
  title(shortcut: string): string;
  keys: string;
  docked: Record<"top" | "right" | "bottom" | "left", string>;
};

/** The sheet's name: the panel is a region of the page called this. While Alt is held, its hint names the key and what releasing it does. */
export type SheetWords = { label: string; peek: { key: string; text: string } };

/**
 * Where the sheet stands: docked beside the page, in a column the page makes room for, or
 * floating over the page, which keeps its whole width.
 */
export type SheetMode = "docked" | "floating";

/** The page's marks' words (DESIGN.md "On the page"): the selected Instance's size, after its name in the tag: "32 × 32". */
export type OutlineWords = { size(width: number, height: number): string };

/**
 * A record Suspended for review, as "Held for review" lists it: what it applies to, its name,
 * what it names in full (its file's path included, for its Keep's and Discard's names: two short
 * names can be the same), why it is held, what it holds, and whether it can be kept. Discard
 * answers every record; Keep only one held for changed code, since keeping one whose id names
 * more than one Instance would put it back on a guess.
 */
export type HeldItem = { target: ScopeTarget; label: string; full: string; why: string; values: string[]; keepable: boolean };

/**
 * Why nothing on an Instance can change here, said once: its glyph, by the reason (rendered on
 * the server, no Adapter, or another), its title and its body.
 */
export type InstanceNoteView = { glyph: InstanceNoteGlyph; title: string; body: string };

/** An Instance note's glyph, by its reason. */
export type InstanceNoteGlyph = "server" | "no-adapter" | "other";
