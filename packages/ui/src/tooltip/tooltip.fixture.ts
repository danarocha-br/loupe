// A Tooltip's words, for tests (`@loupe/ui/tooltip-words`, never shipped). An entry of its
// own, apart from `@loupe/ui/testing`: that one loads axe-core, which gives the document an
// `elementsFromPoint` that calls jsdom's missing `elementFromPoint`, and the Toolbar's own
// tests read the page through it.

/**
 * The words of the Tooltip that describes or names `control`: the `tooltip` its
 * `aria-describedby` or `aria-labelledby` points at, in its own root. Null when none does.
 */
export function tooltipWords(control: HTMLElement): string | null {
  const root = control.getRootNode() as Document | ShadowRoot;
  const ids = `${control.getAttribute("aria-describedby") ?? ""} ${control.getAttribute("aria-labelledby") ?? ""}`.split(/\s+/).filter(Boolean);
  const tip = ids.map((id) => root.getElementById(id)).find((element) => element?.getAttribute("role") === "tooltip");
  return tip?.textContent ?? null;
}
