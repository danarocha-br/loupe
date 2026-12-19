// Every pattern the workbench draws: its folder in `src/`, its name, its `.md` (states, ARIA
// and keys) and its examples. `patterns.test.tsx` fails when a folder with a `.md` has no entry
// here, so a new pattern comes with its workbench page. Each is drawn bare, on the panel's
// ground, as the Toolbar draws it: a pattern that is a card brings its own, and one that sits in
// the Inspector's divided card draws that card in its examples.

import type { Page } from "@loupe/ui/workbench";
import CHANGE_LIST_MD from "../src/change-list/change-list.md?raw";
import COMMAND_MD from "../src/command/command.md?raw";
import COPY_FLOW_MD from "../src/copy-flow/copy-flow.md?raw";
import FLAGS_CARD_MD from "../src/flags-card/flags-card.md?raw";
import FOOTER_MD from "../src/footer/footer.md?raw";
import GROUP_ROW_MD from "../src/group-row/group-row.md?raw";
import HEADER_MD from "../src/header/header.md?raw";
import HELD_FOR_REVIEW_MD from "../src/held-for-review/held-for-review.md?raw";
import IDENTITY_MD from "../src/identity/identity.md?raw";
import INSPECT_ONLY_MD from "../src/inspect-only/inspect-only.md?raw";
import INTERACTION_MD from "../src/interaction/interaction.md?raw";
import LAUNCHER_MD from "../src/launcher/launcher.md?raw";
import LEGEND_MD from "../src/legend/legend.md?raw";
import MARKS_MD from "../src/marks/marks.md?raw";
import NO_GROUP_MD from "../src/no-group/no-group.md?raw";
import NOTICE_MD from "../src/notice/notice.md?raw";
import ON_THIS_PAGE_MD from "../src/on-this-page/on-this-page.md?raw";
import PAGE_MAP_MD from "../src/page-map/page-map.md?raw";
import PAGE_MARKS_MD from "../src/page-marks/page-marks.md?raw";
import PROP_ROW_MD from "../src/prop-row/prop-row.md?raw";
import SCOPE_SECTION_MD from "../src/scope-section/scope-section.md?raw";
import SHEET_MD from "../src/sheet/sheet.md?raw";
import SITE_CARD_MD from "../src/site-card/site-card.md?raw";
import START_CARD_MD from "../src/start-card/start-card.md?raw";
import { CHANGE_LIST_EXAMPLES } from "./states/change-list.js";
import { COMMAND_EXAMPLES } from "./states/command.js";
import { COPY_FLOW_EXAMPLES } from "./states/copy-flow.js";
import { FLAGS_CARD_EXAMPLES } from "./states/flags-card.js";
import { FOOTER_EXAMPLES } from "./states/footer.js";
import { GROUP_ROW_EXAMPLES } from "./states/group-row.js";
import { HEADER_EXAMPLES } from "./states/header.js";
import { HELD_FOR_REVIEW_EXAMPLES } from "./states/held-for-review.js";
import { IDENTITY_EXAMPLES } from "./states/identity.js";
import { INSPECT_ONLY_EXAMPLES } from "./states/inspect-only.js";
import { INTERACTION_EXAMPLES } from "./states/interaction.js";
import { LAUNCHER_EXAMPLES } from "./states/launcher.js";
import { LEGEND_EXAMPLES } from "./states/legend.js";
import { MARKS_EXAMPLES } from "./states/marks.js";
import { NO_GROUP_EXAMPLES } from "./states/no-group.js";
import { NOTICE_EXAMPLES } from "./states/notice.js";
import { ON_THIS_PAGE_EXAMPLES, OnThisPagePreview } from "./states/on-this-page.js";
import { PAGE_MAP_EXAMPLES } from "./states/page-map.js";
import { PAGE_MARKS_EXAMPLES } from "./states/page-marks.js";
import { PROP_ROW_EXAMPLES } from "./states/prop-row.js";
import { SCOPE_SECTION_EXAMPLES } from "./states/scope-section.js";
import { SHEET_EXAMPLES } from "./states/sheet.js";
import { SITE_CARD_EXAMPLES } from "./states/site-card.js";
import { START_CARD_EXAMPLES } from "./states/start-card.js";

/** In the order DESIGN.md's Layers lists them, by the nav's groups: the Inspector's, the list's, the notices and the flags, the panel's chrome, the shell, and the marks, the page's and those the patterns share. */
export const PATTERNS: Page[] = [
  { id: "identity", group: "Inspector", name: "Identity", doc: IDENTITY_MD, examples: IDENTITY_EXAMPLES, bare: true },
  { id: "scope-section", group: "Inspector", name: "ScopeSection", doc: SCOPE_SECTION_MD, examples: SCOPE_SECTION_EXAMPLES, bare: true },
  { id: "prop-row", group: "Inspector", name: "PropRow", doc: PROP_ROW_MD, examples: PROP_ROW_EXAMPLES, bare: true },
  { id: "legend", group: "Inspector", name: "Legend", doc: LEGEND_MD, examples: LEGEND_EXAMPLES, bare: true },
  { id: "inspect-only", group: "Inspector", name: "InspectOnly", doc: INSPECT_ONLY_MD, examples: INSPECT_ONLY_EXAMPLES, bare: true },
  { id: "no-group", group: "Inspector", name: "NoGroup", doc: NO_GROUP_MD, examples: NO_GROUP_EXAMPLES, bare: true },
  { id: "start-card", group: "List", name: "StartCard", doc: START_CARD_MD, examples: START_CARD_EXAMPLES, bare: true },
  { id: "held-for-review", group: "List", name: "HeldForReview", doc: HELD_FOR_REVIEW_MD, examples: HELD_FOR_REVIEW_EXAMPLES, bare: true },
  { id: "change-list", group: "List", name: "ChangeList", doc: CHANGE_LIST_MD, examples: CHANGE_LIST_EXAMPLES, bare: true },
  { id: "on-this-page", group: "List", name: "OnThisPage", doc: ON_THIS_PAGE_MD, examples: ON_THIS_PAGE_EXAMPLES, bare: true, preview: OnThisPagePreview },
  { id: "page-map", group: "List", name: "PageMap", doc: PAGE_MAP_MD, examples: PAGE_MAP_EXAMPLES, bare: true },
  { id: "group-row", group: "List", name: "GroupRow", doc: GROUP_ROW_MD, examples: GROUP_ROW_EXAMPLES, bare: true },
  { id: "site-card", group: "List", name: "SiteCard", doc: SITE_CARD_MD, examples: SITE_CARD_EXAMPLES, bare: true },
  { id: "interaction", group: "List", name: "AppearsOnInteraction", doc: INTERACTION_MD, examples: INTERACTION_EXAMPLES, bare: true },
  { id: "notice", group: "Notices and flags", name: "Notice", doc: NOTICE_MD, examples: NOTICE_EXAMPLES, bare: true },
  { id: "command", group: "Notices and flags", name: "CommandLine", doc: COMMAND_MD, examples: COMMAND_EXAMPLES, bare: true },
  { id: "flags-card", group: "Notices and flags", name: "FlagsCard", doc: FLAGS_CARD_MD, examples: FLAGS_CARD_EXAMPLES, bare: true },
  { id: "header", group: "Panel chrome", name: "PanelHeader", doc: HEADER_MD, examples: HEADER_EXAMPLES, bare: true },
  { id: "footer", group: "Panel chrome", name: "PanelFooter", doc: FOOTER_MD, examples: FOOTER_EXAMPLES, bare: true },
  { id: "copy-flow", group: "Panel chrome", name: "Copy Proposal", doc: COPY_FLOW_MD, examples: COPY_FLOW_EXAMPLES, bare: true },
  { id: "launcher", group: "Shell", name: "LauncherPill", doc: LAUNCHER_MD, examples: LAUNCHER_EXAMPLES, bare: true },
  { id: "sheet", group: "Shell", name: "Sheet", doc: SHEET_MD, examples: SHEET_EXAMPLES, bare: true },
  { id: "page-marks", group: "Marks", name: "Page marks", doc: PAGE_MARKS_MD, examples: PAGE_MARKS_EXAMPLES, bare: true },
  { id: "marks", group: "Marks", name: "Marks", doc: MARKS_MD, examples: MARKS_EXAMPLES, bare: true },
];
