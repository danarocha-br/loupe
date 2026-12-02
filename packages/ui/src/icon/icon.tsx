// Icon (ADR 0003): the Toolbar's glyphs, redrawn from Paper's two pages ("Light" and "Dark
// direction · Every flow") to one rule: a 16 viewBox, a 1.5 stroke that never scales,
// round caps and joins, in `currentColor`, so each takes its colour from what it sits in, in
// light, dark and forced colours. Drawn at 12, 14, 16 or 18, through `size()`, so a glyph
// grows with the reader's text size and its stroke stays 1.5.
//
// Always decoration: hidden from assistive technology, the words beside it say what it means.
// Each is named for what it draws, never for a Loupe word (the lookups that need one, a prop's
// glyph, live in the patterns). A primitive so that patterns, which import only `@loupe/ui`,
// can draw them. See icon.md.

import type { ReactNode, SVGProps } from "react";

/** The four steps a glyph is drawn at, in px at the browser's default text size. */
export type IconSize = 12 | 14 | 16 | 18;

export type IconProps = {
  /** Its step, 16 unless the call site says another. */
  size?: IconSize;
};

/** The one drawing rule every glyph shares. Internal: a call site names a glyph, never draws one. */
function Icon({ size = 16, chevron, children }: IconProps & { chevron?: ChevronDirection; children: ReactNode }) {
  return (
    <svg
      className="icon"
      data-icon=""
      data-size={size}
      data-chevron={chevron}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

// Every shape keeps its 1.5 at any step: `vector-effect` isn't inherited, so each shape says it.
const STROKE = "non-scaling-stroke";
type Shape<T> = Omit<SVGProps<T>, "vectorEffect" | "strokeWidth" | "stroke">;
const Path = (props: Shape<SVGPathElement>) => <path vectorEffect={STROKE} {...props} />;
const Rect = (props: Shape<SVGRectElement>) => <rect vectorEffect={STROKE} {...props} />;
const Circle = (props: Shape<SVGCircleElement>) => <circle vectorEffect={STROKE} {...props} />;
/** A fill inside a drawing (◐'s half, a tag's hole, a knob): part of the glyph, never an "on" twin. */
const FILL = { fill: "currentColor", stroke: "none" } as const;
/** The one dash, 2 on and 2 off as drawn: butt caps, so a round cap doesn't close the gap. */
const DASH = { strokeDasharray: "2 2", strokeLinecap: "butt" } as const;

/** Paper's almond and pupil, shared by the eye and the eye struck through. */
const EYE = (
  <>
    <Path d="M1.5 8s2.5-4.5 6.5-4.5 6.5 4.5 6.5 4.5-2.5 4.5-6.5 4.5S1.5 8 1.5 8z" />
    <Circle cx="8" cy="8" r="2" />
  </>
);

/** A page with its corner folded, shared by the file and the file with lines. */
const FILE = <Path d="M3.5 2h5.5l3.5 3.5V14h-9zM9 2v3.5h3.5" />;

/** A rounded square, shared by the glyphs drawn inside one. */
const SQUARE = <Rect x="2.5" y="2.5" width="11" height="11" rx="2" />;

/** The pointer, tip at the top left: Paper's start-tile arrow, on the 16 grid. */
export const PointerIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M3.68 4.45l2.36 7.75c.16.52.85.55 1.04.05l1.27-2.93c.09-.24.3-.43.55-.48l3.23-.76c.52-.12.54-.86.06-1.05L4.37 3.76c-.48-.2-.83.24-.69.69z" />
  </Icon>
);

/** A square, open at one corner, with the pointer in it. */
export const PointerBoxIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M12 7V5a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v4a3 3 0 0 0 3 3h2" />
    <Path d="M8.4 8.9l1.46 4.8c.1.32.53.34.64.03l.79-1.82c.06-.15.19-.27.34-.3l2-.47c.32-.07.33-.53.04-.65l-4.85-2.03c-.3-.12-.51.15-.43.43z" />
  </Icon>
);

/** An eye. */
export const EyeIcon = ({ size }: IconProps) => <Icon size={size}>{EYE}</Icon>;

/** The eye, struck through from its top left. */
export const EyeOffIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    {EYE}
    <Path d="M2.5 2.5l11 11" />
  </Icon>
);

/** A window, its right pane filled. */
export const PaneIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="2" y="3.5" width="12" height="9" rx="2.5" />
    <Rect x="8.5" y="5.5" width="3.5" height="5" rx="1" {...FILL} />
  </Icon>
);

/** A cross. */
export const CloseIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M4 4l8 8M12 4l-8 8" />
  </Icon>
);

/** A magnifier: a ring and its handle. */
export const MagnifierIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Circle cx="7" cy="7" r="4.5" />
    <Path d="M10.25 10.25l3.25 3.25" />
  </Icon>
);

export type ChevronDirection = "right" | "down" | "left" | "up";

const CHEVRONS: Record<ChevronDirection, string> = {
  right: "M6 4l4 4-4 4",
  down: "M4 6l4 4 4-4",
  left: "M10 4L6 8l4 4",
  up: "M4 10l4-4 4 4",
};

/** A chevron, pointing right unless it says otherwise. A Fold turns it by its CSS, `[data-chevron]`. */
export const ChevronIcon = ({ size, direction = "right" }: IconProps & { direction?: ChevronDirection }) => (
  <Icon size={size} chevron={direction}>
    <Path d={CHEVRONS[direction]} />
  </Icon>
);

/** A ring, its right half filled. */
export const HalfCircleIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Circle cx="8" cy="8" r="5.5" />
    <Path d="M8 2.5a5.5 5.5 0 0 1 0 11z" {...FILL} />
  </Icon>
);

/** An arc turning back on itself, its head at the top left. */
export const ResetIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M2.5 8a5.5 5.5 0 1 0 1.79-4.05" />
    <Path d="M2.5 2.75v3h3" />
  </Icon>
);

/** Two rounded squares, one over the other. */
export const CopyIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="5.5" y="5.5" width="8" height="8" rx="2" />
    <Path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
  </Icon>
);

/** A tick. */
export const CheckIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M3 8.25l3.25 3.25L13 4.5" />
  </Icon>
);

/** A padlock. */
export const LockIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
    <Path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </Icon>
);

/** A page, its corner folded. */
export const FileIcon = ({ size }: IconProps) => <Icon size={size}>{FILE}</Icon>;

/** A page with two lines of text. */
export const FileLinesIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    {FILE}
    <Path d="M6 8.5h4M6 11h2.5" />
  </Icon>
);

/** Three layers: a diamond over two chevrons. */
export const LayersIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M8 2l6 3-6 3-6-3z" />
    <Path d="M2 8l6 3 6-3M2 11l6 3 6-3" />
  </Icon>
);

/** A layer over one that is missing, dashed. */
export const LayersDashedIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M8 3.5l6 3-6 3-6-3z" />
    <Path d="M2 9.5l6 3 6-3" {...DASH} />
  </Icon>
);

/** Arrows out to two corners. Drawn for 12: one line, two heads. */
export const ArrowsOutIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5l-11 11" />
  </Icon>
);

/** Arrows in from two corners. Drawn for 12: the heads apart, so they read at that step. */
export const ArrowsInIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M9.5 3v3.5H13M6.5 13V9.5H3M13.5 2.5l-4 4M2.5 13.5l4-4" />
  </Icon>
);

/** A triangle with a bar and a dot. */
export const WarningIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M8 2l6.25 11.5H1.75z" />
    <Path d="M8 6v2.75M8 11h.01" />
  </Icon>
);

/** Three bars, stacked. */
export const RowsIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="2.5" y="3" width="11" height="2" rx="1" />
    <Rect x="2.5" y="7" width="11" height="2" rx="1" />
    <Rect x="2.5" y="11" width="11" height="2" rx="1" />
  </Icon>
);

/** Two racks, a light on each. */
export const ServerIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="2.5" y="2.5" width="11" height="4.5" rx="1.5" />
    <Rect x="2.5" y="9" width="11" height="4.5" rx="1.5" />
    <Path d="M5 4.75h.01M5 11.25h.01" />
  </Icon>
);

/** A card with two lines, struck through. */
export const CardOffIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="2.5" y="3.5" width="11" height="9" rx="2" />
    <Path d="M5.5 6.75h5M5.5 9.25h3" />
    <Path d="M2.5 2.5l11 11" />
  </Icon>
);

/** Two bars in a ring. */
export const PauseIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Circle cx="8" cy="8" r="5.5" />
    <Path d="M6.5 6v4M9.5 6v4" />
  </Icon>
);

/** A head and shoulders. */
export const PersonIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Circle cx="8" cy="5.25" r="2.5" />
    <Path d="M3 13.25c.8-2.4 2.6-3.5 5-3.5s4.2 1.1 5 3.5" />
  </Icon>
);

/** A flag on its pole. */
export const FlagIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M4 13.5v-11h8l-2 3 2 3H4" />
  </Icon>
);

/** A tag, its hole filled. */
export const TagIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M2.5 8.5v-5a1 1 0 0 1 1-1h5L14 8l-6 6z" />
    <Circle cx="5.5" cy="5.5" r="1" {...FILL} />
  </Icon>
);

/** A pill with its knob at the start. */
export const ToggleIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="2" y="4.5" width="12" height="7" rx="3.5" />
    <Circle cx="5.5" cy="8" r="1.75" {...FILL} />
  </Icon>
);

/** A clock face, its hands at a quarter past. */
export const ClockIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Circle cx="8" cy="8" r="5.5" />
    <Path d="M8 5v3l2 1.25" />
  </Icon>
);

/** A window over another, the one behind dashed. */
export const WindowsIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="2" y="6" width="8.5" height="7.5" rx="1.5" />
    <Path d="M5.5 6V4A1.5 1.5 0 0 1 7 2.5h5.5A1.5 1.5 0 0 1 14 4v5a1.5 1.5 0 0 1-1.5 1.5h-2" {...DASH} />
  </Icon>
);

/** A T. */
export const TypeIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M3.5 3.5h9M8 3.5v9" />
  </Icon>
);

/** A square with an arrow out to its corner. */
export const ResizeIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    {SQUARE}
    <Path d="M6 10l4-4M7.5 6H10v2.5" />
  </Icon>
);

/** A ring, struck through. */
export const CircleSlashIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Circle cx="8" cy="8" r="5.5" />
    <Path d="M4.1 4.1l7.8 7.8" />
  </Icon>
);

/** Four corner brackets round a ring. */
export const FocusIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M2.5 6V4A1.5 1.5 0 0 1 4 2.5h2M10 2.5h2A1.5 1.5 0 0 1 13.5 4v2M13.5 10v2a1.5 1.5 0 0 1-1.5 1.5h-2M6 13.5H4A1.5 1.5 0 0 1 2.5 12v-2" />
    <Circle cx="8" cy="8" r="1.75" />
  </Icon>
);

/** A square with three lines. */
export const StateIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    {SQUARE}
    <Path d="M5.5 5.75h5M5.5 8h5M5.5 10.25h3" />
  </Icon>
);

/** Two bars against an edge. */
export const AlignIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M13.5 2.5v11" />
    <Rect x="3" y="4" width="8" height="3" rx="1" />
    <Rect x="6" y="9" width="5" height="3" rx="1" />
  </Icon>
);

/** A square, a band across its foot. */
export const SideIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    {SQUARE}
    <Path d="M2.5 10h11" />
  </Icon>
);

/** A square within a square. */
export const LayerIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Rect x="2" y="2" width="12" height="12" rx="2" />
    <Rect x="5" y="5" width="6" height="6" rx="1" />
  </Icon>
);

/** A drop. */
export const DropIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M8 2.5s4 4.25 4 7a4 4 0 0 1-8 0c0-2.75 4-7 4-7z" />
  </Icon>
);

/** A pair of braces. */
export const BracesIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M6 2.5c-1.25 0-2 .75-2 2V6c0 1-.6 2-1.5 2 .9 0 1.5 1 1.5 2v1.5c0 1.25.75 2 2 2M10 2.5c1.25 0 2 .75 2 2V6c0 1 .6 2 1.5 2-.9 0-1.5 1-1.5 2v1.5c0 1.25-.75 2-2 2" />
  </Icon>
);

/** Two sliders, their knobs apart. */
export const SlidersIcon = ({ size }: IconProps) => (
  <Icon size={size}>
    <Path d="M2.5 5h6M12.5 5h1M2.5 11h1M7.5 11h6" />
    <Circle cx="10.5" cy="5" r="2" />
    <Circle cx="5.5" cy="11" r="2" />
  </Icon>
);

/** The tree's elbow, from a parent to the component inside it. Outside the rule, until the tree's elbows are drawn in CSS. */
export const ElbowIcon = () => (
  <svg className="icon" data-icon="" width="13" height="14" viewBox="0 0 13 14" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M1 0V8a4 4 0 0 0 4 4H12" />
  </svg>
);
