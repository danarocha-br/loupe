# RovingGroup

A toolbar of buttons laid out in two dimensions: one Tab stop between them, and all four arrows in the order they're drawn (ADR 0003). The page map draws it, its blocks being the buttons (ADR 0006). UI SDK's own Toolbar moves on one axis, so this is built from core's behaviours, as UI SDK's docs build one: `definePrimitive` with `createRovingFocus` on both axes, and `keepFocus` for a button its caller moves.

```tsx
<RovingGroup label="Page map" data-page-map="">
  <div data-map-fit="">
    {blocks.map((b) => (
      <RovingButton key={b.id} value={b.id} data-map-block={b.id} style={place(b)} onFocus={…} onClick={() => select(b.id)}>
        {b.name}
      </RovingButton>
    ))}
  </div>
</RovingGroup>
```

The group owns the Tab stop, the keys and the ARIA. Each button's look, place and content are the caller's: the primitive has no CSS.

## Interface

- **`RovingGroup`**
  - `label`: the toolbar's accessible name.
  - Any other prop or `data-*` attribute passes through to its `div` (`onMouseLeave`, `data-page-map`). The buttons can sit at any depth inside it.
- **`RovingButton`**
  - `value`: which button this is, for the group. The Tab stop and the arrows know it by this, whatever its words, so a button keeps the stop through a change of its name. It isn't written to the element.
  - Any other prop or `data-*` attribute passes through to its `<button type="button">` (`onClick`, `onFocus`, `style`, `title`). Its `tabIndex` is the group's.

## States

It draws nothing of its own, so it has no `.css` and adds nothing to `styles.ts`. UI SDK marks the parts `data-slot="roving-group"` and `data-slot="roving-group-button"`; the caller styles its own attributes.

| What | Where |
| --- | --- |
| The Tab stop | `tabindex="0"` on one button, `-1` on the rest. |
| Focus | The browser's `:focus-visible`, which the caller draws. |

## ARIA and keys

- The group is `role="toolbar"`, named by `label`. Its buttons are native buttons, in the DOM in the order the arrows take them.
- **Tab** reaches one button: the one last focused, by a key or a press, else the first drawn. The group decides that again after each render, so it stays on the first while the caller draws the buttons in a new order, and it moves to the first when the button that held it goes (and back if it returns).
- **Right** and **Down** go to the next button drawn, **Left** and **Up** to the one before, **Home** and **End** to the first and the last. Nothing past an end: the key leaves focus where it is. Left and Right follow the text direction, as UI SDK's do; the surface is always left to right (`ground.ts`), so there Left is always back.
- A key held with **Alt**, **Control**, **Meta** or **Shift** is the browser's (Alt and Left is Back), and so is a key the caller's own `onKeyDown` prevents.
- **Enter** and **Space** press the button, as a click.
- A focused button the caller draws in another place keeps focus: React moves its node, which loses focus, and gives focus back in a document but not in a shadow root; the group does (`keepFocus`), unless focus went elsewhere meanwhile. It refocuses the button in a microtask, and again a task later should the first be early (`keepFocus`), and without `preventScroll`.

## Tests

`roving-group.test.tsx` draws the group inside a real shadow root (`surface/render.fixture.tsx`), queries it by role, presses keys with `user-event`, redraws its buttons in a new order, and runs axe.
