// Loupe's primitives (ADR 0003, 0010; Loupe's DESIGN.md "Layers"). Each lives in its own
// folder: the component, its CSS, its tests and a `.md` of its states, ARIA and keys.
//
// The package boundary: nothing here imports Loupe, only this package, React and UI SDK
// (`boundary.test.ts`); nothing in Loupe imports UI SDK, only this package's entries
// (Loupe's `src/toolbar/layers.test.ts`).

export { AlertDialog, AlertDialogClose, type AlertDialogCloseProps, type AlertDialogProps } from "./alert-dialog/alert-dialog.js";
export { type Announce, type AnnounceOptions, Announcer, type Politeness, useAnnounce, useAnnounceChange } from "./announcer/announcer.js";
export { Badge, type BadgeProps } from "./badge/badge.js";
export { Bar, BarOk, type BarProps } from "./bar/bar.js";
export { Button, type ButtonVariant, type ButtonProps, type ButtonSize, variantAttributes } from "./button/button.js";
export { Card, CardHead, type CardHeadProps, type CardVariant, type CardProps } from "./card/card.js";
export { Checkbox, type CheckboxChecked, type CheckboxProps } from "./checkbox/checkbox.js";
export { Chip, ChipGroup, type ChipGroupProps, type ChipProps, focusChipGroup } from "./chip-group/chip-group.js";
export { Collapsible, CollapsiblePanel, type CollapsiblePanelProps, type CollapsibleProps, CollapsibleTrigger, type CollapsibleTriggerProps } from "./collapsible/collapsible.js";
export { Dot, type DotProps, type DotTone } from "./dot/dot.js";
export { Field, type FieldVariant, type FieldProps, focusField } from "./field/field.js";
export * from "./icon/icon.js";
export { Kbd, type KbdProps } from "./kbd/kbd.js";
export { Popover, PopoverPanel, type PopoverPanelProps, type PopoverProps, PopoverTrigger, type PopoverTriggerProps } from "./popover/popover.js";
export { RovingButton, type RovingButtonProps, RovingGroup, type RovingGroupProps } from "./roving-group/roving-group.js";
export { Row, RowAction, RowLine, type RowVariant, RowMeta, RowName, type RowNameProps, type RowProps, RowValue } from "./row/row.js";
export { Swatch, type SwatchVariant, type SwatchProps } from "./swatch/swatch.js";
export { Switch, type SwitchProps } from "./switch/switch.js";
export { Tag, type TagVariant, type TagProps } from "./tag/tag.js";
export { Toggle, type ToggleProps } from "./toggle/toggle.js";
export { Tooltip, type TooltipProps } from "./tooltip/tooltip.js";
// The CSS is `./styles.js`'s, apart, so the collapsed pill loads none of the components.
export { PRIMITIVES_CSS } from "./styles.js";
