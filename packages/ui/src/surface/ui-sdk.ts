// UI SDK's own base CSS, for the surface: the stylesheet's first layer, `ui-sdk` (ADR 0003, 0010).
// UI SDK writes two rules into the host's document, in its own `@layer ui-sdk` (`ui-sdk-hidden`
// and `ui-sdk-popover-reset`: core's foundation/platform/style.js and foundation/popups/popup.js).
// A document's styles never reach a shadow root, so inside the surface they are written here once,
// and no primitive undoes the browser's `[popover]` frame by itself.

/**
 * UI SDK's two rules, as the host gets them, widened from the parts it knows when it writes them
 * (`[data-slot="popover-content"]`, …) to every part, so a primitive added later (a Tooltip, a
 * Menu) needs nothing of its own:
 * - a part marked `hidden` stays hidden whatever a class says (`!important`, as in the host);
 * - a part shown as a `[popover]` loses the browser's frame, fill, inset and scrolling. In the first layer,
 *   so any rule of a primitive's, in a later layer, wins over it.
 *
 * Kept in step with UI SDK's pin: `ui-sdk.test.ts` reads both rules from the installed core.
 */
export const UI_SDK_CSS = `
:where([data-slot][hidden]:not([hidden="until-found"])) { display: none !important; }
:where([data-slot][popover]) { inset: auto; width: auto; height: auto; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: visible; color: inherit; background: none; }
`;
