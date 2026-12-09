import { Bar, BarOk, Button, CheckIcon } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

/** The words a bar says in the Toolbar: the undo offer's, and the copied toast's. */
const TITLES = ["Reset 3 Overrides", "Copied “Button variant in MemberRowMenu”"];
const DETAIL = "Paste it into your coding agent.";

type PlaygroundProps = { title: string; detail: string | false };

/** A Bar whose words the reader presses: its title, which it always has, and a detail or none. The code line is what a caller writes. */
export const BAR_PLAYGROUND = playground<PlaygroundProps>({
  name: "Bar",
  controls: [
    { prop: "title", values: TITLES, default: TITLES[0] as string, required: true },
    { prop: "detail", values: [false, DETAIL], default: false },
  ],
  render: ({ title, detail }) => <Bar title={title} detail={detail} />,
  children: () => "",
});

/** Bar's examples, one part each: its title, a detail, a lead and an action. */
export const BAR_EXAMPLES = [
  <Example key="title" title="Title" note="A bar always has a title: what happened, in one line where it fits, in the Title step. It has no live role and no timer: the caller's announcer says it, and the caller takes it away.">
    <Variants>
      <Variant label={'title="Reset 3 Overrides"'}>
        <Bar title="Reset 3 Overrides" />
      </Variant>
    </Variants>
  </Example>,
  <Example key="detail" title="Detail" note="No detail by default. `detail` puts a second line under the title, muted, and steps the title down to Body Strong, so the two lines fit the 48.">
    <Variants>
      <Variant label={'detail="Paste it into your coding agent."'}>
        <Bar title="Copied “Button variant in MemberRowMenu”" detail="Paste it into your coding agent." />
      </Variant>
    </Variants>
  </Example>,
  <Example key="lead" title="Lead" note="No lead by default. `lead` puts a glyph before the words, or `BarOk`, a tick on a round `ok` badge, for something that went right. It is decoration, hidden from a screen reader: the title says it.">
    <Variants>
      <Variant label="lead={<CheckIcon size={16} />}">
        <Bar lead={<CheckIcon size={16} />} title="Reset 3 Overrides" />
      </Variant>
      <Variant label="lead={<BarOk />}">
        <Bar lead={<BarOk />} title="Copied “Button variant in MemberRowMenu”" detail="Paste it into your coding agent." />
      </Variant>
    </Variants>
  </Example>,
  <Example key="action" title="Action" note="No action by default. `action` places the caller's own control at the right, 6px from the end: the round Undo, which Tab reaches, fills the 48, and the bar stays 48.">
    <Variants>
      <Variant label={'action={<Button round size="lg">Undo</Button>}'}>
        <Bar
          lead={<CheckIcon size={16} />}
          title="Reset 3 Overrides"
          action={
            <Button round size="lg" onClick={() => {}}>
              Undo
            </Button>
          }
        />
      </Variant>
    </Variants>
  </Example>,
];
