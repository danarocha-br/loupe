// The workbench's front page: every page by its group, a card each, which shows what the page is
// about drawn live and says what it is for. The card's stage is the page's preview
// (`previewOf`), in the real surface under the package's stylesheet, in the page's theme, at
// its real size: a token's edit or a Save shows here as on the page. It is a picture, not a
// control: inert and hidden from a screen reader, so the card is one link and one Tab stop,
// named by its name and its line. A stage draws as its card nears the window, and stays.

import { type CSSProperties, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Surface, type Theme } from "../../src/surface/index.js";
import { FrameTheme, FrameWidth, namedWidth } from "./frame.js";
import { inline } from "./markdown.js";
import { type Page, previewOf, type StageSettings } from "./page.js";
import { parseDoc, slug } from "./sections.js";

/**
 * A card's line: the lead's first sentence, without the references to where it is decided
 * (`(DESIGN.md "Identity")`, `(ADR 0006)`), which say where to read on, not what it is.
 */
export function cardLine(lead: string): string {
  // A reference's parentheses, quoted names in it kept whole: `(DESIGN.md "Scope (Select multiple)")`.
  const unreferenced = lead.replace(/\s*\((?:[^()"]|"[^"]*")*\b(?:DESIGN\.md|ADR \d+)(?:[^()"]|"[^"]*")*\)/g, "");
  // A sentence ends at a full stop before a space or the end, out of code.
  let code = false;
  for (let at = 0; at < unreferenced.length; at++) {
    const char = unreferenced[at];
    if (char === "`") code = !code;
    else if (char === "." && !code && /\s/.test(unreferenced[at + 1] ?? " ")) return unreferenced.slice(0, at + 1).trim();
  }
  return unreferenced.trim();
}

/** Whether the element has come within a screen of the window: once it has, it stays true. Where nothing tells (a test), at once. */
function useNear(ref: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const element = ref.current;
    if (near || !element) return;
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true);
    }, { rootMargin: "100% 0px" });
    watch.observe(element);
    return () => watch.disconnect();
  }, [near, ref]);
  return near;
}

/** A card's picture: the page's preview in a surface of its own, cropped to the stage, or the stage empty for a page with none. */
function Stage({ page, settings, theme }: { page: Page; settings: StageSettings; theme: Theme }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNear(ref);
  const preview = previewOf(page);
  const px = preview && namedWidth({ width: preview.width }, settings.frameWidth);
  return (
    <div ref={ref} className="wb-tile-stage" inert aria-hidden="true">
      {near && preview && (
        <Surface stylesheet={settings.stylesheet} theme={theme} textSize={settings.textSize === 16 ? undefined : settings.textSize}>
          <FrameTheme value={theme}>
            <FrameWidth value={settings.frameWidth}>
              <div className="wb-preview" data-tile="" data-bare={preview.bare || undefined}>
                <div className="wb-preview-content" style={px === undefined ? undefined : ({ width: `${px}px`, maxWidth: "100%" } as CSSProperties)}>
                  {preview.node}
                </div>
              </div>
            </FrameWidth>
          </FrameTheme>
        </Surface>
      )}
    </div>
  );
}

/** Every page, by group, a card each: the workbench's front page. Cards are wide where the pages draw at a width of their own (the patterns'). */
export function Overview({ title, intro, groups, folder, settings, theme }: { title: string; intro: ReactNode; groups: [string, Page[]][]; folder: string; settings: StageSettings; theme: Theme }) {
  return (
    <article className="wb-article wb-overview" aria-labelledby="wb-overview-name">
      <header className="wb-head">
        <p className="wb-path">
          <code>{folder}</code>
        </p>
        <h1 id="wb-overview-name">{title}</h1>
        <p className="wb-lead">{intro}</p>
      </header>
      {groups.map(([group, pages]) => (
        <section key={group} className="wb-section" aria-labelledby={`wb-group-${slug(group)}`}>
          <h2 className="wb-group-heading" id={`wb-group-${slug(group)}`}>
            {group}
          </h2>
          <ul className="wb-tiles" data-wide={settings.frameWidth === undefined ? undefined : ""}>
            {pages.map((page) => (
              <li key={page.id}>
                <a className="wb-tile" href={`#${page.id}`}>
                  <Stage page={page} settings={settings} theme={theme} />
                  <span className="wb-tile-words">
                    <strong>{page.name}</strong>
                    <span>{inline(cardLine(parseDoc(page.doc).lead))}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
