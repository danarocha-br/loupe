// The workbench shell (ADR 0011, 0012): the page every package's workbench is drawn in. A page
// for each primitive or pattern, read top to bottom as its docs (`page.tsx`): what it is for,
// a Playground, its examples, and its `.md`'s sections, every example on a stage drawn light and
// dark side by side inside the real shadow-root surface (`<Surface>`); a nav of the pages by
// group; and the reader's settings: the page's theme, light or dark, and whether a stage draws
// both themes or the page's alone.
//
// `@loupe/ui/workbench`, an entry for development alone: its target is outside `src`, so no
// build reads it and nothing ships it (`build.test.ts`), and Loupe never imports it. Each
// package passes its own pages and its own stylesheet: `@loupe/ui`'s workbench (`../main.tsx`)
// the system's with its frames' layout on top; `@loupe/patterns`' the Toolbar's stylesheet with
// its own. The page around the surfaces is plain HTML and `workbench.css`.

import { type ReactNode, StrictMode, useEffect, useId, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { registerFonts } from "../../src/surface/fonts/index.js";
import { Surface, type Theme } from "../../src/surface/index.js";
import { Switch } from "../../src/switch/switch.js";
import FRAMES_CSS from "./frames.css?inline";
import { SAVED_EVENT, type SavedUpdate, STYLESHEET_EVENT, type StylesheetUpdate } from "./hot.js";
import { PageThemeContext } from "./foundations/sheet.js";
import FOCUS_CSS from "./inspect/focus.css?inline";
import { INSPECT_SEGMENT, inspectHash } from "./inspect/focus.js";
import { noteStylesheet } from "./inspect/tweaks/held.js";
import { rebaseTweaks } from "./inspect/tweaks/rebase.js";
import KEYS_CSS from "./inspect/keys.css?inline";
import LABELS_CSS from "./inspect/labels.css?inline";
import PANEL_CSS from "./inspect/panel.css?inline";
import PICK_CSS from "./inspect/pick.css?inline";
import PROPS_CSS from "./inspect/props.css?inline";
import RADIUS_CSS from "./inspect/radius.css?inline";
import SPACING_CSS from "./inspect/spacing.css?inline";
import TOOLS_CSS from "./inspect/tools.css?inline";
import { type InspectSources, resolveSources } from "./inspect/sources.js";
import { liveSources, refresh, subscribe, tokenValues, useRevision } from "./inspect/store.js";
import TEXT_CSS from "./inspect/text.css?inline";
import TREE_CSS from "./inspect/tree.css?inline";
import TWEAK_CSS from "./inspect/tweak.css?inline";
import STATES_CSS from "./inspect/states/states.css?inline";
import type { Files } from "./inspect/copy/index.js";
import { type Family, FamilySwitch, type Related, RelatedLine } from "./family.js";
import { useMedia } from "./media.js";
import { Overview } from "./overview.js";
import { framesOf, type Inspecting, type Page, PageView, type StageThemes } from "./page.js";
import { sectionId } from "./sections.js";
import PAGE_CSS from "./workbench.css?inline";

export { Example, type ExampleProps, playground, propsLine, Variant, Variants, VariantsOf } from "./doc.js";
export { Frame, type FrameWidthValue, Glyph, States, useFrameTheme } from "./frame.js";
export { type Page, previewOf, previewsOf, type StageThemes } from "./page.js";
export { cardLine } from "./overview.js";
export type { Family, FamilyMember, Related, RelatedPage } from "./family.js";
/** The parts module, for a package's own test of its parts (the patterns'): what a board's component is made of. */
export { builtFromLine, type Kind, liveComponent, type Part, type PartsCuration, readParts, type Rendered } from "./inspect/parts.js";
/** The Props section's rows, for a package's own test of them on its components (the patterns'): each prop's value, its default and its options, from the package's props file. */
export { type PropRow, type PropRows, propRows } from "./inspect/prop-rows.js";
/** The trace, for a package's own test of it on its components (the patterns'): which tokens a part's values are drawn from. */
export { type Formula, formulaText, type Term, type Trace, type TracedValue, type TraceOptions, TRACED_PROPERTIES, tokensOf, trace } from "./inspect/trace.js";
/** The explain layer, for a package's own test of it: which rule wrote a part's literal values, and where. */
export { type CssSource, cssSources, type Explained, type ExplainOptions, explain, type Source as LiteralSource, type Unclear } from "./inspect/explain/index.js";
/** What a package gives the isolated view's Part panel to point into: its `.css`, its `tokens.ts`, its components' `.tsx` and its props file; and the view's reading of them. */
export { type InspectSources, resolveSources, type Sources } from "./inspect/sources.js";
export { UI_SOURCES } from "./inspect/ui-sources.js";

/** The copy engine, for Tweak mode's panel to come (T1) and a package's own test of it: a frame's tweak records as the text a reader copies out. */
export { type CopyContext, copyChanges, copyJSON, copyOne, type Files, headerLine, repoFiles, type TweakRecord } from "./inspect/copy/index.js";

/**
 * The frames' layout every workbench shares (`frames.css`): the stage, the card or bare
 * section, each state's frame, the variants, and the lines and lists the states draw in. A
 * package's stylesheet puts it in its top layer, before its own frame rules.
 */
export { FRAMES_CSS };

/** What a package gives the shell. */
export type WorkbenchOptions = {
  /** The package's name, the front page's heading and the page's title: `@loupe/ui`. */
  title: string;
  /** What the workbench draws, on its front page. */
  intro: string;
  /** What its pages are, the nav's name: `Primitives`. */
  nav: string;
  pages: readonly Page[];
  /** The stylesheet every surface adopts: the package's, with `FRAMES_CSS` and its own frames' layout in the top layer. */
  stylesheet: string;
  /** Where a page's folder is, before its id: `packages/ui/src/`. */
  folder: string;
  /** What this browser keeps the reader's settings under: `loupe-ui-workbench`. */
  storage: string;
  /** The width in px a frame takes unless it names its own: for the patterns, the sheet's inner width. Without it, a frame fills its column. */
  frameWidth?: number;
  /**
   * The files the isolated view's Part panel points into, as Vite's globs give them: the `.css` a
   * literal's rule is in, the `tokens.ts` a token is written in, the `.tsx` a part's component is.
   * Without them, the panel names its tokens and opens nothing. The primitives' are `UI_SOURCES`;
   * a workbench adds its own after them.
   */
  inspect?: readonly InspectSources[];
  /** The workbenches this one is one of, this one among them by its title: the switch between them first in the side, and the brand names the family. */
  family?: Family;
  /** Each page's pages in another workbench of the family, under its lead: a pattern's primitives, a primitive's patterns. */
  related?: Related;
};

/** The page around the frames, light or dark: the system's, or the reader's choice. The stages draw their own themes whatever it is. */
export type PageTheme = "system" | Theme;
/** Whether the system asks for a dark page: the page follows it until the reader picks a theme. */
const SYSTEM_DARK = "(prefers-color-scheme: dark)";
/** On `<html>` while the reader chooses the page's theme: `workbench.css` sets its `color-scheme` from it. */
export const PAGE_THEME_ATTRIBUTE = "data-wb-theme";

/** Puts the page's theme on `<html>`, or none for the system's. */
function usePageTheme(theme: PageTheme): void {
  useEffect(() => {
    const html = document.documentElement;
    if (theme === "system") html.removeAttribute(PAGE_THEME_ATTRIBUTE);
    else html.setAttribute(PAGE_THEME_ATTRIBUTE, theme);
    return () => html.removeAttribute(PAGE_THEME_ATTRIBUTE);
  }, [theme]);
}

/**
 * What the address names: a page by its folder and, after a slash, one of its sections
 * (`#button/variants`), and after another, `inspect` for that frame's isolated view
 * (`#button/variants/inspect`); or the front page.
 */
type Route = { page: string; section: string | undefined; inspect: boolean };

/**
 * In `history.state` on the step an Inspect button pushes, with this document's `LOADED`: closing
 * the view goes back off it. A reload keeps the step's state but not the document, so a view
 * reloaded, or reached by Forward after a reload, puts its frame's address in its place instead,
 * as a link's does: going back would leave the frame for whatever was before the step.
 */
const INSPECT_STATE = "wbInspect";
const LOADED = performance.timeOrigin;

function readRoute(): Route {
  // A fragment that isn't valid percent-encoding (`#%`) names no page: the front page shows.
  let hash: string;
  try {
    hash = decodeURIComponent(location.hash.slice(1));
  } catch {
    hash = "";
  }
  const [page = "", section, last] = hash.split("/");
  return { page: page || "all", section: section || undefined, inspect: Boolean(section) && last === INSPECT_SEGMENT };
}

/**
 * The route, and how the workbench changes it itself: `push` a step in the history, or
 * `replace` the one the reader is on. Neither fires `hashchange`, so the route follows them
 * here; Back and Forward, and a link, fire it.
 */
function useRoute(): [Route, (hash: string, how: "push" | "replace", state?: Record<string, unknown> | null) => void] {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const change = () => setRoute(readRoute());
    addEventListener("hashchange", change);
    addEventListener("popstate", change);
    return () => {
      removeEventListener("hashchange", change);
      removeEventListener("popstate", change);
    };
  }, []);
  const go = (hash: string, how: "push" | "replace", state: Record<string, unknown> | null = null) => {
    if (how === "push") history.pushState(state, "", hash);
    else history.replaceState(state, "", hash);
    setRoute(readRoute());
  };
  return [route, go];
}

/** A setting kept in this browser for the next visit: storage can throw (a private window), and the default stands then. */
function useKept<T extends string | number | boolean>(storage: string, key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const kept = localStorage.getItem(`${storage}:${key}`);
      return kept === null ? initial : (JSON.parse(kept) as T);
    } catch {
      return initial;
    }
  });
  const keep = (next: T) => {
    setValue(next);
    try {
      localStorage.setItem(`${storage}:${key}`, JSON.stringify(next));
    } catch {
      // Not kept: the setting holds for this visit.
    }
  };
  return [value, keep];
}

/** Where the side folds to its head: the nav and the page no longer fit side by side. `workbench.css` folds its layout at the same query, which a test holds equal. */
export const NARROW = "(max-width: 760px)";

/**
 * Loupe's lens, the brand mark, in the sidebar's tile: the bytes of `@loupe/patterns`' `LoupeLens`
 * (`src/lens/lens.tsx`), drawn here since `@loupe/ui` imports nothing of Loupe's. The patterns'
 * workbench test holds the two equal.
 */
export const WorkbenchLens = () => (
  <svg data-lens="" width="24" height="22" viewBox="0 0 24 22" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M3.394 9.46C3.528 9.46 3.638 9.571 3.642 9.708 3.769 14.441 7.498 18.171 12 18.171 16.5 18.171 20.23 14.441 20.356 9.708 20.359 9.571 20.468 9.46 20.605 9.46 20.605 9.46 23.1 9.46 23.1 9.46 23.235 9.46 23.346 9.571 23.343 9.708 23.215 16.03 18.222 21.183 12 21.183 5.776 21.183 0.783 16.03 0.655 9.708 0.653 9.571 0.762 9.46 0.897 9.46 0.897 9.46 3.394 9.46 3.394 9.46Z" />
    <path d="M9.34 9.46C9.476 9.46 9.584 9.571 9.598 9.706 9.715 11.036 10.777 12.007 11.982 12.007 13.187 12.007 14.251 11.036 14.368 9.706 14.38 9.571 14.489 9.46 14.625 9.46 14.625 9.46 17.12 9.46 17.12 9.46 17.256 9.46 17.366 9.57 17.36 9.706 17.235 12.622 14.918 15.019 11.982 15.019 9.046 15.019 6.73 12.622 6.606 9.706 6.6 9.57 6.71 9.46 6.845 9.46 6.845 9.46 9.34 9.46 9.34 9.46Z" />
    <path d="M12 0.817C16.574 0.817 20.226 4.594 20.351 9.212 20.356 9.348 20.246 9.46 20.109 9.46 20.109 9.46 17.614 9.46 17.614 9.46 17.479 9.46 17.37 9.348 17.364 9.212 17.24 6.178 14.846 3.829 12 3.829 9.152 3.829 6.758 6.178 6.634 9.212 6.628 9.348 6.518 9.46 6.383 9.46 6.383 9.46 3.887 9.46 3.887 9.46 3.753 9.46 3.642 9.348 3.646 9.212 3.773 4.594 7.424 0.817 12 0.817Z" />
  </svg>
);

/** A 16px line icon, in the text's colour: the controls' marks. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const THEMES: { value: Theme; label: string; icon: ReactNode }[] = [
  {
    value: "light",
    label: "Light",
    icon: (
      <Icon>
        <circle cx="8" cy="8" r="2.75" />
        <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.58 3.58l1.06 1.06M11.36 11.36l1.06 1.06M3.58 12.42l1.06-1.06M11.36 4.64l1.06-1.06" />
      </Icon>
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: (
      <Icon>
        <path d="M13.25 9.5A5.5 5.5 0 0 1 6.5 2.75a5.5 5.5 0 1 0 6.75 6.75Z" />
      </Icon>
    ),
  },
];

/** The page's theme as a pair of icon segments: radios, so arrows move between them, each named by its theme. */
function PageThemeChoice({ value, onChange }: { value: Theme; onChange(theme: Theme): void }) {
  return (
    <div className="wb-setting">
      <div className="wb-segments">
        {THEMES.map((theme) => (
          <label key={theme.value} title={theme.label}>
            <input type="radio" name="page-theme" aria-label={theme.label} checked={value === theme.value} onChange={() => onChange(theme.value)} />
            {theme.icon}
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * Whether the stage draws each state in both themes, light over dark, or in the page's alone:
 * the system's own `Switch`, so it draws in a surface of its own, under the package's
 * stylesheet and in the page's theme. Its row is a label, so a click on its name flips it too.
 */
function BothThemesSwitch({ on, onChange, stylesheet, theme }: { on: boolean; onChange(on: boolean): void; stylesheet: string; theme: Theme }) {
  return (
    <div className="wb-setting-surface">
      <Surface stylesheet={stylesheet} theme={theme}>
        <label className="wb-setting-row">
          <span>Both themes</span>
          <Switch checked={on} onCheckedChange={onChange} label="Both themes" />
        </label>
      </Surface>
    </div>
  );
}

/** A nav group: its heading, with how many pages it holds, and its pages' links in a list the heading's name names, hung on a rail. */
function NavGroup({ group, pages, current }: { group: string; pages: Page[]; current: Page | undefined }) {
  const id = useId();
  return (
    <div className="wb-nav-group">
      <p className="wb-nav-heading">
        <span id={id}>{group}</span>
        <span className="wb-nav-count" aria-hidden="true">
          {pages.length}
        </span>
      </p>
      <ul aria-labelledby={id}>
        {pages.map((page) => (
          <li key={page.id}>
            <a href={`#${page.id}`} aria-current={page === current ? "page" : undefined}>
              {page.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The pages by their nav group, in the order the list first names each group. */
function groupsOf(pages: readonly Page[]): [string, Page[]][] {
  const groups = new Map<string, Page[]>();
  for (const page of pages) groups.set(page.group, [...(groups.get(page.group) ?? []), page]);
  return [...groups];
}

/** The page: the nav and the reader's settings at the side, the page or the front page beside them. */
export function Workbench(options: WorkbenchOptions) {
  const { title, intro, nav, pages, storage, folder } = options;
  const [route, go] = useRoute();
  // The text size has no control: the visual check sets it in storage, for its 20px recordings.
  const [textSize] = useKept<number>(storage, "text-size", 16);
  const [both, setBoth] = useKept<boolean>(storage, "both-themes", true);
  const [chosen, setChosen] = useKept<PageTheme>(storage, "page-theme", "system");
  usePageTheme(chosen);
  const systemDark = useMedia(SYSTEM_DARK);
  const pageTheme: Theme = chosen === "system" ? (systemDark ? "dark" : "light") : chosen;
  const stage: StageThemes = both ? "both" : pageTheme;
  const at = pages.findIndex((page) => page.id === route.page);
  const one = pages[at];
  // The frame whose isolated view the address names: none for a section with no view (`#button/usage/inspect`), which the page scrolls to instead.
  const inspected = route.inspect && one && route.section && framesOf(one).includes(route.section) ? route.section : undefined;
  const groups = groupsOf(pages);
  useEffect(() => {
    document.title = one ? `${one.name} · ${title}` : `${title} workbench`;
  }, [one, title]);
  // A section named in the address is scrolled to; a page opened without one, the front page
  // included, starts at its top. By its id, so states drawn again in place (an edit) keep the
  // page where it is. An isolated view opening or closing leaves the page where it was: the
  // address it goes back to is the one the page was scrolled for.
  const shownId = one?.id;
  const scrolledFor = useRef<string>(undefined);
  useEffect(() => {
    if (inspected) return;
    const key = `${shownId ?? ""}/${route.section ?? ""}`;
    if (scrolledFor.current === key) return;
    scrolledFor.current = key;
    const target = shownId && route.section && document.getElementById(sectionId(shownId, route.section));
    if (target) target.scrollIntoView({ block: "start" });
    else document.scrollingElement?.scrollTo?.(0, 0);
    // A page of its own sections has no height until their surfaces draw, just after this: scrolled to again then.
    if (target && one?.sections) requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
  }, [shownId, route.section, inspected, one]);
  // A frame's isolated view: opened as a step in the history, so Back closes it. Closed, it goes
  // back off that step; opened by a link or a reload, with no step of its own to go back off, it
  // puts the frame's own address in its place, where the page scrolls to the frame.
  const inspecting: Inspecting = {
    frame: inspected,
    open: (frame) => one && go(inspectHash(one.id, frame), "push", { [INSPECT_STATE]: LOADED }),
    close: (frame) => {
      if ((history.state as Record<string, unknown> | null)?.[INSPECT_STATE] === LOADED) history.back();
      else if (one) go(`#${one.id}/${frame}`, "replace");
    },
  };
  // The files' text as the shell's store holds it now: drawn again at each refresh, the view reads its part again against it.
  useRevision();
  const settings = { stylesheet: options.stylesheet, textSize, themes: stage, frameWidth: options.frameWidth, inspect: options.inspect && liveSources(resolveSources(options.inspect)), workbench: options.title };
  // On a narrow window the side folds to its head, the mark and a button naming the page, so
  // the page starts at the top of the screen; the button opens the nav and the settings over it.
  const narrow = useMedia(NARROW);
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => setOpen(false), [shownId]);
  // The page's link scrolled into the nav's view, clear of the fade at its foot, as a page opens.
  useEffect(() => {
    const list = navRef.current;
    const link = list?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!list || !link || list.scrollHeight <= list.clientHeight) return;
    const box = list.getBoundingClientRect();
    const at = link.getBoundingClientRect();
    if (at.bottom > box.bottom - 32) list.scrollTop += at.bottom - box.bottom + 32;
    else if (at.top < box.top) list.scrollTop -= box.top - at.top;
  }, [shownId, narrow, open]);
  const folded = narrow && !open;
  return (
    <div className="wb-page">
      <aside className="wb-side">
        <div className="wb-side-head">
          <a className="wb-brand" href="#all" aria-current={one ? undefined : "page"}>
            <span className="wb-mark" aria-hidden="true">
              <WorkbenchLens />
            </span>
            <bdi>{options.family?.name ?? title}</bdi>
          </a>
          {narrow && (
            <button type="button" className="wb-side-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((now) => !now)}>
              <span className="wb-side-toggle-name">{one?.name ?? nav}</span>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
          )}
        </div>
        <div id={bodyId} className="wb-side-body" hidden={folded}>
          {options.family && <FamilySwitch family={options.family} current={title} />}
          <nav ref={navRef} className="wb-pages" aria-label={nav}>
            {groups.map(([group, listed]) => (
              <NavGroup key={group} group={group} pages={listed} current={one} />
            ))}
          </nav>
          <div className="wb-settings">
            <PageThemeChoice value={pageTheme} onChange={setChosen} />
            <BothThemesSwitch on={both} onChange={setBoth} stylesheet={options.stylesheet} theme={pageTheme} />
          </div>
        </div>
      </aside>
      <main className="wb-main">
        <PageThemeContext value={pageTheme}>
          {one ? (
            <PageView key={one.id} page={one} prev={pages[at - 1]} next={pages[at + 1]} folder={folder} settings={settings} inspecting={inspecting} related={options.related && <RelatedLine related={options.related} family={options.family} page={one.id} />} />
          ) : (
            <Overview title={title} intro={intro} groups={groups} folder={folder} settings={settings} theme={pageTheme} />
          )}
        </PageThemeContext>
      </main>
    </div>
  );
}

/** The page's own CSS, in the font stacks `tokens.ts` has now (the shell's store). */
const pageCss = () => {
  const { FONT } = tokenValues();
  return `:root { --sans: ${FONT.sans}; --mono: ${FONT.mono}; }\n${PAGE_CSS}\n${FOCUS_CSS}\n${PICK_CSS}\n${LABELS_CSS}\n${SPACING_CSS}\n${TREE_CSS}\n${TOOLS_CSS}\n${TEXT_CSS}\n${RADIUS_CSS}\n${KEYS_CSS}\n${PANEL_CSS}\n${TWEAK_CSS}\n${PROPS_CSS}\n${STATES_CSS}`;
};

/**
 * The page's own CSS, around the surfaces: the shell's and its isolated view's, in the tokens' own
 * font stacks, as the surfaces draw. `mountWorkbench` installs it, and writes it again as a refresh
 * changes `tokens.ts`; a test that draws `Workbench` itself installs it the same way.
 */
export const WORKBENCH_PAGE_CSS = pageCss();

/**
 * What a workbench is drawn again with: new options, or `files`, files' new text by repository
 * path (a Save's, an edit's), which the shell's store takes (`inspect/store.ts`) and every reader
 * of `tokens.ts` and the `.css` reads from then on.
 */
export type Redraw = Partial<WorkbenchOptions> & { files?: Files };

/**
 * Draws a package's workbench into the page's `#root`, with the page's own CSS. Gives back
 * a way to draw it again with new pages, for a package's `main.tsx` to take an edit of its
 * states in place; the stylesheet it takes again itself, from the dev server (`../vite.ts`).
 * Drawn again, the page keeps its state: the reader's settings, an open Collapsible, focus.
 */

export function mountWorkbench(options: WorkbenchOptions): (next: Redraw) => void {
  // The mono's face, as the Toolbar's panel registers it: every surface on the page draws in it.
  registerFonts();
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
  const root = createRoot(document.getElementById("root") as HTMLElement);
  let current = options;
  // A refresh of the store draws again what reads it, the page's font stacks among them.
  subscribe(() => {
    style.textContent = pageCss();
    // Every frame's tweaks of a token are rebased on its file's text now: a Save's, this tab's or another's.
    rebaseTweaks();
  });
  const draw = ({ files, ...next }: Redraw) => {
    // The store's refresh draws the workbench again itself, once the files are in; one that fails leaves the page as it was, for a reload.
    if (files) refresh(files).catch((error: unknown) => console.error("The workbench couldn't take the files' new text:", error));
    current = { ...current, ...next };
    root.render(
      <StrictMode>
        <Workbench {...current} />
      </StrictMode>,
    );
  };
  draw({});
  // A `.css` edit, or a `tokens.ts` Save wrote: every surface swaps its sheet in place (`adoptStylesheet`), and the store takes each changed `.css`'s text.
  // A swap a Save wrote stays held on its boards until the sheet carrying its file's text is drawn (`tweaks/held.ts`).
  import.meta.hot?.on(STYLESHEET_EVENT, ({ stylesheet, files }: StylesheetUpdate) => {
    noteStylesheet(stylesheet, files);
    draw(Object.keys(files).length > 0 ? { stylesheet, files } : { stylesheet });
  });
  // A Save, from this tab or another: the store takes the written files' text, a `tokens.ts`'s values with it.
  import.meta.hot?.on(SAVED_EVENT, ({ files }: SavedUpdate) => draw({ files }));
  return draw;
}
