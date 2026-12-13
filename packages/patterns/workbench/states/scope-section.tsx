import { Card } from "@loupe/ui";
import { Frame, States } from "@loupe/ui/workbench";
import { ScopeReset, ScopeSection } from "../../src/index.js";
import { MEMBERS, PAGE_MEMBERS, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/** ScopeSection: Select multiple's scopes and members, at the call site and at All on page, with Reset this scope at the card's foot. */
export function ScopeSectionStates() {
  const { say, Said } = useSaid();
  const calls = {
    onScope: (scope: string) => say(`scope ${scope}`),
    onToggle: (action: string, ids: readonly string[]) => say(`${action} ${ids.join(", ")}`),
    onHover: () => {},
  };
  const onReset = () => say("reset this scope");
  const selected = MEMBERS.members[2]?.id ?? "";
  const allIn = { ...MEMBERS, members: MEMBERS.members.map((member) => ({ ...member, out: false, tag: null })), reset: { ...MEMBERS.reset, enabled: false } };
  return (
    <States>
      <Frame title="ScopeSection: at this call site, one Instance left out, Reset this scope at the card's foot">
        <Card variant="divided">
          <ScopeSection members={MEMBERS} selected={selected} words={WORDS.inspector} {...calls} />
          <ScopeReset reset={MEMBERS.reset} words={WORDS.inspector} onReset={onReset} />
        </Card>
      </Frame>
      <Frame title="ScopeSection: at this call site, every Instance in, folded, nothing to reset">
        <Card variant="divided">
          <ScopeSection members={allIn} selected={selected} words={WORDS.inspector} {...calls} />
          <ScopeReset reset={allIn.reset} words={WORDS.inspector} onReset={onReset} />
        </Card>
      </Frame>
      <Frame title="ScopeSection: at All on page, by call site, one partly left out, one on the server">
        <Card variant="divided">
          <ScopeSection members={PAGE_MEMBERS} selected={selected} words={WORDS.inspector} {...calls} />
          <ScopeReset reset={PAGE_MEMBERS.reset} words={WORDS.inspector} onReset={onReset} />
        </Card>
      </Frame>
      <Said />
    </States>
  );
}
