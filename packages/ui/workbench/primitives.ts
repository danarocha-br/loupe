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
import COLLAPSIBLE_MD from "../src/collapsible/collapsible.md?raw";
import DOT_MD from "../src/dot/dot.md?raw";
import FIELD_MD from "../src/field/field.md?raw";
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
import { ALERT_DIALOG_EXAMPLES, ALERT_DIALOG_PLAYGROUND } from "./states/alert-dialog.js";
import { ANNOUNCER_EXAMPLES } from "./states/announcer.js";
import { BADGE_EXAMPLES, BADGE_PLAYGROUND } from "./states/badge.js";
import { BAR_EXAMPLES, BAR_PLAYGROUND } from "./states/bar.js";
import { BUTTON_EXAMPLES, BUTTON_PLAYGROUND } from "./states/button.js";
import { CARD_EXAMPLES, CARD_PLAYGROUND } from "./states/card.js";
import { CHECKBOX_EXAMPLES, CHECKBOX_PLAYGROUND } from "./states/checkbox.js";
import { CHIP_GROUP_EXAMPLES, CHIP_GROUP_PLAYGROUND } from "./states/chip-group.js";
import { COLLAPSIBLE_EXAMPLES, COLLAPSIBLE_PLAYGROUND } from "./states/collapsible.js";
import { DOT_EXAMPLES, DOT_PLAYGROUND } from "./states/dot.js";
import { FIELD_EXAMPLES, FIELD_PLAYGROUND } from "./states/field.js";
import { ICON_EXAMPLES, ICON_PLAYGROUND } from "./states/icon.js";
import { KBD_EXAMPLES } from "./states/kbd.js";
import { POPOVER_EXAMPLES } from "./states/popover.js";
import { ROVING_GROUP_EXAMPLES } from "./states/roving-group.js";
import { ROW_EXAMPLES, ROW_PLAYGROUND } from "./states/row.js";
import { SWATCH_EXAMPLES, SWATCH_PLAYGROUND } from "./states/swatch.js";
import { SWITCH_EXAMPLES, SWITCH_PLAYGROUND } from "./states/switch.js";
import { TAG_EXAMPLES, TAG_PLAYGROUND } from "./states/tag.js";
import { TOGGLE_EXAMPLES, TOGGLE_PLAYGROUND } from "./states/toggle.js";
import { TOOLTIP_EXAMPLES, TOOLTIP_PLAYGROUND } from "./states/tooltip.js";
import type { Page } from "./shell/index.js";

/** In the order DESIGN.md's Layers lists them, by the nav's groups: the controls, the overlays, the marks, the surfaces, the icons and the announcer. */
export const PRIMITIVES: Page[] = [
  { id: "chip-group", group: "Controls", name: "ChipGroup", doc: CHIP_GROUP_MD, playground: CHIP_GROUP_PLAYGROUND, examples: CHIP_GROUP_EXAMPLES },
  { id: "roving-group", group: "Controls", name: "RovingGroup", doc: ROVING_GROUP_MD, examples: ROVING_GROUP_EXAMPLES },
  { id: "collapsible", group: "Controls", name: "Collapsible", doc: COLLAPSIBLE_MD, playground: COLLAPSIBLE_PLAYGROUND, examples: COLLAPSIBLE_EXAMPLES },
  { id: "button", group: "Controls", name: "Button", doc: BUTTON_MD, playground: BUTTON_PLAYGROUND, examples: BUTTON_EXAMPLES },
  { id: "toggle", group: "Controls", name: "Toggle", doc: TOGGLE_MD, playground: TOGGLE_PLAYGROUND, examples: TOGGLE_EXAMPLES },
  { id: "switch", group: "Controls", name: "Switch", doc: SWITCH_MD, playground: SWITCH_PLAYGROUND, examples: SWITCH_EXAMPLES },
  { id: "checkbox", group: "Controls", name: "Checkbox", doc: CHECKBOX_MD, playground: CHECKBOX_PLAYGROUND, examples: CHECKBOX_EXAMPLES },
  { id: "field", group: "Controls", name: "Field", doc: FIELD_MD, playground: FIELD_PLAYGROUND, examples: FIELD_EXAMPLES },
  { id: "popover", group: "Overlays", name: "Popover", doc: POPOVER_MD, examples: POPOVER_EXAMPLES, preview: "Open" },
  { id: "tooltip", group: "Overlays", name: "Tooltip", doc: TOOLTIP_MD, playground: TOOLTIP_PLAYGROUND, examples: TOOLTIP_EXAMPLES, preview: "Open" },
  { id: "alert-dialog", group: "Overlays", name: "AlertDialog", doc: ALERT_DIALOG_MD, playground: ALERT_DIALOG_PLAYGROUND, examples: ALERT_DIALOG_EXAMPLES, preview: "Static" },
  { id: "tag", group: "Marks", name: "Tag", doc: TAG_MD, playground: TAG_PLAYGROUND, examples: TAG_EXAMPLES },
  { id: "dot", group: "Marks", name: "Dot", doc: DOT_MD, playground: DOT_PLAYGROUND, examples: DOT_EXAMPLES },
  { id: "swatch", group: "Marks", name: "Swatch", doc: SWATCH_MD, playground: SWATCH_PLAYGROUND, examples: SWATCH_EXAMPLES },
  { id: "badge", group: "Marks", name: "Badge", doc: BADGE_MD, playground: BADGE_PLAYGROUND, examples: BADGE_EXAMPLES },
  { id: "kbd", group: "Marks", name: "Kbd", doc: KBD_MD, examples: KBD_EXAMPLES },
  { id: "card", group: "Surfaces", name: "Card", doc: CARD_MD, playground: CARD_PLAYGROUND, examples: CARD_EXAMPLES, bare: true },
  { id: "row", group: "Surfaces", name: "Row", doc: ROW_MD, playground: ROW_PLAYGROUND, examples: ROW_EXAMPLES, bare: true },
  { id: "bar", group: "Surfaces", name: "Bar", doc: BAR_MD, playground: BAR_PLAYGROUND, examples: BAR_EXAMPLES },
  { id: "icon", group: "Icons and announcements", name: "Icon", doc: ICON_MD, playground: ICON_PLAYGROUND, examples: ICON_EXAMPLES },
  { id: "announcer", group: "Icons and announcements", name: "Announcer", doc: ANNOUNCER_MD, examples: ANNOUNCER_EXAMPLES },
];
