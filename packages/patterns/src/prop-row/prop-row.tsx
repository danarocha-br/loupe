// PropRow (ADR 0003, DESIGN.md "Property rows"): one prop of the Inspector, as `panelView()`
// decided it. A Row with the prop's glyph (or, under Inspect only, a `pair`), its change's
// number, name (as written in code, its label in the tooltip), tags, value, what it was and
// Reset on the line; the change line under it where no control shows the new value; then its
// control: chips for a closed set, a switch for true/false, a one-line field for label text,
// or the reason it gets none; then what the app holds, and who keeps their own value.
//
// It draws `PropItem` and the Inspector's words, and builds none: every write goes out
// through its callbacks, which the view turns into the runtime's calls. See prop-row.md.

import { type ReactNode, useState } from "react";
import type { Control, InspectorWords, PropGlyph, PropItem, ValueText, Write } from "../view.js";
import {
  AlignIcon,
  BracesIcon,
  Button,
  Chip,
  ChipGroup,
  CircleSlashIcon,
  DropIcon,
  Field,
  FocusIcon,
  focusChipGroup,
  HalfCircleIcon,
  type IconSize,
  LayerIcon,
  LockIcon,
  ResetIcon,
  ResizeIcon,
  Row,
  RowAction,
  RowLine,
  RowMeta,
  type RowVariant,
  RowName,
  RowValue,
  SideIcon,
  SlidersIcon,
  StateIcon,
  Switch,
  Tag,
  ToggleIcon,
  Tooltip,
  TypeIcon,
  useAnnounceChange,
} from "@loupe/ui";
import { Breakable, ChangeKey } from "../marks/marks.js";

/** The icon for each prop glyph: the lookup that knows Loupe's words lives here, not with the glyphs, which know no Loupe word. */
const GLYPHS: Record<PropGlyph, (props: { size: IconSize }) => ReactNode> = {
  size: ResizeIcon,
  variant: HalfCircleIcon,
  colour: DropIcon,
  off: CircleSlashIcon,
  focus: FocusIcon,
  text: TypeIcon,
  state: StateIcon,
  toggle: ToggleIcon,
  align: AlignIcon,
  side: SideIcon,
  layer: LayerIcon,
  code: BracesIcon,
  other: SlidersIcon,
};

/** A prop's glyph by its kind, as `panelView()` decided it: 18px on a row, smaller where a line of text carries it. */
export function propGlyph(glyph: PropGlyph, size: IconSize = 18): ReactNode {
  const Glyph = GLYPHS[glyph];
  return <Glyph size={size} />;
}

export type PropRowProps = {
  item: PropItem;
  words: InspectorWords;
  /** `inset` in the Inspector's card, with the prop's glyph; `pair` under Inspect only, name and value side by side. */
  variant?: RowVariant;
  /** A chip chosen, or a switch turned: the value to write. */
  onSet(write: Write, value: unknown): void;
  /** Label text typed, already kept to one line by `oneLine`. */
  onText(write: Write, text: string): void;
  /**
   * Keeps label text to one line as it is typed or pasted: the field shows, and `onText`
   * gets, the same text. The view's rule (a line break becomes a space); none by default.
   */
  oneLine?(text: string): string;
  onReset(write: Write): void;
  /** "1 of 4 keeps its own value": select the one it names. */
  onSelect(id: string): void;
  /** Outline these Instances on the page while the pointer or focus is on what names them; none clears. */
  onHover(ids: string[]): void;
};

type Options = Extract<Control, { kind: "options" }>;

/** A true/false prop, drawn as a switch rather than two options. */
function switchOf(control: Control | null): (Options & { on: boolean }) | null {
  if (control?.kind !== "options" || control.options.length !== 2) return null;
  const values = control.options.map((option) => option.value);
  if (!values.includes(true) || !values.includes(false)) return null;
  // At a scope whose members differ, neither is pressed: it reads off.
  return { ...control, on: control.options.some((option) => option.value === true && option.pressed) };
}

/** An option's label on its chip: a string without its quotes, which the Proposal and the change line keep. */
function bare(label: string): string {
  return /^".+"$/.test(label) ? label.slice(1, -1) : label;
}

/** The app's value: written, the metadata's default, or a muted `not set`. Never recased: values are exact. */
function ValueView({ value, words }: { value: ValueText; words: InspectorWords }) {
  if (value.kind === "set") return <>{value.text}</>;
  return (
    <span data-value={value.kind} title={value.kind === "default" ? words.defaultTitle : undefined}>
      {value.text}
    </span>
  );
}

/** Label text left empty: the row says so, as the field shows nothing. */
function EmptyTag({ words }: { words: InspectorWords }) {
  return (
    <Tag variant="empty" data-testid="empty">
      {words.empty}
    </Tag>
  );
}

export function PropRow({ item, words, variant = "inset", onSet, onText, oneLine, onReset, onSelect, onHover }: PropRowProps) {
  const { reset, keeping } = item;
  // The app pushing back on a held value is news while the row is in view: said as it lands.
  useAnnounceChange(item.held?.text ?? "");
  // A change made from this row pops its number as it arrives; one already there is just drawn.
  // What a write was made from is kept until a later view has no number: the write brought none,
  // or Reset took it, and a number another row's write brings later doesn't pop.
  const [writtenFrom, setWrittenFrom] = useState<PropItem | null>(null);
  if (writtenFrom !== null && writtenFrom !== item && item.key === null) setWrittenFrom(null);
  const writing = () => {
    if (item.key === null) setWrittenFrom(item);
  };
  const set: PropRowProps["onSet"] = (write, value) => {
    writing();
    onSet(write, value);
  };
  const type: PropRowProps["onText"] = (write, text) => {
    writing();
    onText(write, text);
  };
  const toggle = switchOf(item.control);
  // On the line Reset is its glyph alone, what it does in the tooltip; the held notice words it, except on a switch row.
  const glyphOnly = toggle !== null || reset?.inNotice === false;
  // Reset goes once there is nothing to reset: focus moves to the row's own control, not out of the panel.
  const resetting = (event: { currentTarget: HTMLElement }) => {
    if (reset === null) return;
    const control = event.currentTarget.closest("[data-row]")?.querySelector<HTMLElement>('[data-chip-group], [role="switch"], textarea') ?? null;
    onReset(reset.write);
    if (!focusChipGroup(control)) control?.focus();
  };
  const resetButton = reset && (
    <Button
      variant="tool"
      iconOnly={glyphOnly}
      // Named by the prop it resets, after the tooltip's words: every row's Reset would read the same.
      aria-label={glyphOnly ? undefined : reset.name}
      data-prop-reset=""
      onClick={resetting}
    >
      <ResetIcon size={14} />
      {glyphOnly ? <span className="sr-only">{reset.name}</span> : reset.label}
    </Button>
  );
  // The glyph alone shows on the line: its words are in a tooltip, on hover and on focus.
  const resetDrawn = resetButton && glyphOnly ? <Tooltip words={reset.label}>{resetButton}</Tooltip> : resetButton;
  // At a scope a switch speaks for its members while they agree; the counts show only once they differ.
  const differ = toggle !== null && toggle.options.filter((option) => (option.count ?? 0) > 0).length > 1;
  // The chips show the chosen option and the field shows the text: the line keeps the value only for a row without either.
  const shown = item.control === null || item.control.kind === "refused";
  // A changed row whose control shows the new value says what it was; without one, the change line says both.
  const was = item.change && !shown ? words.was(item.change.from) : null;
  const lineReset = reset !== null && !reset.inNotice;
  // Where a control shows the new value, what it was and the way back are one action under the name: "Reset to false".
  const back = was !== null && lineReset ? reset.back : null;
  const counts = !toggle || differ ? item.counts : null;
  return (
    <Row
      variant={variant}
      glyph={variant === "pair" ? undefined : propGlyph(item.glyph)}
      data-prop={item.name}
      data-overridden={item.overridden ? "" : undefined}
    >
      <div data-prop-head="">
        <RowLine>
          {item.key !== null && <ChangeKey n={item.key} words={words} pop={writtenFrom !== null} />}
          {/* The prop's name as written in code, its label and its reason's meaning in the tooltip; the name breaks at a camelCase join, or anywhere if it must. */}
          <RowName title={item.title}>
            <Breakable text={item.name} />
            {/* A pair's reason sits under its name, in the name's column and under its tooltip, so the value's column stays clean whatever its length. */}
            {item.reason && variant === "pair" && <span data-prop-reason="">{item.reason}</span>}
          </RowName>
          {/* Label text left empty sits beside the name. */}
          {item.empty && <EmptyTag words={words} />}
          {item.state && <Tag>{words.state}</Tag>}
          {!item.change && shown && item.value && (
            <RowValue>
              <ValueView value={item.value} words={words} />
            </RowValue>
          )}
          {item.reason && variant !== "pair" && <RowMeta>{item.reason}</RowMeta>}
          {/* Reset at the line's end, its glyph alone, where the change line under it says what it was. */}
          {lineReset && back === null && <span data-prop-line-reset="">{resetDrawn}</span>}
          {/* The switch shows true or false itself; no word repeats it. */}
          {toggle && (
            <RowAction>
              <Switch label={item.name} checked={toggle.on} onCheckedChange={(on) => set(toggle.write, on)} />
            </RowAction>
          )}
        </RowLine>
        {/* The way back, under the name: what it goes back to in its words, named by the prop. */}
        {back !== null && (
          <Button variant="tool" wrap aria-label={back.name} data-prop-reset="" data-prop-back="" onClick={resetting}>
            <ResetIcon size={14} />
            {back.label}
          </Button>
        )}
        {/* A scope's counts, one per value, go under the line and read from the name's edge, however many there are. */}
        {counts !== null && (
          <div data-prop-counts="" data-testid="counts">
            {counts}
          </div>
        )}
        {/* A value from a wider scope than the one in view says so under the head, and, with no way back here, what it was. */}
        {was !== null && back === null && (
          <div data-prop-source="" data-testid="source">
            {item.wider && item.source}
            {item.wider && " · "}
            <span data-prop-from="" data-testid="was">
              {was}
            </span>
          </div>
        )}
        {item.change && was === null && (
          <div data-prop-change="" data-testid="change">
            <span>{item.change.from}</span>
            <span data-prop-arrow="">{" → "}</span>
            <span data-prop-to="">{item.change.to}</span>
            {item.wider && (
              <span data-prop-source="" data-testid="source">
                {" · "}
                {item.source}
              </span>
            )}
          </div>
        )}
      </div>
      {item.explanation && <div data-prop-explain="">{item.explanation}</div>}
      {item.control && !toggle && (
        <ControlView
          key={item.control.kind === "refused" ? "refused" : item.control.key}
          control={item.control}
          name={item.name}
          label={item.label}
          app={item.change?.from ?? null}
          words={words}
          onSet={set}
          onText={type}
          oneLine={oneLine}
        />
      )}
      {item.current && !item.change && (
        <div data-prop-current="" data-testid="current">
          <span data-prop-lead="">{words.current}</span> <ValueView value={item.current} words={words} />
        </div>
      )}
      {item.held && (
        <div data-prop-held="" data-testid="held">
          {item.held.before} <code>{item.held.value}</code>
          {item.held.middle} <code>{item.held.tried}</code>
          {item.held.after} {reset?.inNotice && resetDrawn}
        </div>
      )}
      {keeping && (
        <button
          type="button"
          data-prop-keeping=""
          onClick={() => onSelect(keeping.select)}
          // Over, not Enter, as every row of the panel; focus outlines the same.
          onMouseOver={() => onHover(keeping.ids)}
          onMouseLeave={() => onHover([])}
          onFocus={() => onHover(keeping.ids)}
          onBlur={() => onHover([])}
        >
          {keeping.text}
        </button>
      )}
    </Row>
  );
}

/**
 * A closed set of options as chips: the value that shows now chosen, the app's own value in
 * a dashed ring under an Override, the design system's default with a dot after it, each
 * with its count at a scope; a field for label text; or why neither.
 */
function ControlView({
  control,
  name,
  label,
  app,
  words,
  onSet,
  onText,
  oneLine,
}: {
  control: Control;
  /** The prop's name, as the row shows it: the control's name. */
  name: string;
  /** Its label, when that isn't its name: the field's description. */
  label: string;
  app: string | null;
  words: InspectorWords;
  onSet: PropRowProps["onSet"];
  onText: PropRowProps["onText"];
  oneLine: PropRowProps["oneLine"];
}) {
  if (control.kind === "refused") {
    return (
      <div data-prop-refusal="" data-testid={control.refusal}>
        <LockIcon size={12} />
        {control.text}
      </div>
    );
  }
  const { write } = control;
  if (control.kind === "text") return <TextField name={name} label={label} value={control.value} oneLine={oneLine} set={(text) => onText(write, text)} />;
  // Chips take string values: each option by its type and value, which tells `1` from `"1"`.
  const keyOf = (value: unknown) => `${typeof value}:${String(value)}`;
  const checked = control.options.find((option) => option.pressed);
  return (
    <ChipGroup
      label={name}
      value={checked ? keyOf(checked.value) : null}
      onChoose={(key) => {
        const option = control.options.find((candidate) => keyOf(candidate.value) === key);
        if (option) onSet(write, option.value);
      }}
    >
      {control.options.map((option) => {
        const isApp = option.label === app && !option.pressed;
        const notes = [isApp && words.appValue, option.isDefault && words.designDefault, option.mixed && words.onSome].filter(Boolean).join("; ");
        return (
          <Chip
            key={keyOf(option.value)}
            value={keyOf(option.value)}
            appValue={isApp}
            isDefault={option.isDefault}
            mixed={option.mixed}
            count={option.count}
            description={notes || undefined}
            // The exact value and its marks for a pointer; the chip wraps the value in full.
            title={notes ? `${option.label}: ${notes}` : option.label}
            data-option={option.label}
          >
            {bare(option.label)}
          </Chip>
        );
      })}
    </ChipGroup>
  );
}

/**
 * Label text: one line, no length limit, applied while typing, and it may be left empty.
 * It wraps and grows to its text rather than scrolling. Named by the prop's name, as the row
 * shows it (`children`), and described by its label (`Text`), both said and not shown.
 */
function TextField({ name, label, value, oneLine, set }: { name: string; label: string; value: string; oneLine?(text: string): string; set(next: string): void }) {
  // The Toolbar redraws once a frame, so the field keeps its own text while it has focus,
  // with the value that text was typed over.
  const [draft, setDraft] = useState<{ text: string; from: string } | null>(null);
  // Something else moved the value (a reset, another scope): drop the draft.
  const stale = draft !== null && value !== draft.from && value !== draft.text;
  if (stale) setDraft(null);
  const text = draft === null || stale ? value : draft.text;
  return (
    <Field
      label={name}
      labelHidden
      hint={label === name ? undefined : label}
      hintHidden
      multiline
      value={text}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.preventDefault();
      }}
      onValueChange={(typed) => {
        // The field shows what is written: a pasted line break is a space here as well.
        const next = oneLine ? oneLine(typed) : typed;
        setDraft({ text: next, from: value });
        set(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
