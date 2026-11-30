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

/** The wordmark, as the header draws it (Paper, "Redraw · Inspector as property rows"). In `currentColor`. Outside the rule: it goes in slice 3.2, for the header's `MagnifierIcon` tile. */
export const Wordmark = () => (
  <svg data-wordmark="" width="54" height="23.34" viewBox="261 112.828 54 23.344" fill="currentColor" role="img" aria-label="Loupe" focusable="false">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M299.142 122.052C299.845 122.052 300.491 122.173 301.077 122.415 301.668 122.657 302.175 122.997 302.597 123.437 303.02 123.877 303.348 124.404 303.583 125.02 303.822 125.63 303.942 126.305 303.942 127.047 303.942 127.822 303.817 128.523 303.569 129.149 303.32 129.77 302.975 130.303 302.534 130.748 302.098 131.188 301.577 131.529 300.971 131.77 300.371 132.007 299.719 132.125 299.015 132.125 298.715 132.125 298.417 132.103 298.121 132.059 297.83 132.015 297.549 131.954 297.276 131.877 297.009 131.801 296.756 131.71 296.516 131.606 296.282 131.496 296.073 131.377 295.89 131.251V135.925H293.807V122.225H295.89V123.14C296.073 122.992 296.289 122.852 296.537 122.72 296.786 122.588 297.054 122.473 297.34 122.374 297.626 122.275 297.922 122.198 298.227 122.143 298.532 122.082 298.837 122.052 299.142 122.052ZM298.874 124.187C298.593 124.187 298.311 124.22 298.03 124.286 297.748 124.346 297.476 124.434 297.213 124.55 296.955 124.665 296.711 124.805 296.481 124.97 296.256 125.135 296.059 125.319 295.89 125.522V128.894C296.101 129.091 296.324 129.259 296.559 129.397 296.793 129.534 297.032 129.646 297.276 129.734 297.52 129.822 297.767 129.888 298.015 129.932 298.264 129.971 298.506 129.99 298.74 129.99 299.219 129.99 299.644 129.916 300.014 129.767 300.39 129.614 300.704 129.405 300.957 129.141 301.216 128.877 301.413 128.567 301.549 128.209 301.685 127.852 301.753 127.465 301.753 127.047 301.753 126.657 301.685 126.289 301.549 125.943 301.417 125.597 301.225 125.294 300.971 125.036 300.723 124.772 300.42 124.566 300.064 124.418 299.712 124.264 299.315 124.187 298.874 124.187Z"
    />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M268.122 113C269.283 113 270.214 113.347 270.905 114.047 271.616 114.732 271.966 115.701 271.966 116.94 271.966 118.088 271.717 119.141 271.218 120.097 270.739 121.034 270.072 121.855 269.216 122.56 268.377 123.252 267.433 123.799 266.385 124.202V127.672C266.385 128.532 266.569 129.209 266.928 129.712 267.3 130.188 267.878 130.433 268.683 130.433 269.353 130.433 269.934 130.247 270.428 129.876 270.822 129.578 271.092 129.097 271.227 128.418 271.165 128.159 271.13 127.895 271.125 127.631L271.125 127.578V126.41C271.125 124.165 273.363 121.96 275.642 121.96H276.827L276.881 121.96C279.141 121.994 281.344 124.182 281.344 126.41V127.578L281.343 127.631C281.309 129.84 279.123 131.994 276.881 132.028L276.827 132.028H275.642L275.588 132.028C274.374 132.009 273.176 131.369 272.327 130.435 271.97 131.051 271.479 131.527 270.855 131.862L270.856 131.862C270.208 132.221 269.393 132.398 268.418 132.398 267.599 132.398 266.839 132.256 266.138 131.972L266.137 131.972 266.136 131.971C265.429 131.667 264.853 131.174 264.411 130.497L264.411 130.496 264.41 130.495C263.984 129.812 263.776 128.895 263.776 127.751V124.92C263.378 125.045 262.965 125.164 262.535 125.275 262.062 125.397 261.588 125.511 261.114 125.616L261 125.641V123.909L261.072 123.892C261.582 123.77 262.063 123.648 262.514 123.526 262.943 123.394 263.364 123.27 263.776 123.153V116.966C263.776 116.239 263.916 115.58 264.198 114.99L264.199 114.989 264.199 114.989C264.503 114.378 264.969 113.894 265.595 113.536L265.596 113.535 265.657 113.502C266.297 113.165 267.121 113 268.122 113ZM275.642 124.084C275.195 124.084 274.588 124.319 274.054 124.845 273.52 125.371 273.281 125.97 273.281 126.41V127.578C273.281 128.018 273.52 128.617 274.054 129.143 274.588 129.669 275.195 129.904 275.642 129.904H276.827C277.274 129.904 277.881 129.669 278.415 129.143 278.949 128.617 279.188 128.018 279.188 127.578V126.41C279.188 125.97 278.949 125.371 278.415 124.845 277.881 124.319 277.274 124.084 276.827 124.084H275.642ZM268.122 114.703C267.392 114.703 266.942 114.923 266.729 115.333L266.729 115.334 266.728 115.335C266.502 115.753 266.385 116.312 266.385 117.019V122.315C267.487 121.771 268.324 121.07 268.901 120.214 269.499 119.323 269.8 118.26 269.8 117.019 269.8 116.224 269.654 115.645 269.375 115.267 269.101 114.894 268.689 114.703 268.122 114.703Z"
    />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M309.858 122.052C310.651 122.052 311.364 122.192 311.997 122.473 312.635 122.747 313.175 123.126 313.616 123.61 314.062 124.094 314.402 124.662 314.637 125.316 314.876 125.97 314.996 126.671 314.996 127.418 314.996 127.512 314.993 127.613 314.989 127.723 314.989 127.828 314.984 127.924 314.975 128.012H307.12C307.209 128.303 307.352 128.569 307.549 128.811 307.751 129.053 308.002 129.262 308.302 129.438 308.603 129.614 308.95 129.751 309.344 129.85 309.738 129.943 310.175 129.99 310.653 129.99 311.132 129.99 311.608 129.932 312.082 129.817 312.556 129.696 313.009 129.545 313.44 129.363L314.144 131.226C313.872 131.375 313.595 131.507 313.314 131.622 313.037 131.732 312.746 131.825 312.441 131.902 312.14 131.974 311.824 132.029 311.491 132.067 311.162 132.106 310.815 132.125 310.449 132.125 309.515 132.125 308.696 131.993 307.993 131.729 307.289 131.465 306.7 131.105 306.226 130.649 305.752 130.193 305.396 129.657 305.156 129.042 304.917 128.427 304.797 127.764 304.797 127.056 304.797 126.396 304.912 125.767 305.142 125.168 305.372 124.563 305.703 124.03 306.135 123.569 306.566 123.107 307.094 122.739 307.718 122.464 308.347 122.19 309.06 122.052 309.858 122.052ZM310.013 124.187C309.619 124.187 309.26 124.239 308.936 124.344 308.612 124.448 308.328 124.588 308.084 124.764 307.84 124.94 307.636 125.143 307.472 125.374 307.312 125.605 307.195 125.849 307.12 126.108H312.786C312.711 125.838 312.593 125.588 312.434 125.357 312.279 125.121 312.084 124.918 311.85 124.748 311.615 124.572 311.343 124.434 311.033 124.336 310.723 124.237 310.383 124.187 310.013 124.187Z"
    />
    <path d="M284.639 126.965C284.639 127.416 284.681 127.828 284.765 128.202 284.85 128.57 284.993 128.886 285.195 129.15 285.401 129.413 285.673 129.619 286.011 129.768 286.354 129.911 286.778 129.982 287.285 129.982 287.524 129.982 287.766 129.952 288.01 129.891 288.259 129.831 288.496 129.748 288.721 129.644 288.946 129.534 289.155 129.405 289.347 129.257 289.544 129.108 289.713 128.946 289.854 128.77V122.217H291.937V131.952H289.854V131.12C289.343 131.477 288.829 131.732 288.313 131.886 287.797 132.04 287.306 132.117 286.842 132.117 286.082 132.117 285.429 132.01 284.885 131.795 284.346 131.581 283.902 131.271 283.555 130.864 283.212 130.452 282.961 129.949 282.802 129.356 282.642 128.757 282.563 128.075 282.563 127.311V122.217H284.639V126.965Z" />
  </svg>
);

/** The tree's elbow, from a parent to the component inside it. Outside the rule: it goes in slice 3.17, for elbows drawn in CSS. */
export const ElbowIcon = () => (
  <svg className="icon" data-icon="" width="13" height="14" viewBox="0 0 13 14" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M1 0V8a4 4 0 0 0 4 4H12" />
  </svg>
);
