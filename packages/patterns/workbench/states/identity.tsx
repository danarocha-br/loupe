import { Button, Card } from "@loupe/ui";
import { Frame, States } from "@loupe/ui/workbench";
import { Identity } from "../../src/index.js";
import { GONE, IDENTITY, NOT_GENERATED, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/** Identity: the Inspector's head, from its where line, with what it is inside, its change numbers and tags; at 288, a long headline, where line and Inside, its elbows stretching with names that wrap; bare; not generated yet; and gone. */
export function IdentityStates() {
  const { say, Said } = useSaid();
  const bare = { ...IDENTITY, keys: [], tags: [], chips: [], crumbs: [] };
  return (
    <States>
      <Frame title="Identity: where it is written, its change numbers, its tags and chips, what it is inside">
        <Card look="divided">
          <Identity identity={IDENTITY} words={WORDS.inspector} onCrumb={(id) => say(`select ${id}`)} />
        </Card>
      </Frame>
      <Frame title="Identity at 288: a long headline, its change numbers wrapping with it" width={288}>
        <Card look="divided">
          <Identity
            identity={{
              ...bare,
              name: "Remove Caio from the workspace and revoke the invitation",
              keys: [1, 2, 3, 12],
              where: { file: "workspace-member-row-actions-menu.tsx", line: ":137 · use 2 of 3" },
              // Names too long for a line, so Inside's elbows stretch with them.
              crumbs: [
                { id: "actions", label: "WorkspaceMemberRowActionsMenuWithInvitationControls" },
                { id: "row", label: "WorkspaceMembersSettingsTableRow" },
                { id: "list", label: "MembersList" },
              ],
            }}
            words={WORDS.inspector}
            onCrumb={(id) => say(`select ${id}`)}
          />
        </Card>
      </Frame>
      <Frame title="Identity: nothing reaches it">
        <Card look="divided">
          <Identity identity={bare} words={WORDS.inspector} />
        </Card>
      </Frame>
      <Frame title="Identity: not generated yet, with the command">
        <Card look="divided">
          <Identity identity={{ ...bare, status: NOT_GENERATED, notGenerated: { tag: NOT_GENERATED, command: "npx loupe generate" } }} words={WORDS.inspector} />
        </Card>
      </Frame>
      <Frame title="Identity: gone, with its reset">
        <Card look="divided">
          <Identity
            identity={GONE}
            words={WORDS.inspector}
            actions={
              <Button onClick={() => say("reset this Instance")}>
                Reset this Instance
              </Button>
            }
          />
        </Card>
      </Frame>
      <Said />
    </States>
  );
}
