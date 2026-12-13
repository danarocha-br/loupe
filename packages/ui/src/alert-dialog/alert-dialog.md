# AlertDialog

A question that waits for its answer before anything else on the page can be used, such as a confirm before a reset: the list's Reset all.

UI SDK's `@ui-sdk/react/alert-dialog`, always modal, shown in the browser's top layer inside the surface's shadow root, behind Loupe's own interface: one component that the caller keeps open, and its answers. It draws as the popover's tile, its question over a sentence, what it lists and its answers.

## Usage

```tsx
<AlertDialog
  open={open}
  onOpenChange={(next, answer) => {
    if (answer === "confirm") clear();
    setOpen(next);
  }}
  heading="Discard these drafts?"
  sentence="2 drafts and 1 note go back to their last saved copy."
  returnFocus={opener}
  actions={
    <>
      <AlertDialogClose>Cancel</AlertDialogClose>
      <AlertDialogClose variant="primary" value="confirm">Discard</AlertDialogClose>
    </>
  }
>
  <ul>…</ul>
</AlertDialog>
```

There is no trigger part: the control that opens it sets `open`, and takes `aria-haspopup="dialog"` and `aria-expanded` itself.

## Properties

`AlertDialog`:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `open` | `boolean` | | The caller keeps the state. |
| `onOpenChange` | `(open, answer) => void` | | Escape, or a Close part, asks to close it; `answer` is that part's `value`, and none for Escape. A press outside never closes it. |
| `heading` | `ReactNode` | | The question, an `h2`, which names it. |
| `sentence` | `ReactNode` | | What answering does, a paragraph, which describes it. |
| `actions` | `ReactNode` | | Its answers, `AlertDialogClose` parts, the least destructive first: it opens with focus on the first. |
| `children` | `ReactNode` | | What it lists, between the sentence and the answers. When the caller caps the box's height, this part scrolls and the answers stay pinned at the foot. |
| `container` | `Element` | in place | The element it renders into, in the surface's shadow root, so its DOM stands apart from what opened it. |
| `returnFocus` | `RefObject<HTMLElement \| null>` | what had focus as it opened | Where focus goes when it closes with focus inside it. UI SDK reads it after the caller's closing render, so an answer can point it at what that render drew (an Undo). While it holds nothing, focus goes back to what had it as the dialog opened. |
| `className` | `string` | | Places it. It knows no anchor: `alert-dialog.css` centres it in the window (`inset: 0; margin: auto`, which the surface's `ui-sdk` layer's `[popover]` reset takes off the browser's own rules), and its caller's class stands it anywhere else (over a footer). |
| `static` | `boolean` | `false` | Draws it open as it stands, in place. See below. |
| `data-*` | | | Passed to the box. |

`static` draws it with no top layer, nothing made inert and no focus moved. It takes no `open`, `onOpenChange`, `container` or `returnFocus`: nothing opens or closes it. For a workbench's frame, where the page around it must stay usable. It is an `alertdialog` named by its heading and described by its sentence, as the live one is, but not `aria-modal`: nothing around it is inert, and a screen reader would hide the page around it. A pattern's workbench draws its own static frames with it, since a pattern can't reach UI SDK.

`AlertDialogClose`, an answer: pressing it closes the dialog and reports its `value`.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `value` | `string` | | What `onOpenChange` reports as the answer. |
| `variant` | `primary` `secondary` `soft` `select` `tool` | `secondary` | It draws as a Button. |
| `size` | `md` `lg` | the variant's own | |

## States

| Attribute | Set by | Draws |
| --- | --- | --- |
| `data-alert-dialog` | AlertDialog | The `tile` box, 14px in, `3xl` (22px) corners, the `popover` lift, whose ring is the `edge`: the popover's look. A column, 8px between its parts. The browser's own `[popover]` frame and fill are undone by the surface's `ui-sdk` layer; it stands centred in the window, or where the caller puts it. Capped lower than even its question and answers (a large text size in a low window), it scrolls as a whole and opens at its end, on what it lists and its answers, the question above them: its parts run from the end (`column-reverse`, where a box's scroll starts) and `order` puts them back, so they draw and read top to bottom as the document has them. Where it fits, nothing scrolls. |
| `data-alert-dialog-heading` | AlertDialog | The question in Title type, `ink`. |
| `data-alert-dialog-sentence` | AlertDialog | The sentence in Body type, `muted`. |
| `data-alert-dialog-body` | AlertDialog | What it lists. It takes the room left and scrolls when the box is capped, and while it scrolls it is a tab stop (`tabindex="0"`), a `group` named by the heading, so the keyboard can scroll it too and it draws the surface's focus ring, inside its edge, since the answers stand flush under it and a caller may run it to the box's edges. Focused, it keeps the stop when it comes to fit, so focus never falls out of the dialog, and measures again as focus leaves it, dropping a stop it no longer needs. Drawn only with children. |
| `data-alert-dialog-actions` | AlertDialog | The answers at the box's end, 6px apart, 12px under what is over them, wrapping on a narrow window. Pinned at the box's foot as it scrolls, on the `tile`, which reaches the box's edges under them, so focus moving between them (UI SDK's, without scrolling) is never out of sight. |
| `data-alert-dialog-close` | AlertDialogClose | Marks an answer; Button's `data-variant` and `data-size` draw it. |
| `data-static` | AlertDialog | Drawn static. Nothing is drawn against it. |
| `data-open`, `data-closed` | UI SDK | While open, and while closed. Nothing is drawn against them yet. |

Under forced colours, which drop the lift, the box keeps a 1px border they draw.

## ARIA and keys

- An `alertdialog`, named by its heading (`aria-labelledby`) and described by its sentence (`aria-describedby`).
- **Always modal.** While it stands, everything else on the page is `inert`: inside the shadow root, everything beside the dialog's line of ancestors, and outside it, the host's own page, since UI SDK walks out through the shadow root to the body. UI SDK makes the page inert after the dialog's first paint, and restores it exactly as it closes. Scrolling is locked.
- **Live regions stay live**, the surface's Announcer among them. UI SDK spares the document's live regions, but looks for them in the document alone, so the dialog passes it the ones in its own shadow root (`persistentElements`), read once as it opens. A live region keeps its ancestors live too: a caller keeps any out of what it means to block.
- **No backdrop.** Nothing dims the page by default: the caller says what is out of reach, as it wants (a dimmed list keyed on `[inert]`).
- **Focus** starts on the first Close part, the least destructive answer (Cancel). Opened by touch, the box itself takes it, so no on-screen keyboard comes up. Tab and Shift+Tab cycle among its answers, and through what it lists while that scrolls, where the arrow keys scroll it.
- **Escape** closes it and returns focus to `returnFocus`, else to what had focus as it opened. A press outside does nothing. UI SDK takes the key at the document, after the window's capture: a caller with a window-level Escape of its own, which would act on the same key, holds it back while the dialog stands, as it does for Popover.
- **An answer** closes it with its `value`, and focus goes to `returnFocus` read after the caller's closing render.

## Outside the shadow root

UI SDK writes its `[popover]` reset (`ui-sdk-popover-reset`) and the scroll lock into the host's document, never a shadow root: neither changes how the box draws. The reset inside the shadow root is the surface's `ui-sdk` layer's, written once for every `[data-slot]` part (Popover's `.md` says how), not `alert-dialog.css`'s; it drops the browser's centring along with its frame, which `alert-dialog.css` gives back.

## Tests

`alert-dialog.test.tsx` draws it inside a real shadow root, by role (`alertdialog` by name), with `user-event` and axe: Cancel focused as it opens; the page made inert (the app's page outside the shadow root included) and restored; the surface's live regions kept live; Escape closing it with focus back on the trigger; an answer reported, with focus on what the closing render drew; a press outside leaving it open; its container, modal there too; and the static drawing, with nothing inert and no axe violation.
