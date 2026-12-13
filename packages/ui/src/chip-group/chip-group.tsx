// ChipGroup: choosing one value from a set, as chips (ADR 0003). A radio group on
// UI SDK's `radio`, behind Loupe's own interface: the group owns the keys, the tab
// stop and the ARIA; each Chip's content is the caller's. The chosen fill travels to the chip
// chosen (travel.ts). See chip-group.md.

import { createRadioGroupController, Radio, RadioGroup, type RadioGroupController } from "@ui-sdk/react/radio";
import { createContext, type KeyboardEvent, type MouseEvent, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { DataAttributes } from "../data-attributes.js";
import { onEnter } from "../enter.js";
import { travelFill } from "./travel.js";

export type ChipGroupProps = {
  /** The group's accessible name. */
  label: string;
  /** The checked chip's value; `null` checks none (a group whose value is decided elsewhere). */
  value: string | null;
  /**
   * A chip was chosen: a click, Space or Enter, on any chip, the checked one included.
   * Arrow keys only move focus (manual activation): the caller decides what choosing does.
   */
  onChoose(value: string): void;
  /** `chips` draws the option chips; `bare` leaves the look to the caller's class. */
  variant?: "chips" | "bare";
  /** The chosen fill travels to the chip chosen. On for `chips`; a `bare` group turns it on once its caller draws the fill. */
  travel?: boolean;
  /** A choice is on its way: said on the group, the chips stay usable. */
  busy?: boolean;
  className?: string;
  children: ReactNode;
} & DataAttributes;

export type ChipProps = {
  value: string;
  children: ReactNode;
  /** The app's own value under an Override: ringed dashed. Say it in `description`, since the ring is only seen. */
  appValue?: boolean;
  /** The design system's default: a dot after the label. Say it in `description`. */
  isDefault?: boolean;
  /** Held by some Instances and not by others ("on some"): the `mixed` fill. Say it in `description`. */
  mixed?: boolean;
  /** A count after everything else; `null` shows none. */
  count?: number | null;
  /** What the marks mean, for a screen reader: read after the label. */
  description?: string;
  title?: string;
  className?: string;
  /** Run before the chip's own: a Tooltip around the chip passes its own. */
  onClick?(event: MouseEvent<HTMLButtonElement>): void;
  onKeyDown?(event: KeyboardEvent<HTMLButtonElement>): void;
} & DataAttributes;

type Group = { value: string | null; choose(value: string): void };

const GroupContext = createContext<Group | null>(null);

/** Each mounted group's UI SDK controller, by the group's element. */
const controllers = new WeakMap<Element, RadioGroupController<string>>();

/** The controller of the ChipGroup drawn as `group`: `focusChipGroup`'s way in, and a test's. */
export function chipGroupController(group: Element | null): RadioGroupController<string> | undefined {
  return group ? controllers.get(group) : undefined;
}

/**
 * Moves focus into a ChipGroup, onto the chip that holds its tab stop, where Tab would land: the
 * checked chip, or the first while none is checked, until focus moves inside the group (UI SDK's
 * controller `focus()`, `radio-api.js`). `group` is the group's element, the one with
 * `data-chip-group`. Says whether it moved focus: not for any other element, nor a group that
 * has unmounted, so a caller can fall back to another control.
 */
export function focusChipGroup(group: Element | null): boolean {
  const controller = chipGroupController(group);
  if (!controller || !group?.isConnected) return false;
  controller.focus();
  return true;
}

export function ChipGroup({ label, value, onChoose, variant = "chips", travel: travels, busy, className, children, ...data }: ChipGroupProps) {
  // Resolved here: a default that compares makes React Compiler skip the component.
  const travel = travels ?? variant === "chips";
  const [controller] = useState(() => createRadioGroupController<string>());
  const element = useRef<HTMLDivElement | null>(null);
  const register = useCallback(
    (group: HTMLDivElement | null) => {
      element.current = group;
      if (group) controllers.set(group, controller);
    },
    [controller],
  );
  useEffect(() => (element.current && travel ? travelFill(element.current) : undefined), [travel]);
  return (
    <GroupContext.Provider value={{ value, choose: onChoose }}>
      <RadioGroup<string>
        {...data}
        ref={register}
        controller={controller}
        value={value}
        // The group is controlled and the caller decides: every change is cancelled here, as UI
        // SDK asks of a value that isn't taken at once, and the caller passes back what it chose.
        // Arrows move focus alone (manual activation). A press reaches `onChoose`, and so does a
        // write through the group's API, a controller's or an agent's; a form's reset or restore
        // doesn't, as no group sits in a form.
        onValueChange={(next, details) => {
          details.cancel();
          if ((details.reason === "item-press" || details.reason === "imperative") && next !== null) onChoose(next);
        }}
        aria-label={label}
        aria-busy={busy || undefined}
        data-chip-group=""
        data-variant={variant}
        className={className}
      >
        {children}
      </RadioGroup>
    </GroupContext.Provider>
  );
}

export function Chip({ value, children, appValue, isDefault, mixed, count = null, description, title, className, onClick: callerOnClick, onKeyDown: callerOnKeyDown, ...data }: ChipProps) {
  const group = useContext(GroupContext);
  if (!group) throw new Error("A Chip renders inside a ChipGroup.");
  // UI SDK hears nothing when the checked radio is pressed again; choosing it still means something here.
  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    callerOnClick?.(event);
    if (group.value === value) group.choose(value);
  };
  const onEnterKey = onEnter(() => group.choose(value));
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    callerOnKeyDown?.(event);
    onEnterKey(event);
  };
  return (
    <Radio
      {...data}
      value={value}
      title={title}
      className={className}
      data-chip=""
      data-app-value={appValue ? "" : undefined}
      data-default={isDefault ? "" : undefined}
      data-mixed={mixed ? "" : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <span data-part="label">{children}</span>
      {count !== null && <span data-part="count">{count}</span>}
      {description && <span data-part="description">, {description}</span>}
    </Radio>
  );
}
