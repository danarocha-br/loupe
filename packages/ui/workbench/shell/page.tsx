// One page of a workbench, as a reader goes through it: the name, what it is for and where it
// lives; then its sections: each Example, the Playground, and the `.md`'s own sections (Usage,
// Properties, States, ARIA and keys…); an "On this page" rail that numbers them; and the pages
// before and after it.
//
// Everything a primitive or a pattern draws stands on a stage: a card in a loupe's focus, a
// bracket around each of its round corners. In the card, one
// artboard per theme, light over dark, each a surface of its own (or one theme when the reader
// chooses, `StageThemes`), the buttons that show and copy its code over them, and a foot with
// what it shows and the frame's name. The Playground stands in the same card, its artboards
// taller and its props under them. The page around the stages is plain HTML, `workbench.css`; inside
// them, the package's stylesheet alone.

import { Children, type ComponentType, type CSSProperties, isValidElement, type KeyboardEvent, type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Card } from "../../src/index.js";
import { Surface, type Theme } from "../../src/surface/index.js";
import { CodeLine, CodeLines, CopyGlyph, useCopy } from "./code.js";
import { codeBlock, codeLine, type ExampleProps, isSwitch, type PlaygroundSpec, type Props, resolve, type Value, Variants, VariantsOf, valueWords } from "./doc.js";
import { FrameTheme, FrameWidth, type FrameWidthValue, namedWidth } from "./frame.js";
import { type FocusSpec, FocusView, INSPECT_ATTRIBUTE } from "./inspect/focus.js";
import type { Sources } from "./inspect/sources.js";
import type { PartsCuration } from "./inspect/parts.js";
import { usePlayground } from "./inspect/tweaks/playground.js";
import { inline, Markdown, type TableRenderer } from "./markdown.js";
import { type DocParts, parseDoc, sectionId, slug } from "./sections.js";

/** One page of a workbench: a primitive, or a pattern. */
export type Page = {
  /** Its folder in the package's `src/`, and its address on the page: `#chip-group`. */
  id: string;
  name: string;
  /** Its `.md`, as written. */
  doc: string;
  /** The nav's group it is listed under: `Controls`. */
  group: string;
  /** A live copy whose props the reader presses. */
  playground?: PlaygroundSpec<Props>;
  /** Its examples, a numbered section each. */
  examples?: readonly ReactElement<ExampleProps>[];
  /** Every state in one frame, for a page that has no examples yet. */
  States?: ComponentType;
  /** Drawn on the ground rather than in a card: a card never sits on a card. */
  bare?: boolean;
  /** In its frames' isolated views, a part hidden or renamed, by name: what the parts read from React's tree isn't enough. */
  parts?: PartsCuration;
  /** Sections the page draws itself, numbered before the `.md`'s: a Foundations page's. */
  sections?: readonly { title: string; Content: ComponentType<{ settings: StageSettings }> }[];
  /** The one file a page with no folder of its own draws from, shown where the folder is. */
  path?: string;
};

/** Which themes a stage draws: both side by side, or one. */
export type StageThemes = "both" | Theme;

/** What every stage of the page draws with: the reader's settings and the package's stylesheet. */
export type StageSettings = {
  stylesheet: string;
  textSize: number;
  themes: StageThemes;
  /** The width a frame takes unless it names its own. */
  frameWidth: number | undefined;
  /** The package's files, for the isolated view's Part panel to point into; none in a test that gives none. */
  inspect?: Sources;
  /** The workbench's package, `@loupe/ui`, as a Save names its server: none in a test that gives none. */
  workbench?: string;
};

/** The room, both sides together, an artboard keeps around what it draws before it goes beside the other. */
const HALF_MARGINS = 32;

/** The themes a stage draws, in order. */
function themesOf(themes: StageThemes): Theme[] {
  return themes === "both" ? ["light", "dark"] : [themes];
}

/**
 * A stage: a card in focus, with what it draws in `children`; over its top right, its `tools`;
 * under it, its `foot`. With `onInspect`, E on one of its tools opens its isolated view, as its
 * Inspect button does: from the frame's own buttons alone, never from inside what it draws.
 */
function FrameCard({ tools, foot, onInspect, children }: { tools?: ReactNode; foot?: ReactNode; onInspect?(): void; children: ReactNode }) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onInspect || event.key !== "e" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!(event.target instanceof HTMLButtonElement)) return;
    event.preventDefault();
    onInspect();
  };
  return (
    <div className="wb-frame">
      <span className="wb-focus" aria-hidden="true" />
      <div className="wb-frame-body">
        {tools && (
          <div className="wb-frame-tools" onKeyDown={onKeyDown}>
            {tools}
          </div>
        )}
        {children}
      </div>
      {foot && <div className="wb-frame-foot">{foot}</div>}
    </div>
  );
}

/**
 * The same thing in a surface of each theme, one artboard over the other, or side by side
 * where what it draws has a width of its own and both fit: on a card's colour,
 * or the ground's when bare. What it draws is centred, at the width it names, else the
 * workbench's frame width; or, with `fill`, as wide as the stage (a page drawn in one frame,
 * whose frames size themselves). `tall` gives it more room around it: the Playground's, which the
 * reader looks at while pressing its props.
 */
function Artboards({ label, bare, width, fill, tall, settings, children }: { label: string; bare?: boolean; width?: FrameWidthValue; fill?: boolean; tall?: boolean; settings: StageSettings; children: ReactNode }) {
  const px = namedWidth({ width, fill }, settings.frameWidth);
  // What has a width of its own shows its themes side by side where both fit, to be compared
  // at a glance: each artboard at least that wide and its margins (`workbench.css`).
  const half = px === undefined ? undefined : ({ "--wb-half": `${px + HALF_MARGINS}px` } as CSSProperties);
  return (
    <div className="wb-stage-pair" data-beside={half ? "" : undefined} style={half}>
      {themesOf(settings.themes).map((theme) => (
        <div key={theme} className="wb-stage-half" data-theme={theme}>
          <span className="wb-stage-tag" aria-hidden="true">
            {theme}
          </span>
          <Surface stylesheet={settings.stylesheet} theme={theme} textSize={settings.textSize === 16 ? undefined : settings.textSize} label={`${label}, ${theme}`}>
            <FrameTheme value={theme}>
              <FrameWidth value={settings.frameWidth}>
                <div className="wb-preview" data-bare={bare || undefined} data-fill={fill || undefined} data-tall={tall || undefined}>
                  <div className="wb-preview-content" style={px === undefined ? undefined : { width: `${px}px`, maxWidth: "100%" }}>
                    {children}
                  </div>
                </div>
              </FrameWidth>
            </FrameTheme>
          </Surface>
        </div>
      ))}
    </div>
  );
}

/** The foot of a frame: what it shows, in words or as a line of code, and its name, as an artboard's. */
function FrameFoot({ note, line, name }: { note?: string; line?: string; name: string }) {
  return (
    <>
      {line === undefined ? (
        <p className="wb-frame-note">{note && inline(note)}</p>
      ) : (
        <span className="wb-frame-line">
          <CodeLine code={line} />
        </span>
      )}
      <span className="wb-frame-name">{name}</span>
    </>
  );
}

/** A frame's name, as an artboard's: the page and the section, and how many variants it holds. */
function frameName(page: string, title: string, children: ReactNode): string {
  // The row of variants may have a line of the workbench's beside it (the patterns' "Last: …").
  const row = Children.toArray(children).find((child): child is ReactElement<{ children?: ReactNode }> => isValidElement(child) && child.type === Variants);
  const variants = row ? Children.count(row.props.children) : 0;
  return `${page} / ${title}${variants > 1 ? ` · ${variants}` : ""}`;
}

/** A tool's words, which a frame too narrow for them leaves to its name, its icon alone; with `keep`, they show there too, as the only sign of what was pressed. */
function ToolWords({ keep, children }: { keep?: boolean; children: string }) {
  return (
    <span className="wb-tool-words" data-keep={keep || undefined}>
      {children}
    </span>
  );
}

/** Copies `code`, and says so for a moment. Its name starts with the words it shows, then says whose code it is. */
function CopyButton({ code, whose }: { code: string; whose: string }) {
  const { copied, copy } = useCopy(code);
  return (
    <button type="button" className="wb-tool" onClick={copy} aria-label={copied ? `Copied ${whose}` : `Copy code: ${whose}`}>
      <CopyGlyph size={14} stroke={1.4} />
      <ToolWords keep={copied}>{copied ? "Copied" : "Copy code"}</ToolWords>
    </button>
  );
}

const CodeIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9 3 7 13" />
  </svg>
);

const PreviewIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true" focusable="false">
    <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" strokeLinejoin="round" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);

const InspectIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M2 5.5V3a1 1 0 0 1 1-1h2.5M10.5 2H13a1 1 0 0 1 1 1v2.5M14 10.5V13a1 1 0 0 1-1 1h-2.5M5.5 14H3a1 1 0 0 1-1-1v-2.5" />
    <circle cx="8" cy="8" r="2.25" />
  </svg>
);

/** Opens the frame's isolated view, as E does from any of the frame's tools. Its name starts with the word it shows, then says which frame. */
function InspectButton({ title, onInspect }: { title: string; onInspect(): void }) {
  return (
    <button type="button" className="wb-tool" {...{ [INSPECT_ATTRIBUTE]: "" }} aria-label={`Inspect: ${title}`} aria-keyshortcuts="E" aria-haspopup="dialog" onClick={onInspect}>
      <InspectIcon />
      <ToolWords>Inspect</ToolWords>
    </button>
  );
}

/**
 * An example's frame, or the Playground's: its artboards, or its code when the reader asks for it,
 * and the buttons that show and copy that code, over its top right. While the code shows, the
 * artboards stay laid out under it, unseen, unreachable and taking no room: the frame keeps its
 * width for its isolated view, and what it draws keeps its state. `controls`, the Playground's
 * props, stand under either, and its `line` of code in the foot's note's place while the code
 * itself doesn't show.
 */
function CodeFrame({ title, note, line, name, code, tall, controls, onInspect, children }: { title: string; note?: string; line?: string; name: string; code?: string; tall?: boolean; controls?: ReactNode; onInspect(): void; children: ReactNode }) {
  const id = useId();
  const [showCode, setShowCode] = useState(false);
  // The code the frame shows instead of its artboards, if the reader asked for it.
  const shown = showCode && code ? code : undefined;
  const tools = (
    <>
      <InspectButton title={title} onInspect={onInspect} />
      {code && (
        <>
          <button type="button" className="wb-tool" aria-controls={id} onClick={() => setShowCode((now) => !now)}>
            {showCode ? <PreviewIcon /> : <CodeIcon />}
            <ToolWords>{showCode ? "View preview" : "View code"}</ToolWords>
          </button>
          <CopyButton code={code} whose={title} />
        </>
      )}
    </>
  );
  return (
    <FrameCard tools={tools} foot={<FrameFoot note={note} line={shown === undefined ? line : undefined} name={name} />} onInspect={onInspect}>
      <div id={id}>
        {shown !== undefined && (
          <div className="wb-frame-code" data-tall={tall || undefined}>
            <CodeLines code={shown} language="tsx" label={`${title}'s code`} />
          </div>
        )}
        <div className={shown === undefined ? undefined : "wb-frame-unseen"} inert={shown !== undefined || undefined}>
          {children}
        </div>
      </div>
      {controls}
    </FrameCard>
  );
}

/** A section's heading, a link to it. Its number is the rail's. */
function SectionHeading({ title, href }: { title: string; href: string }) {
  return (
    <h2 className="wb-section-heading">
      <a href={href}>{title}</a>
    </h2>
  );
}

/** Marks a value as the component's own, as the key over the props says. */
const DefaultDot = () => (
  <span className="wb-default" title="Default">
    <span className="sr-only">, the default</span>
  </span>
);

type ControlProps = { name: string; value: Value; fallback: Value | undefined; onPress(value: Value): void };

/**
 * One prop's row in the Playground: its name, then a chip for each value, the default marked
 * with a dot. Where `false` stands beside words (a prop left out, as Toggle's `tone`), it reads "none".
 */
function ChoiceRow({ name, values, value, fallback, tweaked, onPress }: ControlProps & { values: readonly Value[]; tweaked: boolean }) {
  const id = useId();
  return (
    <div className="wb-control" role="radiogroup" aria-labelledby={`${id}-name`}>
      <span id={`${id}-name`} className="wb-control-name">
        {name}
      </span>
      <span className="wb-chips">
        {values.map((option) => (
          <label key={String(option)} className="wb-chip">
            {/* A press on the value already checked still counts on the default, which lets a prop pressed before follow its default again, and on a prop tweaked in the isolated view, which makes it the page's press. */}
            <input type="radio" name={id} checked={value === option} onChange={() => onPress(option)} onClick={() => value === option && (option === fallback || tweaked) && onPress(option)} />
            {valueWords(option, values)}
            {option === fallback && <DefaultDot />}
          </label>
        ))}
      </span>
    </div>
  );
}

/** A prop that is on or off: its name, then a switch, the whole row its label. The dot stands beside it while it is at its default. */
function SwitchRow({ name, value, fallback, onPress }: ControlProps) {
  return (
    <label className="wb-control wb-control-switch">
      <span className="wb-control-name">{name}</span>
      <span className="wb-switch-line">
        <input type="checkbox" role="switch" className="wb-switch" checked={value === true} onChange={(event) => onPress(event.target.checked)} />
        {value === fallback && <DefaultDot />}
      </span>
    </label>
  );
}

/**
 * The Playground, in an example's frame: the thing on its artboards, as wide as the frame; under
 * them its props, the ones with a choice of values first and the ones on or off beside them; and in
 * its foot the line a caller would write. Its props are one state with its isolated view's
 * (`inspect/tweaks/playground.ts`): what is pressed here comes into the view, and a prop changed
 * there in Tweak mode shows here.
 */
function Playground({ spec, frame, page, bare, settings, onInspect }: { spec: PlaygroundSpec<Props>; frame: string; page: string; bare?: boolean; settings: StageSettings; onInspect(): void }) {
  const { props, fallbacks, tweaked, press, changed, reset } = usePlayground(spec, frame);
  const panel = useRef<HTMLElement>(null);
  const rows = spec.controls.map((control) => ({ control, values: control.values as readonly Value[] }));
  const choices = rows.filter(({ values }) => !isSwitch(values));
  const switches = rows.filter(({ values }) => isSwitch(values));
  const given = (prop: string) => ({ name: prop, value: props[prop] as Value, fallback: fallbacks.get(prop), onPress: (value: Value) => press(prop, value) });
  const onReset = () => {
    // Reset goes as it is pressed: focus moves to the first prop, at its default again, never to the page.
    flushSync(reset);
    panel.current?.querySelector<HTMLInputElement>("input:checked, input[role='switch']")?.focus();
  };
  const controls = (
    <section ref={panel} className="wb-playground" aria-label={`${spec.name}'s props`}>
      <div className="wb-playground-head">
        <span className="wb-playground-title">Props</span>
        <span className="wb-playground-of">{`<${spec.name}>`}</span>
        {changed && (
          <button type="button" className="wb-playground-reset" onClick={onReset}>
            Reset
          </button>
        )}
        {[...fallbacks.values()].some((value) => value !== undefined) && (
          <span className="wb-playground-key" aria-hidden="true">
            <span className="wb-default" />
            default
          </span>
        )}
      </div>
      <div className="wb-controls">
        {choices.length > 0 && (
          <div className="wb-controls-group">
            {choices.map(({ control: { prop }, values }) => (
              <ChoiceRow key={prop} {...given(prop)} values={values} tweaked={tweaked.has(prop)} />
            ))}
          </div>
        )}
        {switches.length > 0 && (
          <div className="wb-controls-group">
            {switches.map(({ control: { prop } }) => (
              <SwitchRow key={prop} {...given(prop)} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
  return (
    <CodeFrame title="Playground" line={codeLine(spec, props)} name={`${page} / Playground`} code={codeBlock(spec, props)} tall controls={controls} onInspect={onInspect}>
      <Artboards label={`${page}, Playground`} bare={bare} settings={settings} width="fluid" tall>
        <div className="wb-variants">{spec.render(props, press)}</div>
      </Artboards>
    </CodeFrame>
  );
}

/** What a Playground draws on its isolated view's boards, at its props as they are now. A press by the component itself is the reader's. */
function PlaygroundStage({ spec, frame }: { spec: PlaygroundSpec<Props>; frame: string }) {
  const { props, press } = usePlayground(spec, frame);
  return <div className="wb-variants">{spec.render(props, press)}</div>;
}

/** A Properties table as the reader scans it: each prop, its values one under the other, and what it does with its default under that. A table of other columns draws as written. */
const propertiesTable: TableRenderer = (head, body) => {
  if (head.join("|").toLowerCase() !== "prop|type|default|description") return undefined;
  return (
    <div className="md-table wb-props">
      <table role="table" data-code-lead="">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Prop</th>
            <th role="columnheader" scope="col">Type</th>
            <th role="columnheader" scope="col">Description</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {body.map(([prop = "", type = "", fallback = "", description = ""], index) => (
            <tr key={index} role="row">
              <td role="cell" data-label="Prop">{inline(prop)}</td>
              <td role="cell" data-label="Type">
                <span className="wb-types">{inline(type)}</span>
              </td>
              <td role="cell" data-label="Description">
                {description && <p>{inline(description)}</p>}
                {fallback && <p className="wb-prop-default">Default: {inline(fallback)}</p>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/**
 * One of a page's stages: an example, its states, or its Playground, with what it draws alone
 * (`node`, for a test), its frame on the page, and what its isolated view draws, if it has one
 * (`focus`). Its `id` is its address on the page, `#<page>/<id>`, and its view's,
 * `#<page>/<id>/inspect`: an example's title as a slug, `states-drawn`, `playground`.
 */
type Stage = { id: string; title: string; node: ReactNode; draw(settings: StageSettings, onInspect: (frame: string) => void): ReactNode; focus?: FocusSpec };

/** A page's stages, in the order it draws them: its examples (or every state, if it has none), then its Playground at its defaults. */
function stagesOf(page: Page): Stage[] {
  const stages: Stage[] = [];
  for (const example of page.examples ?? []) {
    const { title, note, code, width, bare } = example.props;
    // Its variants labelled by the props the page's component was given in each.
    const children = <VariantsOf name={page.name}>{example.props.children}</VariantsOf>;
    const id = slug(title);
    stages.push({
      id,
      title,
      node: children,
      focus: { content: children, bare: bare ?? page.bare, width, parts: page.parts },
      draw: (settings, onInspect) => (
        <CodeFrame title={title} note={note} name={frameName(page.name, title, example.props.children)} code={code} onInspect={() => onInspect(id)}>
          <Artboards label={`${page.name}, ${title}`} bare={bare ?? page.bare} width={width} settings={settings}>
            {children}
          </Artboards>
        </CodeFrame>
      ),
    });
  }
  const { States } = page;
  if (States && !page.examples?.length) {
    const drawn = page.bare ? (
      <section className="wb-bare">
        <States />
      </section>
    ) : (
      <Card className="wb-card">
        <States />
      </Card>
    );
    stages.push({
      id: "states-drawn",
      title: "Every state",
      node: <States />,
      focus: { content: drawn, bare: true, fill: true, parts: page.parts },
      draw: (settings, onInspect) => (
        <FrameCard
          tools={<InspectButton title="Every state" onInspect={() => onInspect("states-drawn")} />}
          foot={<FrameFoot name={`${page.name} / Every state`} />}
          onInspect={() => onInspect("states-drawn")}
        >
          <Artboards label={page.name} bare fill settings={settings}>
            {drawn}
          </Artboards>
        </FrameCard>
      ),
    });
  }
  const spec = page.playground;
  if (spec) {
    const frame = `${page.id}/playground`;
    stages.push({
      id: "playground",
      title: "Playground",
      node: spec.render(resolve(spec, {}), () => {}),
      // Its view draws the same stage at the same props, and its Props section is the spec's.
      focus: { content: <PlaygroundStage spec={spec} frame={frame} />, bare: page.bare, width: "fluid", parts: page.parts, playground: spec },
      draw: (settings, onInspect) => <Playground spec={spec} frame={frame} page={page.name} bare={page.bare} settings={settings} onInspect={() => onInspect("playground")} />,
    });
  }
  return stages;
}

/** What a page draws on its stages, by name, each alone: the stages the page itself draws, for a test to draw each in a surface of its own. */
export function previewsOf(page: Page): { name: string; node: ReactNode }[] {
  return stagesOf(page).map(({ title, node }) => ({ name: title, node }));
}

/** The ids of a page's frames that open an isolated view, in the order it draws them: each its address on the page. */
export function framesOf(page: Page): string[] {
  return stagesOf(page)
    .filter((stage) => stage.focus)
    .map((stage) => stage.id);
}

/** A section of the page, in the order it draws. */
type Part = { id: string; title: string; draw(): ReactNode };

/** Every numbered section of a page: its stages, then its `.md`'s sections. */
function partsOf(stages: Stage[], own: NonNullable<Page["sections"]>, doc: DocParts, settings: StageSettings, onInspect: (frame: string) => void): Part[] {
  const parts: Part[] = stages.map(({ id, title, draw }) => ({ id, title, draw: () => draw(settings, onInspect) }));
  for (const { title, Content } of own) parts.push({ id: slug(title), title, draw: () => <Content settings={settings} /> });
  for (const section of doc.sections) {
    const table = section.id === "properties" ? propertiesTable : undefined;
    parts.push({ id: section.id, title: section.heading, draw: () => <Markdown source={section.body} table={table} codeTitle={section.heading} /> });
  }
  return parts;
}

/** The section the reader has scrolled to: the last whose top is above a line a quarter of the way down the window. */
function useCurrentSection(ids: string[]): string | undefined {
  const [current, setCurrent] = useState<string | undefined>(ids[0]);
  const key = ids.join(" ");
  useEffect(() => {
    const all = key.split(" ");
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = innerHeight / 4;
      let found = all[0];
      for (const id of all) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) found = id;
      }
      // At the foot of the page the last sections can never reach the line: the last one shown is current.
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) found = all.at(-1);
      setCurrent(found);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    // A surface draws after the page does, and grows its section with no scroll to say the ones below have moved.
    const grown = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    for (const id of all) {
      const element = document.getElementById(id);
      if (element) grown?.observe(element);
    }
    return () => {
      grown?.disconnect();
      cancelAnimationFrame(frame);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  }, [key]);
  return current;
}

/** What a page's isolated view needs from the workbench: the frame the address names, if any, and how to open and close it. */
export type Inspecting = {
  /** The frame whose isolated view the address names. */
  frame: string | undefined;
  open(frame: string): void;
  close(frame: string): void;
};

export function PageView({ page, prev, next, folder, settings, inspecting }: { page: Page; prev?: Page; next?: Page; folder: string; settings: StageSettings; inspecting: Inspecting }) {
  const doc = parseDoc(page.doc);
  const stages = stagesOf(page);
  const parts = partsOf(stages, page.sections ?? [], doc, settings, inspecting.open);
  // The frame the address names: the workbench has checked it opens a view (`framesOf`).
  const focused = inspecting.frame === undefined ? undefined : stages.find((stage) => stage.id === inspecting.frame);
  const anchor = (part: Part) => sectionId(page.id, part.id);
  const current = useCurrentSection(parts.map(anchor));
  return (
    <div className="wb-article-grid">
      <article className="wb-article" aria-labelledby={`${page.id}-name`}>
        <header className="wb-head">
          <p className="wb-path">
            <code>{page.path ?? `${folder}${page.id}/`}</code>
          </p>
          <h1 id={`${page.id}-name`}>{page.name}</h1>
          {doc.lead && <p className="wb-lead">{inline(doc.lead)}</p>}
          {doc.intro && (
            <div className="wb-prose wb-intro">
              <Markdown source={doc.intro} />
            </div>
          )}
        </header>
        {parts.map((part) => (
          <section key={part.id} id={anchor(part)} className="wb-section" aria-labelledby={`${anchor(part)}-heading`}>
            <div id={`${anchor(part)}-heading`}>
              <SectionHeading title={part.title} href={`#${page.id}/${part.id}`} />
            </div>
            <div className="wb-prose">{part.draw()}</div>
          </section>
        ))}
        {(prev || next) && (
          <footer className="wb-pager">
            {prev ? (
              <a href={`#${prev.id}`} rel="prev">
                <span>Previous</span>
                {prev.name}
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a href={`#${next.id}`} rel="next">
                <span>Next</span>
                {next.name}
              </a>
            )}
          </footer>
        )}
      </article>
      <nav className="wb-rail" aria-label="On this page">
        <p>On this page</p>
        <ol>
          {parts.map((part, index) => (
            <li key={part.id}>
              <a href={`#${page.id}/${part.id}`} aria-current={current === anchor(part) ? "location" : undefined}>
                <span className="wb-num" aria-hidden="true">
                  {index + 1}
                </span>
                {part.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {focused?.focus && (
        <FocusView
          key={focused.id}
          page={{ id: page.id, name: page.name }}
          frame={focused.id}
          title={focused.title}
          spec={focused.focus}
          settings={settings}
          onClose={() => inspecting.close(focused.id)}
        />
      )}
    </div>
  );
}

/** Every page, by group, with what each is for: the workbench's front page. */
export function Overview({ title, intro, groups, folder }: { title: string; intro: string; groups: [string, Page[]][]; folder: string }) {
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
          <ul className="wb-tiles">
            {pages.map((page) => (
              <li key={page.id}>
                <a href={`#${page.id}`}>
                  <strong>{page.name}</strong>
                  <span>{inline(parseDoc(page.doc).lead)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
