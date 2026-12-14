import { Example } from "@loupe/ui/workbench";
import { SiteCard } from "../../src/index.js";
import { BUTTON_GROUP, MENU_ITEM_GROUP } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** A component's call sites on the list card's own white, in its hue. */
function Sites({ group }: { group: typeof BUTTON_GROUP }) {
  return (
    <div className="wb-site" data-hue={group.hue}>
      {group.sites.map((site) => (
        <SiteCard key={site.anchor} site={site} onSite={(picked) => say(`select ${picked.label}`)} onInstance={(id) => say(`select ${id}`)} onHover={() => {}} />
      ))}
    </div>
  );
}

/** SiteCard's examples: a call site and its Instances, as an open row draws them. */
export const SITE_CARD_EXAMPLES = [
  <Example key="call-sites" title="Call sites" note="Two components' call sites, as their open rows draw them, each in its component's hue.">
    <Sites group={BUTTON_GROUP} />
    <Sites group={MENU_ITEM_GROUP} />
    <Said />
  </Example>,
];
