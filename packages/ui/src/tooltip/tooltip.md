# Tooltip

A control's few words, shown when the pointer rests on it and when keyboard focus reaches it: what a glyph-only tool does, which a `title` showed on hover alone.

UI SDK's `@ui-sdk/react/tooltip`, shown in the browser's top layer, inside the surface's shadow root, behind Loupe's own interface: the control, given as the one child, and its words. It draws as a small inverse slab over the control.

## Usage

```tsx
<Tooltip words={marksHidden ? words.marks.show : words.marks.hide}>
  <Toggle variant="tool" iconOnly pressed={marksHidden} onPressedChange={onMarks}>
    <EyeIcon size={18} />
    <span className="sr-only">{words.marks.label}</span>
  </Toggle>
</Tooltip>
```

Use it for a control whose words aren't on screen: a glyph tool (Button or Toggle `iconOnly`, a glyph Chip, a bare glyph button). A control whose words are visible keeps its words and takes no tooltip. Nothing that isn't a control takes one either: it can't be hovered by every reader nor focused.

## Properties

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `words` | `string` | | What it shows. A few plain words; it can't be focused, so it holds nothing to press. |
| `names` | `boolean` | `false` | The words are the control's name. Without it the control keeps the name it has, its hidden words or `aria-label`, and the words describe it. With it, the control has no name of its own: no `aria-label`, no hidden words, only a glyph. |
| `defaultOpen` | `boolean` | `false` | Open from the first draw, as a workbench state draws it. |
| `children` | `ReactElement` | | The control, one element that passes props and a ref down to its button: a Button, a Toggle, a Chip or a plain `<button>`. Its own handlers run first, then the tooltip's, and its ref still reaches it. Give it no `title`: the tooltip says it, and a `title` would show beside it on hover. |

Its words stand above the control, and flip below it when there isn't room, 8px inside the window.

The words stand at the top of the control's shadow root, not beside the control, so a rule that reads the control's place among its siblings (`:last-child`, `+`) reads it as it was. They are drawn once the control's root is known, so never beside it. Until it first opens, a tooltip is asleep (UI SDK binds its control alone), so a hundred of them, a page map's blocks, cost little until one is pointed at or focused.

## States

| Attribute | Set by | Draws |
| --- | --- | --- |
| `data-tooltip` | Tooltip | The `inverse` slab with its words in `on-inverse`, as a Bar's: Small, 4px over 8px, in `sm` (6px) corners, the `bar` lift. At most 240px at the reader's text size, never wider than the window less 8px a side: a longer line wraps, and a word wider than that breaks. The browser's own `[popover]` frame, fill and scrolling are undone by the surface's `ui-sdk` layer, not by `tooltip.css`. |
| `data-open` | UI SDK | While open. Closed, it is `hidden`, so it takes no room. |
| `data-starting-style`, `data-ending-style` | UI SDK | Opening and closing: it fades in and out over `fade` (150ms). Opacity alone, so reduced motion keeps it. |
| `data-instant` | UI SDK | It opened at once, after another: no fade. |
| `data-side` | UI SDK | `top` normally; `bottom` when it flipped. Only places it: nothing is drawn against it. |

Under forced colours the slab is Canvas with its words in CanvasText, and its transparent border is drawn round it.

## ARIA and keys

- A `tooltip`, in the shadow root from the first draw, hidden, so the control is described (or named) before focus reaches it.
- By default the control's `aria-describedby` names the tooltip: its name stays what it was, and a screen reader hears the words after it, as it heard a `title`. With `names`, its `aria-labelledby` does, and the words are its one name.
- **Tab** to the control opens it at once; focus leaving closes it. A press that focuses the control doesn't open it, nor does focus a popup hands back as it closes: only the keyboard's.
- The pointer resting on the control opens it after 600ms, or at once while another has just been open; leaving the control and the tooltip closes it. Only one is open at a time.
- **Escape** closes it and leaves focus on the control, without closing a dialog around it.
- **Enter**, **Space** or a click presses the control and closes the tooltip.
- Touch has no hover: a tap only presses the control. What a tooltip says is never the only way to learn something essential.

## Outside the shadow root

Nothing. UI SDK's tooltip can announce its words as a press opens it (`toggleable`), and its announcer writes into the host's document, not the shadow root (ADR 0008): Loupe's Tooltip is never `toggleable`. In the host's document it leaves only what Popover does (`popover.md`): UI SDK's `ui-sdk-hidden` and `ui-sdk-popover-reset`, the latter now naming the tooltip's part too, both in `@layer ui-sdk` and matching only `data-slot` elements. Inside the shadow root the `[popover]` reset is the surface's `ui-sdk` layer's, not `tooltip.css`'s.

UI SDK opens a tooltip on keyboard focus only when its control holds `document.activeElement`, which inside a shadow root is the host (core's `popup-features.js`, `focusOpening`), so in the surface focus alone never opened it. The Tooltip holds its open state and opens it on focus UI SDK reads as the keyboard's (`isFocusFromKeyboard`); UI SDK still closes it.

## Tests

`tooltip.test.tsx` draws it inside a real shadow root, by role (`tooltip`, the control by name), with `user-event` and axe, open and closed, light and dark.
