# RovingGroup

A toolbar of buttons laid out in two dimensions: one Tab stop between them, and all four arrows in the order they're drawn. The page map draws it, its blocks being the buttons (ADR 0006).

UI SDK's own Toolbar moves on one axis, so this is built from core's behaviours, as UI SDK's docs build one: `definePrimitive` with `createRovingFocus` on both axes, and `keepFocus` for a button its caller moves (ADR 0003). It draws nothing of its own.

## Usage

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

## Properties

`RovingGroup`, the toolbar:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | | The toolbar's accessible name. |
| `children` | `ReactNode` | | Its buttons, at any depth inside it. |
| Other props, `data-*` | | | Passed through to its `div` (`onMouseLeave`, `data-page-map`). |

`RovingButton`, one button:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `value` | `string` | | Which button this is, for the group. The Tab stop and the arrows know it by this, whatever its words, so a button keeps the stop through a change of its name. It isn't written to the element. |
| Other props, `data-*` | | | Passed through to its `<button type="button">` (`onClick`, `onFocus`, `style`, `title`). Its `tabIndex` is the group's. |

## States

It draws nothing of its own, so it has no `.css` and adds nothing to `styles.ts`. UI SDK marks the parts `data-slot="roving-group"` and `data-slot="roving-group-button"`; the caller styles its own attributes.

| What | Where |
| --- | --- |
| The Tab stop | `tabindex="0"` on one button, `-1` on the rest. |
| Focus | The browser's `:focus-visible`, which the caller draws. |

## ARIA and keys

- The group is `role="toolbar"`, named by `label`. Its buttons are native buttons, in the DOM in the order the arrows take them.
- **Tab** reaches one button: the one last focused, by a key, or by a press where the browser focuses what it presses (Safari doesn't), else the first drawn. The group decides that again after each render, so it stays on the first while the caller draws the buttons in a new order, and it moves to the first when the button that held it goes (and back if it returns).
- **Right** and **Down** go to the next button drawn, **Left** and **Up** to the one before, **Home** and **End** to the first and the last. Nothing past an end: the key leaves focus where it is. Left and Right follow the text direction, as UI SDK's do; the surface is always left to right (`ground.ts`), so there Left is always back.
- A key held with **Alt**, **Control**, **Meta** or **Shift** is the browser's (Alt and Left is Back), and so is a key the caller's own `onKeyDown` prevents.
- **Enter** and **Space** press the button, as a click.
- A focused button the caller draws in another place keeps focus: React moves its node, which loses focus, and gives focus back in a document but not in a shadow root. The group reads which button has focus as it renders, and after the commit, only if that button lost it, gives it back (`keepFocus`): a microtask later, and again a task later, unless focus went to another element first. It refocuses without `preventScroll`, which `keepFocus` doesn't take.

## Inside a shadow root

Core checks a focus it moved with `ownerDocument.activeElement`, which in a shadow root is the host, never the button. So an arrow's move also takes core's path for a button not yet focusable: it keeps the move pending a task, then drops it, seeing focus is no longer where the press left it. Focus has already moved by then, so nothing shows; the tests in the surface hold it, should a UI SDK upgrade change that path.

## Tests

`roving-group.test.tsx` draws the group inside a real shadow root (`surface/render.fixture.tsx`), queries it by role, presses keys with `user-event`, redraws its buttons in a new order, and runs axe.
