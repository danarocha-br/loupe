// Outlines on the page (2026-11-20, after the designer's reference: an element
// picker's plain outlines in place of the revision clouds, so the page reads clean).
// The selected Instance gets a solid outline with thin corner marks just outside it, tagged with its
// component and size ("Button 32 × 32") on the blue chip that named it while picking; at a
// group or page scope every other Instance it reaches is dashed, with corners of its own
// (2026-12-17), and one left out is dotted. The boxes are read again when
// the page signal says one may have moved (`page-signal.ts`): a resize, a new version,
// every frame of a menu's or a dialog's animation, and a scroll once it has settled,
// never on a still page. While a scroll runs, the marks move with it: read once as it
// starts, they are shifted by how far their scroller has gone (a `translate` on each,
// no render), and the pick tag is placed again from the shifted outline. Where one
// can't follow it (in a fixed or sticky box, apart from the others, the scroller
// itself, or in a scaled or rotated scroller), they are read on every frame of it, as
// on an animation's; and once more where a size tag would change sides. Followed, what
// covers an Instance (`inView`) is looked for as the scroll starts and again once it
// settles, not on each frame.
//
// A change lands, then steps back: when a value changes, every Instance it reaches
// is outlined for a moment (`LINGER`), and then its outline fades, the selection's
// too, so the page shows the change as it will ship. Selecting an Instance a change
// reaches, or pointing at the change or the Instance in the panel, outlines it again.
// The numbers stay in the panel and the Proposal.
//
// What the pointer is on is drawn as the workbench's inspect view draws a part: a thin
// line on its own edge. A row of the panel outlines the Instances it names. While a select
// tool is armed, the Instance under the pointer is outlined, named on a chip and measured
// on a pill, and in Select multiple every Instance a click would select is outlined with it.
// The selected Instance keeps its outline meanwhile, without its tag while picking; the
// others its scope reaches step aside.
//
// Hide marks (2026-11-20) takes off what stays on the page, the selection's
// outlines and the changes', even before they fade; what follows the pointer, a
// pick's preview or a hovered row's outline, still shows.

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LoupeDebug } from "../runtime/debug.js";
import { pageWidth } from "./dock.js";
import { type Member, OUTLINE_WORDS, sameMembers } from "./panel-view/index.js";
import { inView, type PageSignal } from "./page-signal.js";
import { type Hovered, NOT_PICKING, type PickPreview, pickPreview, type SelectMode, useHovered } from "./picker.js";
import { ChangeOutline, type OutlineKind, PageOutline, PickSize, PickTag } from "@loupe/patterns";
import { HOST_ATTRIBUTE } from "./styles.js";
import { useToolbar } from "./toolbar-store.js";

type Tag = Pick<PickPreview, "name" | "detail">;
type Target = { id: string; label: string | null; kind: OutlineKind; tag: Tag | null };
type Box = { top: number; left: number; width: number; height: number };
type Ring = Box & { key: string; id: string; label: string | null; kind: OutlineKind; tag: Tag | null; node: Element };
/** An Instance a change reaches, where it shows. */
type Mark = Box & { key: string; id: string; text: string; node: Element };

/** How long a change's outlines stay after it lands, before they fade. Tests shorten it. */
export const LINGER = { ms: 2000 };

/** How far an outline stands off its Instance's box; what the pointer is on is outlined on the box itself. */
const RING_GAP = 3;
/** Under this far from the top of the window, the selection's tag goes under its outline: its 20px, the corners 3.5px outside the outline and the 2px it keeps off them, and 2px spare. */
const TAG_ROOM = 28;
/** How far the selection's corner marks stand outside its outline, which its tag lines up with. */
const CORNER_OUT = 3.5;
/** The pick tag's and its size's distance from their ring, and from the edges of the page it stays inside. */
const TAG_GAP = 4;
const TAG_EDGE = 6;
/** The tag is 11px sans: about this wide a character, plus its padding and the gap between its name and its size. */
const LABEL_CHAR = 6.2;
const LABEL_PAD = 18;

/** "32 × 32": the selected Instance's rendered size, in panel-view's words; its name stands before it in the tag. */
export function labelSize(ring: Box): string {
  return OUTLINE_WORDS.size(Math.round(ring.width), Math.round(ring.height));
}

/**
 * The selection's tag sits where the pick tag stood as it was picked, over the outline's top left corner;
 * under it near the window's top, and ending at the outline's right where starting at its left
 * would run it off the page's right edge (a small Instance at the page's right, or beside the docked panel).
 */
export function labelPlace(ring: Box & { label: string | null }, pageWidth: number): { below: boolean; end: boolean } {
  const width = ((ring.label ?? "").length + labelSize(ring).length) * LABEL_CHAR + LABEL_PAD;
  return { below: ring.top - RING_GAP < TAG_ROOM, end: ring.left - RING_GAP - CORNER_OUT + width > pageWidth - TAG_EDGE };
}

/**
 * Where the pick tag goes for a ring, as the browser's element picker places
 * its tag: on the ring's top left; below the ring when there is no room above;
 * inside its top when there is none below either (a box taller than the page);
 * slid sideways to stay on the page.
 */
export function tagPlace(ring: Box, tag: { width: number; height: number }, page: { width: number; height: number }) {
  let top = ring.top - TAG_GAP - tag.height;
  if (top < TAG_EDGE) {
    const below = ring.top + ring.height + TAG_GAP;
    top = below + tag.height <= page.height - TAG_EDGE ? below : Math.max(TAG_EDGE, ring.top + TAG_GAP);
  }
  const left = Math.max(TAG_EDGE, Math.min(ring.left, page.width - TAG_EDGE - tag.width));
  return { top, left };
}

/**
 * Where the size of the Instance under the pointer goes: centred under its ring; over it
 * when there is no room under; inside its foot when there is none over either. Slid
 * sideways to stay on the page, and past the chip's right or left side where the two would meet.
 */
export function sizePlace(ring: Box, size: { width: number; height: number }, page: { width: number; height: number }, chip: Box) {
  const inside = Math.min(ring.top + ring.height - TAG_GAP, page.height - TAG_EDGE) - size.height;
  const slid = (left: number) => Math.max(TAG_EDGE, Math.min(left, page.width - TAG_EDGE - size.width));
  const centred = slid(ring.left + (ring.width - size.width) / 2);
  const meets = (top: number, left: number) =>
    top < chip.top + chip.height + TAG_GAP && chip.top < top + size.height + TAG_GAP && left < chip.left + chip.width + TAG_GAP && chip.left < left + size.width + TAG_GAP;
  for (const top of [ring.top + ring.height + TAG_GAP, ring.top - TAG_GAP - size.height, inside]) {
    if (top < TAG_EDGE || top + size.height > page.height - TAG_EDGE) continue;
    for (const left of [centred, slid(chip.left + chip.width + TAG_GAP), slid(chip.left - TAG_GAP - size.width)]) if (!meets(top, left)) return { top, left };
  }
  return { top: inside, left: centred };
}

/** Where an outline goes: the Instance's box, stood off it; what the pointer is on, the box itself. */
const outline = ({ top, left, width, height }: Box, kind?: OutlineKind): Box => {
  const gap = kind === "hover" || kind === "pick" ? 0 : RING_GAP;
  return { top: top - gap, left: left - gap, width: width + gap * 2, height: height + gap * 2 };
};

type Size = { width: number; height: number };
const NO_SIZE: Size = { width: 0, height: 0 };

/** Where the pick tag and the size go for the ring they name, from their own sizes. */
function tagPlaces(ring: Ring, tag: Size, size: Size) {
  const box = outline(ring, ring.kind);
  const room = pageRoom();
  const chip = tagPlace(box, tag, room);
  return { tag: chip, size: sizePlace(box, size, room, { ...chip, ...tag }) };
}

/** Moves a tag by a scroll, from where it was rendered to where it goes now. */
function nudge(tag: HTMLElement | null, place: { top: number; left: number } | null) {
  if (!tag) return;
  const dx = place === null ? 0 : place.left - Number.parseFloat(tag.style.left);
  const dy = place === null ? 0 : place.top - Number.parseFloat(tag.style.top);
  tag.style.translate = dx === 0 && dy === 0 ? "" : `${dx}px ${dy}px`;
}

/** A tag's size as it is drawn now, the same object while it stays. */
const readSize = (tag: HTMLElement | null, previous: Size): Size =>
  !tag || (previous.width === tag.offsetWidth && previous.height === tag.offsetHeight) ? previous : { width: tag.offsetWidth, height: tag.offsetHeight };

/** The page the pick tag stays inside: the window, less the docked panel's column. */
const pageRoom = () => ({ width: pageWidth() || window.innerWidth, height: window.innerHeight });

/** The changes' outlines drawn of those read: where the selection or the pointer outlines an Instance, its change needs none of its own. */
function unringed(rings: readonly Ring[], pins: readonly Mark[]): Mark[] {
  const outlined = new Set(rings.map((ring) => ring.id));
  return pins.filter((pin) => !outlined.has(pin.id));
}

/** An element's parent as it is laid out: across a slot, and out of a shadow root to its host. */
function flatParent(element: Element): Element | null {
  return element.assignedSlot ?? element.parentElement ?? ((element.getRootNode() as Partial<ShadowRoot>).host ?? null);
}

/** Whether a node is in what a scroller scrolls: inside it, through shadow roots too; the scroller itself isn't. */
export function scrolledBy(node: Element, scroller: Element): boolean {
  for (let at = flatParent(node); at !== null; at = flatParent(at)) if (at === scroller) return true;
  return false;
}

/**
 * Whether a node moves exactly as far as its scroller scrolls: no fixed or sticky box
 * between them, and, in a scroller other than the page's, no absolute one, whose
 * containing block can be outside it.
 */
function scrollsWith(node: Element, scroller: Element, page: boolean): boolean {
  for (let at: Element | null = node; at !== null && at !== scroller; at = flatParent(at)) {
    const { position } = getComputedStyle(at);
    if (position === "fixed" || position === "sticky" || (!page && position === "absolute")) return false;
  }
  return true;
}

const unset = (value: string | undefined) => !value || value === "none";
/**
 * Whether a scroller's offsets are the window's pixels: no scale, rotation or zoom on
 * it or around it, so a box it scrolls moves as far, on the same axis, as its offset.
 */
function inWindowPixels(scroller: Element): boolean {
  for (let at: Element | null = scroller; at !== null; at = flatParent(at)) {
    const style = getComputedStyle(at) as CSSStyleDeclaration & { zoom?: string };
    const transform = style.transform;
    if (!unset(transform) && !/^matrix\(1, 0, 0, 1, [^,]+, [^,]+\)$/.test(transform)) return false;
    if (!unset(style.scale) || !unset(style.rotate)) return false;
    if (style.zoom && style.zoom !== "1" && style.zoom !== "normal") return false;
  }
  return true;
}

/** How a scroll moves the marks, from the offset its scroller had when they were read: all with it, or none. */
type Follow = { scroller: Element; left: number; top: number; moves: boolean };

const sameBoxes = <T extends { key: string; top: number; left: number }>(a: T[], b: T[]) =>
  a.length === b.length &&
  a.every((item, i) => {
    const other = b[i] as T & Partial<Box>;
    const box = item as T & Partial<Box>;
    return item.key === other.key && item.top === other.top && item.left === other.left && box.width === other.width && box.height === other.height;
  });

/**
 * The Instances whose change has just landed: for `LINGER` after a value that
 * reaches one changes (its stamp moves), or after it is selected.
 */
function useLanded(marks: readonly { id: string; stamp: string }[], selection: readonly string[]): ReadonlySet<string> {
  const latest = useRef({ marks, selection });
  latest.current = { marks, selection };
  const stampsKey = marks.map((mark) => `${mark.id}\n${mark.stamp}`).join("\n\n");
  const selectionKey = selection.join("\n");
  const seen = useRef(new Map<string, string>());
  const until = useRef(new Map<string, number>());
  const lastSelection = useRef<string | null>(null);
  const [landed, setLanded] = useState<ReadonlySet<string>>(() => new Set());
  // Before the frame is painted, so a change never shows a frame without its outline.
  useLayoutEffect(() => {
    const now = Date.now();
    const stamps = new Map(latest.current.marks.map((mark) => [mark.id, mark.stamp]));
    for (const [id, stamp] of stamps) if (seen.current.get(id) !== stamp) until.current.set(id, now + LINGER.ms);
    if (lastSelection.current !== selectionKey) {
      lastSelection.current = selectionKey;
      for (const id of latest.current.selection) if (stamps.has(id)) until.current.set(id, now + LINGER.ms);
    }
    seen.current = stamps;
    for (const id of [...until.current.keys()]) if (!stamps.has(id)) until.current.delete(id);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const at = Date.now();
      const next = new Set<string>();
      let soonest = Number.POSITIVE_INFINITY;
      for (const [id, end] of until.current) {
        if (end <= at) continue;
        next.add(id);
        soonest = Math.min(soonest, end);
      }
      setLanded((previous) => (sameMembers(previous, next) ? previous : next));
      if (soonest !== Number.POSITIVE_INFINITY) timer = setTimeout(update, soonest - at);
    };
    update();
    return () => clearTimeout(timer);
  }, [stampsKey, selectionKey]);
  return landed;
}

export function Highlight({
  debug,
  signal,
  version,
  selected,
  selectedLabel,
  members,
  marks,
  pick,
}: {
  debug: LoupeDebug;
  /** The page signal: boxes by id, and when to read them again. */
  signal: PageSignal;
  version: number;
  selected: string | null;
  selectedLabel: string | null;
  /** At a group or page scope, every Instance it reaches; null at This instance. */
  members: readonly Member[] | null;
  /** Per Instance a change reaches, its numbers and the stamp of what its changes set. */
  marks: readonly { id: string; keys: readonly number[]; stamp: string }[];
  /** While a select tool is armed: the Instance under the pointer, and the tool. */
  pick: { hovered: Hovered; mode: SelectMode } | null;
}) {
  // From the Toolbar's store: the Instances a row of the panel names while the pointer is
  // on it, and Hide marks (no outline for the selection or the changes until it is off).
  const hovered = useToolbar((state) => state.hovered);
  const marksHidden = useToolbar((state) => state.marksHidden);
  const [rings, setRings] = useState<Ring[]>([]);
  const [pins, setPins] = useState<Mark[]>([]);
  // The marks drawn on the page, which a scroll moves until they are read again.
  const drawn = useRef(new Set<HTMLElement>());
  const draw = useCallback((node: HTMLElement | null) => {
    if (node === null) return;
    drawn.current.add(node);
    return () => {
      drawn.current.delete(node);
    };
  }, []);
  // The pick tag and the size, which a scroll places again from their moved outline, and how large each is.
  const tagRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef<HTMLDivElement>(null);
  const drawnSizes = useRef({ tag: NO_SIZE, size: NO_SIZE });
  const picked = useHovered(pick?.hovered ?? NOT_PICKING);
  const mode = pick?.mode ?? "one";
  // `version` is the trigger: the call site's Instances change with the page.
  const preview = useMemo(() => (picked === null ? null : pickPreview(debug, picked, mode)), [debug, picked, mode, version]);
  const hoveredKey = hovered.join("\n");
  const membersKey = members === null ? null : members.map((member) => `${member.out ? "-" : "+"}${member.id}`).join("\n");
  const marksKey = marks.map((mark) => `${mark.id}=${mark.keys.join(",")}`).join("\n");
  const selection = useMemo(
    () => (selected === null ? [] : [selected, ...(membersKey ?? "").split("\n").filter((entry) => entry !== "").map((entry) => entry.slice(1))]),
    [selected, membersKey],
  );
  const landed = useLanded(marks, selection);
  // Measured before the frame is painted, so an outline lands with the pointer.
  useLayoutEffect(() => {
    const hoveredIds = hoveredKey.split("\n").filter((id) => id !== "");
    const scoped = membersKey === null ? null : membersKey.split("\n").filter((entry) => entry !== "");
    const target = (id: string, kind: OutlineKind, label: string | null, tag: Tag | null = null): Target => ({ id, label, kind, tag });
    const reached = (id: string, out: boolean): OutlineKind => (out ? "out" : id === selected ? "ring" : "member");
    // The selected Instance keeps its outline while the pointer is on another one, unless the marks are hidden.
    const held = marksHidden ? null : selected;
    let targets: Target[];
    if (preview !== null) {
      // Picking, over an Instance: what a click would select, beside the selected one. The tag
      // goes on the one under the pointer, which its own outline already rings if it is selected.
      const tagOf = (id: string): Tag | null => (id === preview.id ? { name: preview.name, detail: preview.detail } : null);
      targets = [
        ...(held === null ? [] : [target(held, "ring", null, tagOf(held))]),
        ...preview.members.filter((member) => member.id !== held).map((member) => target(member.id, member.out ? "out" : "pick", null, tagOf(member.id))),
      ];
    } else if (marksHidden || (scoped !== null && hoveredIds.length > 0)) {
      // A row pointed at outlines what it names, and the scope's other Instances step aside.
      targets = [
        ...(held === null ? [] : [target(held, "ring", selectedLabel)]),
        ...hoveredIds.filter((id) => id !== held).map((id) => target(id, "hover", null)),
      ];
    } else if (scoped !== null) {
      targets = scoped.map((entry) => {
        const id = entry.slice(1);
        return target(id, reached(id, entry.startsWith("-")), id === selected ? selectedLabel : null);
      });
    } else {
      targets = [
        ...(selected === null ? [] : [target(selected, "ring", selectedLabel)]),
        ...hoveredIds.filter((id) => id !== selected).map((id) => target(id, "hover", null)),
      ];
    }
    const keyed = (marksHidden ? "" : marksKey)
      .split("\n")
      .filter((entry) => entry !== "")
      .map((entry) => {
        const at = entry.lastIndexOf("=");
        const id = entry.slice(0, at);
        return { id, text: entry.slice(at + 1).split(",").join(" ") };
      });
    if (targets.length === 0 && keyed.length === 0) {
      setRings([]);
      setPins([]);
      return;
    }
    // The nodes the marks drawn were read from, the rings with a size tag and the one
    // with the pick tag, and how the scroll running moves them: null when none runs,
    // "read" when they are read on each of its frames.
    let nodes: Element[] = [];
    let labelled: Ring[] = [];
    let tagged: Ring | null = null;
    let follow: Follow | "read" | null = null;
    /** Moves every mark by the scroll, and the pick tag and the size to where they go from their moved outline. */
    const shift = (x: number, y: number) => {
      const by = x === 0 && y === 0 ? "" : `${x}px ${y}px`;
      for (const mark of drawn.current) mark.style.translate = by;
      const places = by === "" || tagged === null ? null : tagPlaces({ ...tagged, top: tagged.top + y, left: tagged.left + x }, drawnSizes.current.tag, drawnSizes.current.size);
      nudge(tagRef.current, places && places.tag);
      nudge(sizeRef.current, places && places.size);
    };
    /** Whether the selection's tag would change sides with the outline moved by the scroll. */
    const turns = (x: number, y: number) =>
      labelled.some((ring) => {
        const width = pageRoom().width;
        const was = labelPlace(ring, width);
        const now = labelPlace({ ...ring, top: ring.top + y, left: ring.left + x }, width);
        return was.below !== now.below || was.end !== now.end;
      });
    /** Reads the boxes; `now` draws them before the frame is painted, where they are, unshifted. */
    const measure = (now = false) => {
      const next = targets.flatMap((one, index): Ring[] => {
        const boxes = signal.boxes(one.id);
        // The selection's outline isn't drawn over an app's menu or dialog that covers it, unless the
        // pointer is on it, picking: then it carries the pick tag, which the pointer reaching it proves in view.
        if (one.kind !== "pick" && one.kind !== "hover" && one.tag === null && boxes[0] && !inView(boxes[0], HOST_ATTRIBUTE)) return [];
        // The label goes on the largest box, the one a designer reads as the Instance.
        return boxes.map((box, nth) => ({
          ...box,
          key: `${index}:${nth}:${one.kind}:${one.id}`,
          id: one.id,
          label: nth === 0 ? one.label : null,
          kind: one.kind,
          tag: nth === 0 ? one.tag : null,
        }));
      });
      const nextPins = keyed.flatMap((one): Mark[] => {
        const [box] = signal.boxes(one.id);
        if (!box || !inView(box, HOST_ATTRIBUTE)) return [];
        return [{ ...box, key: one.id, id: one.id, text: one.text }];
      });
      nodes = [...next, ...unringed(next, nextPins)].map((mark) => mark.node);
      labelled = next.filter((ring) => ring.label !== null);
      tagged = next.find((ring) => ring.tag !== null) ?? null;
      const commit = () => {
        // The same rings can change hands: in Select multiple, the tag moves between members.
        setRings((previous) =>
          sameBoxes(previous, next) &&
          previous.every((ring, i) => ring.label === next[i]?.label && ring.tag?.name === next[i]?.tag?.name && ring.tag?.detail === next[i]?.tag?.detail)
            ? previous
            : next,
        );
        setPins((previous) => (sameBoxes(previous, nextPins) && previous.every((pin, i) => pin.text === nextPins[i]?.text) ? previous : nextPins));
      };
      if (!now) return commit();
      flushSync(commit);
      shift(0, 0);
    };
    /** How a scroll of this scroller moves the marks just read. */
    const following = (scroller: Element): Follow | "read" => {
      const doc = scroller.ownerDocument;
      const page = scroller === (doc.scrollingElement ?? doc.documentElement);
      const inside = nodes.filter((node) => scrolledBy(node, scroller));
      // None moves with it (a scroller beside them, or an outlined scroller itself), but
      // the page's own scroll moves everything on it: one it doesn't hold is read each frame.
      if (inside.length === 0) return page && nodes.length > 0 ? "read" : { scroller, left: 0, top: 0, moves: false };
      // Every one moves with it by its offset, or each frame is read.
      if (inside.length < nodes.length || !inWindowPixels(scroller) || !inside.every((node) => scrollsWith(node, scroller, page))) return "read";
      return { scroller, left: scroller.scrollLeft, top: scroller.scrollTop, moves: true };
    };
    const onScroll = (scrollers: ReadonlySet<Element>) => {
      if (follow === "read") return measure();
      const [scroller] = scrollers;
      if (follow !== null && scrollers.size === 1 && scroller === follow.scroller) {
        if (!follow.moves) return;
        const x = follow.left - scroller.scrollLeft;
        const y = follow.top - scroller.scrollTop;
        if (!turns(x, y)) return shift(x, y);
      }
      // A scroll starts, another scroller takes it on, or a size tag changes sides:
      // the boxes are read where they are now, and followed from there.
      measure(true);
      follow = scrollers.size === 1 && scroller ? following(scroller) : "read";
    };
    const onLayout = () => {
      const now = follow !== null && follow !== "read" && follow.moves;
      measure(now);
      // A tick while the scroll still runs (an animation, a change to the page): read
      // where they are, and followed on from there. Once it settles, the scroll is done.
      if (!signal.scrolling) follow = null;
      else if (follow !== null && follow !== "read") follow = following(follow.scroller);
    };
    measure();
    const stopLayout = signal.onLayout(onLayout);
    const stopScroll = signal.onScroll(onScroll);
    return () => {
      stopLayout();
      stopScroll();
      shift(0, 0);
    };
  }, [signal, selected, selectedLabel, hoveredKey, membersKey, marksKey, version, preview, marksHidden]);

  // The pick tag and the size are placed from how large each is, read once its text has rendered.
  const [tagSize, setTagSize] = useState(NO_SIZE);
  const [pillSize, setPillSize] = useState(NO_SIZE);
  const tagged = rings.find((ring) => ring.tag !== null);
  useLayoutEffect(() => {
    setTagSize((previous) => readSize(tagRef.current, previous));
    setPillSize((previous) => readSize(sizeRef.current, previous));
  });
  // For the scroll, which places them without a render.
  useLayoutEffect(() => {
    drawnSizes.current = { tag: tagSize, size: pillSize };
  }, [tagSize, pillSize]);
  const places = tagged && tagPlaces(tagged, tagSize, pillSize);

  const pointed = new Set(hovered);
  const changed = new Set(pins.map((pin) => pin.id));
  // An Instance a change reaches has stepped back once the change has landed, unless the panel points at it.
  const quiet = (id: string) => changed.has(id) && !landed.has(id) && !pointed.has(id);
  return (
    <>
      {rings.map((ring) => {
        // Nor does the selected one while the pointer is on it, picking: its outline is what its tag names.
        const steps = (ring.kind === "ring" || ring.kind === "member") && ring.tag === null && quiet(ring.id);
        return (
          <PageOutline
            key={ring.key}
            ref={draw}
            kind={ring.kind}
            box={outline(ring, ring.kind)}
            quiet={steps}
            tag={ring.label ? { name: ring.label, size: labelSize(ring), ...labelPlace(ring, pageRoom().width) } : null}
          />
        );
      })}
      {tagged?.tag && places && (
        <>
          <PickTag ref={tagRef} id={tagged.id} name={tagged.tag.name} detail={tagged.tag.detail} place={places.tag} />
          <PickSize ref={sizeRef} size={labelSize(tagged)} place={places.size} />
        </>
      )}
      {unringed(rings, pins).map((pin) => (
        <ChangeOutline key={pin.key} ref={draw} keys={pin.text} box={outline(pin)} quiet={quiet(pin.id)} />
      ))}
    </>
  );
}
