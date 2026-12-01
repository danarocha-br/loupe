# Kbd

A key named in running text: the status strip's "**Esc** cancels" and "hold **Alt** to see through". It is the native `kbd` element.

```tsx
<>Click an Instance on the page · <Kbd>Esc</Kbd> cancels</>
```

## Interface

- `children`: the key as the reader's keyboard prints it ("Esc", "Alt"). A chord a Mac writes differently ("⌥⇧L" for Alt+Shift+L) is the caller's to format (`shortcutLabel()` in `shortcut.ts`).
- `className` and any `data-*` attribute pass through.

## States

| Attribute | Draws |
| --- | --- |
| `data-kbd` | One look for every key, Esc and Alt alike: 20px high (`--height-sm`), an h20's 6px corners (`--radius-sm`), 6px of padding at each side (`--space-sm`), 11px/16px mono (`--font-mono-small`) in `ink` on the `kbd` ground, and no lift. It is a min height, not a height: at a larger default text size the key grows with its line rather than spill its letters. It sits on the middle of the line it is in. |

Under forced colours the ground drops; a 1px outline inside its edge, transparent otherwise, is drawn in `CanvasText`, so the key keeps its box.

## ARIA and keys

- No role: the key's name is read in the sentence it sits in ("Esc cancels").
- No keys of its own. Naming a key binds nothing: the shortcut is the caller's.
- The Alt+Shift+L shortcut (ADR 0006) is drawn nowhere as text: it is in the collapsed pill's tooltip and its `aria-keyshortcuts`, which a `title` can't hold markup for.

## Tests

`kbd.test.tsx` draws it inside a real shadow root, in a sentence, checks the sentence reads through it, and runs axe.
