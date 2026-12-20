import { Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { ScopeReset, ScopeSection } from "../../src/index.js";
import { MEMBERS, PAGE_MEMBERS, PAGE_MEMBERS_LONG, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

const SELECTED = MEMBERS.members[2]?.id ?? "";

/** Every Instance at the call site in, so there is nothing to reset. */
const ALL_IN = { ...MEMBERS, members: MEMBERS.members.map((member) => ({ ...member, out: false, tag: null })), reset: { ...MEMBERS.reset, enabled: false } };

/** A scope's members over its Reset, as the Inspector's card holds them. */
function Scope({ members }: { members: typeof MEMBERS }) {
  return (
    <Card variant="divided">
      <ScopeSection
        members={members}
        selected={SELECTED}
        words={WORDS.inspector}
        onScope={(scope) => say(`scope ${scope}`)}
        onToggle={(action, ids) => say(`${action} ${ids.join(", ")}`)}
        onHover={() => {}}
      />
      <ScopeReset reset={members.reset} words={WORDS.inspector} onReset={() => say("reset this scope")} />
    </Card>
  );
}

/** ScopeSection's examples: Select multiple's scopes and members, at the call site and at All on page. */
export const SCOPE_SECTION_EXAMPLES = [
  <Example key="one-left-out" title="One left out" note="At this call site, with one Instance left out and Reset this scope at the card's foot.">
    <Scope members={MEMBERS} />
    <Said />
  </Example>,
  <Example key="every-instance-in" title="Every Instance in" note="At this call site, folded, with nothing to reset.">
    <Scope members={ALL_IN} />
    <Said />
  </Example>,
  <Example key="all-on-page" title="All on page" note="By call site, one partly left out and one on the server.">
    <Scope members={PAGE_MEMBERS} />
    <Said />
  </Example>,
  <Example key="long-names" title="Long names" note="All on page under a long scope name, at long call sites with long-named Instances: Narrow, the sites and the chips wrap inside the card.">
    <Scope members={PAGE_MEMBERS_LONG} />
    <Said />
  </Example>,
];
