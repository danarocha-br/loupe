// Feature-flag preview: the Feature flags card's view. Feature flags are the
// MVP's only rule preview. What it shows, and what the Proposal reads, is
// `flags-store.ts`'s; what it says is panel-view's (`flagsCard()`), and the card
// is patterns/flags-card/'s. This view asks the store to preview or clear, one write at a
// time, says a refused write, and keeps the keyboard in the card as Clear goes.

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { copyToClipboard } from "./clipboard.js";
import type { FlagOverrides } from "./flags-preview.js";
import { flagsView, loadFlags, onFlagsChange, previewFlags } from "./flags-store.js";
import { COMMAND_WORDS, flagsCard } from "./panel-view/index.js";
import { FlagsCard as FlagsCardPattern } from "@loupe/patterns";
import { focusChipGroup, useAnnounceChange } from "@loupe/ui";

export function FlagsCard() {
  const current = useSyncExternalStore(onFlagsChange, flagsView);
  // A refused write, said as it lands, each time: the card shows it below.
  const error = current.status === "ready" ? (current.error ?? "") : "";
  useAnnounceChange(error, { politeness: "assertive", key: error === "" ? null : current });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Once per page load, not on every return from the inspector.
    if (flagsView().status !== "ready") void loadFlags();
  }, []);

  // While a preview is written, another click waits its turn. The options stay enabled:
  // disabling the one that has focus would drop the keyboard out of the card.
  const busyNow = useRef(false);
  const card = useRef<HTMLDivElement>(null);
  const run = (set: FlagOverrides, clear: string[] | "all"): Promise<void> => {
    if (busyNow.current) return Promise.resolve();
    busyNow.current = true;
    setBusy(true);
    return previewFlags(set, clear).finally(() => {
      busyNow.current = false;
      setBusy(false);
    });
  };
  // The option pressed with focus, and its flag's row: a refused write has the flags read
  // again, and an option the app no longer declares takes the focus away with it.
  const pressed = useRef<{ option: Element; row: Element | null } | null>(null);
  const preview = (set: FlagOverrides) => {
    const option = (card.current?.getRootNode() as Document | ShadowRoot | undefined)?.activeElement;
    if (option && card.current?.contains(option)) pressed.current = { option, row: option.closest("[data-flag]") };
    void run(set, []);
  };
  useLayoutEffect(() => {
    const held = pressed.current;
    if (!held || held.option.isConnected) return;
    pressed.current = null;
    // Only where the focus was dropped: never taken back from where the reader has moved it.
    const { activeElement, body } = held.option.ownerDocument;
    if (activeElement && activeElement !== body) return;
    focusWithin(held.row);
  }, [current]);
  /** A flag's options, at their tab stop; else the card's first control. */
  const focusWithin = (row: Element | null) => {
    if (row?.isConnected && focusChipGroup(row.querySelector("[data-chip-group]"))) return;
    const first = card.current?.querySelector<HTMLElement>('[data-chip-group], button:not(:disabled):not([aria-disabled="true"])') ?? null;
    if (!focusChipGroup(first)) first?.focus();
  };
  /**
   * Clear keeps focus while its write runs. Done, it goes (its row stops previewing) or turns
   * off (nothing left to clear): focus moves to what's left. Refused, it stays, and so does focus.
   */
  const clearing = (from: HTMLElement, done: Promise<void>) => {
    const root = from.getRootNode() as Document | ShadowRoot;
    if (root.activeElement !== from) return;
    const row = from.closest("[data-flag]");
    void done.then(() => {
      // Decided by the answer, not by what the card has drawn of it yet.
      const after = flagsView();
      if (after.status === "ready" && after.error !== null) return;
      focusWithin(row);
    });
  };

  return (
    <FlagsCardPattern
      ref={card}
      flags={flagsCard(current)}
      busy={busy}
      onPreview={(key, value) => preview({ [key]: value })}
      onClear={(key, from) => clearing(from, run({}, [key]))}
      onClearAll={(from) => clearing(from, run({}, "all"))}
      words={COMMAND_WORDS}
      onCopy={copyToClipboard}
    />
  );
}
