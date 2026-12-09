# Popover

A non-modal box over what opened it, such as a short form the opener's action takes its details from: Copy Proposal's details, over the footer.

UI SDK's `@ui-sdk/react/popover`, rendered in place in the DOM and shown in the browser's top layer, inside the surface's shadow root, behind Loupe's own interface: a root that owns dismissal, a trigger that opens and closes it and says so, and a panel that owns its place and focus. It draws as a tile with large corners and the popover's lift, standing 10px over its anchor.

## Usage

```tsx
<Popover open={open} onOpenChange={setOpen}>
  <footer ref={footer}>
    …
    <PopoverTrigger>Copy with details</PopoverTrigger>
  </footer>
  <PopoverPanel anchor={footer} initialFocus={title}>
    …
  </PopoverPanel>
</Popover>
```

## Properties

`Popover`, the root, which draws nothing of its own: its trigger and its panel go anywhere inside it, apart in the tree (Copy Proposal's chevron sits in the footer's split, its panel after it).

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `open` | `boolean` | | The caller keeps the state. |
| `onOpenChange` | `(open) => void` | | A press on the trigger asks to open it, or to close it; Escape, a press outside it or focus leaving it ask to close. |

`PopoverTrigger`, the button that opens and closes it: UI SDK's trigger part, a native `button`.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `disabled` | `boolean` | `false` | Presses do nothing. Natively disabled, out of the tab order, unless `focusableWhenDisabled`. |
| `focusableWhenDisabled` | `boolean` | `false` | Disabled, it stays in the tab order, `aria-disabled`, so it can still say why (a tooltip, Copy Proposal's "Nothing to copy yet"). |
| `ref`, `title`, `className`, `data-*`, `children` | | | Passed through, with the other button props, less what UI SDK writes: `type`, `id`, `aria-haspopup`, `aria-expanded`, `aria-controls`, and the press itself, so it takes no `onClick`. |

A press on the trigger is its own, never a press outside, and focus moving to it from inside (Shift+Tab from the first thing in the box) isn't focus leaving: it stays open. Any other control, even one beside the trigger, is outside: a press there closes it. Drawn outside a Popover, it is a plain button that opens nothing, as a pattern's part draws on its own (its test, its workbench page).

`PopoverPanel`, the box, mounted only while open:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | | Its name without a trigger. With one, UI SDK points `aria-labelledby` at the trigger, which wins over a label: the trigger's name names it. |
| `anchor` | `RefObject<HTMLElement \| null>` | | The element it stands over: 10px above it, as wide as it less 8px a side, centred. If there's no room above, it flips below. |
| `returnFocus` | `RefObject<HTMLElement \| null>` | the trigger | Where focus goes when it closes with focus inside it. |
| `initialFocus` | `RefObject<HTMLElement \| null>` | the first focusable element inside, else the box | Focused as it opens. Either way a text field's value isn't selected, as UI SDK's own initial focus would (it is set to `none`, and the panel focuses). Opened by touch, a field still takes focus and the keyboard comes up, as the hand-written popover did. |
| `className`, `data-*` | | | Passed to the box. |

The anchor is read on each open, with its width, and the box mounts only once both are known, so UI SDK places it right the first time. UI SDK places a box as it mounts and next on its following frame, which a throttled tab may not run for a second. Mounted before its anchor, the box stood at the window's corner until then. Sized by UI SDK's `--anchor-width`, which UI SDK writes only after that first measure, it stood off-centre. The panel writes the width as `--popover-anchor-width` instead, and a `ResizeObserver` keeps it current while the box is open. The width is the anchor's layout width (its computed border-box width), not its client rect: a zoom or a transform around them both would otherwise scale the box twice.

UI SDK reads `returnFocus` in the Popover's own layout effect, in the commit that closes it: before any effect of a component above it runs, so a ref written there still holds the last commit's element. To name something that commit mounts, give an object whose `current` chooses as it is read, and keep what it chooses by apart from state that closing clears.

## States

| Attribute | Set by | Draws |
| --- | --- | --- |
| `data-slot="popover-trigger"`, `data-open`, `data-closed`, `data-disabled` | UI SDK, on the trigger | Nothing of their own: the trigger looks as its caller draws it. |
| `data-popover` | Popover | The `tile` box, 14px in, `3xl` (22px) corners, the `popover` lift, whose ring is the `edge`. The browser's own `[popover]` frame, fill and scrolling are undone by the surface's `ui-sdk` layer, not by `popover.css`. |
| `data-side` | UI SDK | `top` normally; `bottom` when it flipped. Only places it: nothing is drawn against it. |
| `data-open` | UI SDK | While open. |

Under forced colours, which drop the lift, the box keeps a 1px border they draw.

## ARIA and keys

- A `dialog`, named by its trigger, or by `label` without one. It isn't modal: the page and the panel stay usable, and Tab can leave it.
- The trigger is a button with `aria-haspopup="dialog"`, `aria-expanded` and, while it is open, `aria-controls` naming the box. A click, Enter or Space on it opens the box, and closes it when it is open, leaving focus on the trigger.
- **Escape** closes it and returns focus to `returnFocus`, else the trigger, from anywhere on the page. UI SDK takes the key at the document, after the window's capture, so a window-level capture listener can claim the key while it is open and keep it from whatever lies beneath. The app hears it, already handled.
- A press outside it closes it and leaves focus where the press put it. A press inside, or on the trigger, doesn't. A control that opens or closes it but isn't its trigger is outside: a press there would close it, and its click open it again.
- Focus leaving it closes it, unless it moves to the trigger.

## Outside the shadow root

UI SDK writes two styles into the host's document, never a shadow root, so neither reaches Loupe's shadow tree: `ui-sdk-hidden` (every part, since ChipGroup), which keeps `[data-slot][hidden]` hidden, and `ui-sdk-popover-reset` (Popover), which takes the browser's `[popover]` frame off `[data-slot="popover-content"]`. Both sit in `@layer ui-sdk`, which UI SDK declares first in the page, behind `:where()`, and match only `data-slot` elements, which a host using UI SDK or shadcn has. The reset loses to any rule of the app's. The hidden rule is `!important`, so it wins: a `[data-slot]` element the app marks `hidden` stays hidden whatever its class says, as Tailwind's base rule already makes it. The test fails on a third style. Inside the shadow root, the surface's `ui-sdk` layer (`surface/ui-sdk.ts`, the stylesheet's first) writes both rules once, widened from the parts UI SDK names to every `[data-slot]` part (UI SDK gives each primitive's parts one), so `popover.css` undoes nothing of the browser's `[popover]` rules itself and a primitive added later needs nothing of its own. The layer is below `primitives`: `popover.css` sets its own width, padding, ground and lift over it. `ui-sdk.test.ts` holds the two rules equal to the pinned UI SDK's.

## Tests

`popover.test.tsx` draws it inside a real shadow root, by role (`dialog` by name, the trigger as a `button`), with `user-event` and axe: the trigger's ARIA open and closed, Enter and Space, a disabled trigger, the label without one, focus on open and back, Shift+Tab to the trigger, Escape, a press outside and on the trigger.
