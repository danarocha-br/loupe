# Collapsible

A row that shows and hides what's under it: a component's call sites in the list, the props an Instance shows but can't change, the props a library sets, a scope's Instances, why flag previews are off.

A disclosure on UI SDK's `@ui-sdk/react/collapsible`, behind Loupe's own interface: a native button the caller lays out, a chevron that turns as it opens, and a panel that takes its room at once and fades in what it shows.

## Usage

```tsx
<Collapsible defaultOpen={false}>
  <CollapsibleTrigger>
    Inspect only · 3
    <ChevronIcon size={14} />
  </CollapsibleTrigger>
  <CollapsiblePanel>…the rows…</CollapsiblePanel>
</Collapsible>
```

The Collapsible owns the open state, the trigger's ARIA and its keys. The trigger's content and the panel's are the caller's, laid out by the caller's class.

## Properties

`Collapsible`, the root:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `defaultOpen` | `boolean` | `false` | Open at first, when the Collapsible keeps its own state. |
| `open` | `boolean` | | Open now: with `onOpenChange`, the caller keeps the state. Nothing opens until the caller passes the new `open`. |
| `onOpenChange` | `(open) => void` | | Told of each change. Alone, while the Collapsible keeps its state; with `open`, so the caller can pass the new one. |
| `className`, `data-*` | | | Passed through. |

`CollapsibleTrigger`, the row that opens and closes it, a native button:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `inline` | `boolean` | `false` | Sits in a line of other controls at its own width (the scope's "3 Instances"). Otherwise it fills its row, as a `<summary>` did. |
| `title`, `onMouseOver`, `onFocus`, … | | | A button's props, passed through, but not `type`, nor `onClick`'s job, which is the Collapsible's. |

`CollapsiblePanel`, what the Collapsible shows:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | What it shows. It takes no class: lay it out on an element inside it. |

Closed, the panel stays in the page as `hidden="until-found"`, as a closed `<details>` does: the browser's find in page opens it, and its content keeps its state. `until-found` hides by `content-visibility`, not `display`, so the panel keeps its box, and any padding, border or flex gap given to it would show under a closed row: put the layout on an element inside it.

The chevron is Icon's `ChevronIcon` (pointing `right`), which the caller places in the trigger at its step. Collapsible's CSS turns it, `[data-chevron]`, while the trigger is open.

## States

Every state is an attribute, and `collapsible.css` styles the attributes:

| Attribute | On | Set by | Meaning |
| --- | --- | --- | --- |
| `data-open` / `data-closed` | the Collapsible, the trigger, the panel | UI SDK | Open or closed. |
| `data-starting-style` | the panel | UI SDK | The panel's first frame open, at `opacity: 0`: what it shows fades in over `--duration-fold`, under reduced motion too, since nothing travels. The height isn't animated: the room is taken at once. A panel open at first, or opened by find in page, doesn't fade. |
| `data-ending-style` | the panel | UI SDK | Closing: no transition, so it closes at once, mid-fade too, and while a Collapsible inside it is still opening. |
| `data-inline` | the trigger | Collapsible | At its own width. |
| `[data-chevron]` | a `ChevronIcon` in the trigger | Icon | Pointing `right`, turns 90° open, over `--duration-fold`; at once under reduced motion. |

Focus is the stylesheet's `:focus-visible` ring; a view may draw it inside its row, a button's focus 4px in (`outline-offset: -5px`, its `focus-halo` inset). Under forced colours the chevron is `currentColor` and the ring the system's.

## ARIA

- The trigger is a `button` with `aria-expanded` and, while the panel is in the page, `aria-controls` naming it.
- The chevron is `aria-hidden`: the trigger's text names it.

## Keys

- **Enter** or **Space** opens or closes it, and focus stays on the trigger.
- **Tab** moves from the trigger into an open panel, and skips a closed one.
- Closing the panel while focus is inside it moves focus back to the trigger.
- **Escape** is not the Collapsible's. It is never prevented, so the app, or Loupe's window-level Esc (`escape.ts`), has it.

## Tests

`collapsible.test.tsx` draws it inside a real shadow root (`surface/render.fixture.tsx`), queries it by role, presses keys with `user-event`, and runs axe. jsdom doesn't clear its style cache for a change inside a shadow root; `surface/jsdom-gaps.fixture.ts` does, so an opened panel reads as shown.

`collapsible.browser.test.tsx` holds the motion in Chromium: the fade in at full height, the instant close, settled, mid-fade and with one inside it still opening, and no fade on a panel that starts open.
