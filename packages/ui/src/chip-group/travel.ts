// A chip group's chosen fill, travelling from the chip it was on to the one it is on now
// (chip-group.css moves it). The chips draw their own fill at rest: this one is in the group only
// while it moves, so every state at rest is the stylesheet's alone, and whether it moves at all is
// the stylesheet's too.

const CHECKED = "[data-chip][data-checked]";

/** Watches `group` for its checked chip changing, and moves a fill there. Returns how to stop. */
export function travelFill(group: HTMLElement): () => void {
  let from = group.querySelector<HTMLElement>(CHECKED);
  let fill: HTMLElement | null = null;
  /** Counts the moves, so only the latest one's end takes the fill away. */
  let move = 0;

  /** Takes the fill out of the group, and leaves the chips' own transitions as they are. */
  const remove = () => {
    move += 1;
    fill?.remove();
    fill = null;
    group.removeAttribute("data-filling");
  };

  /** Ends a move: the checked chip has its own fill again at once, not faded in under this one. */
  const settle = () => {
    const chip = fill ? group.querySelector<HTMLElement>(CHECKED) : null;
    chip?.style.setProperty("transition", "none");
    remove();
    if (chip) {
      void getComputedStyle(chip).backgroundColor;
      chip.style.removeProperty("transition");
    }
  };

  const place = (element: HTMLElement, chip: HTMLElement) => {
    const outer = group.getBoundingClientRect();
    const inner = chip.getBoundingClientRect();
    // Rects are as drawn: under a scaled or zoomed ancestor, back to the group's own pixels.
    const ratio = group.offsetWidth ? outer.width / group.offsetWidth : 1;
    const scale = Math.abs(ratio - 1) > 0.01 ? ratio : 1;
    element.style.top = `${(inner.top - outer.top) / scale}px`;
    element.style.height = `${inner.height / scale}px`;
    element.style.left = `${(inner.left - outer.left) / scale}px`;
    element.style.right = `${(outer.right - inner.right) / scale}px`;
  };

  const travel = () => {
    const previous = from;
    const to = group.querySelector<HTMLElement>(CHECKED);
    if (to === previous) return;
    from = to;
    // Nowhere to travel from or to, or onto another line, with no way across: the chips' colours fade.
    if (!to || !previous?.isConnected || Math.abs(previous.getBoundingClientRect().top - to.getBoundingClientRect().top) > 1) return settle();
    group.setAttribute("data-filling", "");
    if (!fill) {
      fill = group.ownerDocument.createElement("span");
      fill.setAttribute("data-chip-fill", "");
      fill.setAttribute("aria-hidden", "true");
      group.append(fill);
      place(fill, previous);
      // Laid out there first, so the move below is a transition.
      void fill.offsetWidth;
    }
    // Which edge leads.
    fill.toggleAttribute("data-back", to.getBoundingClientRect().left < fill.getBoundingClientRect().left);
    place(fill, to);
    // None under reduced motion or forced colours, where the stylesheet doesn't draw it: the
    // chips' colours fade as they would without it.
    const moving = fill.getAnimations?.() ?? [];
    if (moving.length === 0) return remove();
    const mine = (move += 1);
    void Promise.allSettled(moving.map((animation) => animation.finished)).then(() => {
      if (mine === move) settle();
    });
  };

  const observer = new MutationObserver(travel);
  observer.observe(group, { subtree: true, attributes: true, attributeFilter: ["data-checked"] });
  return () => {
    observer.disconnect();
    settle();
  };
}
