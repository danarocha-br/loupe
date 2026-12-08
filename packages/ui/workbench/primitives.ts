// Every primitive the workbench draws: its folder in `src/`, its name, its `.md` (states,
// ARIA and keys) and its states. `primitives.test.tsx` fails when a folder with a `.md` has
// no entry here, so a new primitive comes with its workbench page.

import ALERT_DIALOG_MD from "../src/alert-dialog/alert-dialog.md?raw";
import ANNOUNCER_MD from "../src/announcer/announcer.md?raw";
import BADGE_MD from "../src/badge/badge.md?raw";
import BAR_MD from "../src/bar/bar.md?raw";
import BUTTON_MD from "../src/button/button.md?raw";
import CARD_MD from "../src/card/card.md?raw";
import CHECKBOX_MD from "../src/checkbox/checkbox.md?raw";
import CHIP_GROUP_MD from "../src/chip-group/chip-group.md?raw";
import DOT_MD from "../src/dot/dot.md?raw";
import FIELD_MD from "../src/field/field.md?raw";
import FOLD_MD from "../src/fold/fold.md?raw";
import ICON_MD from "../src/icon/icon.md?raw";
import KBD_MD from "../src/kbd/kbd.md?raw";
import POPOVER_MD from "../src/popover/popover.md?raw";
import ROVING_GROUP_MD from "../src/roving-group/roving-group.md?raw";
import ROW_MD from "../src/row/row.md?raw";
import SWATCH_MD from "../src/swatch/swatch.md?raw";
import SWITCH_MD from "../src/switch/switch.md?raw";
import TAG_MD from "../src/tag/tag.md?raw";
import TOGGLE_MD from "../src/toggle/toggle.md?raw";
import TOOLTIP_MD from "../src/tooltip/tooltip.md?raw";
import { AlertDialogStates } from "./states/alert-dialog.js";
import { AnnouncerStates } from "./states/announcer.js";
import { BadgeStates } from "./states/badge.js";
import { BarStates } from "./states/bar.js";
import { ButtonStates } from "./states/button.js";
import { CardStates } from "./states/card.js";
import { CheckboxStates } from "./states/checkbox.js";
import { ChipGroupStates } from "./states/chip-group.js";
import { DotStates } from "./states/dot.js";
import { FieldStates } from "./states/field.js";
import { FoldStates } from "./states/fold.js";
import { IconStates } from "./states/icon.js";
import { KbdStates } from "./states/kbd.js";
import { PopoverStates } from "./states/popover.js";
import { RovingGroupStates } from "./states/roving-group.js";
import { RowStates } from "./states/row.js";
import { SwatchStates } from "./states/swatch.js";
import { SwitchStates } from "./states/switch.js";
import { TagStates } from "./states/tag.js";
import { ToggleStates } from "./states/toggle.js";
import { TooltipStates } from "./states/tooltip.js";
import type { Page } from "./shell/index.js";

/** In the order DESIGN.md's Layers lists them: the controls, the marks, the surfaces, the icons, the announcer. */
export const PRIMITIVES: Page[] = [
  { id: "chip-group", name: "ChipGroup", doc: CHIP_GROUP_MD, States: ChipGroupStates },
  { id: "roving-group", name: "RovingGroup", doc: ROVING_GROUP_MD, States: RovingGroupStates },
  { id: "fold", name: "Fold", doc: FOLD_MD, States: FoldStates },
  { id: "button", name: "Button", doc: BUTTON_MD, States: ButtonStates },
  { id: "toggle", name: "Toggle", doc: TOGGLE_MD, States: ToggleStates },
  { id: "switch", name: "Switch", doc: SWITCH_MD, States: SwitchStates },
  { id: "checkbox", name: "Checkbox", doc: CHECKBOX_MD, States: CheckboxStates },
  { id: "field", name: "Field", doc: FIELD_MD, States: FieldStates },
  { id: "popover", name: "Popover", doc: POPOVER_MD, States: PopoverStates },
  { id: "tooltip", name: "Tooltip", doc: TOOLTIP_MD, States: TooltipStates },
  { id: "alert-dialog", name: "AlertDialog", doc: ALERT_DIALOG_MD, States: AlertDialogStates },
  { id: "tag", name: "Tag", doc: TAG_MD, States: TagStates },
  { id: "dot", name: "Dot", doc: DOT_MD, States: DotStates },
  { id: "swatch", name: "Swatch", doc: SWATCH_MD, States: SwatchStates },
  { id: "badge", name: "Badge", doc: BADGE_MD, States: BadgeStates },
  { id: "kbd", name: "Kbd", doc: KBD_MD, States: KbdStates },
  { id: "card", name: "Card", doc: CARD_MD, States: CardStates, bare: true },
  { id: "row", name: "Row", doc: ROW_MD, States: RowStates, bare: true },
  { id: "bar", name: "Bar", doc: BAR_MD, States: BarStates },
  { id: "icon", name: "Icon", doc: ICON_MD, States: IconStates },
  { id: "announcer", name: "Announcer", doc: ANNOUNCER_MD, States: AnnouncerStates },
];
