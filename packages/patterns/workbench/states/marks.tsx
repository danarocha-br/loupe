import { Example, Variants } from "@loupe/ui/workbench";
import { Breakable, ChangeKey, HeldValues, hovering, Keys, Meta, StatusChip, TagChip } from "../../src/index.js";
import { HELD, LIST_SUMMARY, STATUSES, TAGS, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** The marks the patterns share: change numbers, status chips, tags, names that break, held values, a count, a hue. */
export const MARKS_EXAMPLES = [
  <Example key="change-numbers" title="Change numbers" note="An Instance's change numbers, then a disabled `ChangeKey`: what it numbers isn't mounted.">
    <Variants>
      <Keys keys={[1, 2, 12]} words={WORDS.inspector} />
      <ChangeKey n={3} words={WORDS.inspector} disabled />
    </Variants>
  </Example>,
  <Example key="status-chips" title="Status chips" note="Supported with its tick, Inspect only, Not generated yet, and a plain status.">
    <Variants>
      {STATUSES.map((status) => (
        <StatusChip key={status.text} status={status} />
      ))}
    </Variants>
  </Example>,
  <Example key="tags" title="Tags" note="Each kind of `TagChip` in its variant.">
    <Variants>
      {TAGS.map((tag) => (
        <TagChip key={tag.kind} tag={tag} />
      ))}
    </Variants>
  </Example>,
  <Example key="breakable" title="Breakable name" note="A name that breaks only between its words.">
    <Variants>
      <p className="wb-name">
        <Breakable text="AlertDialogContent" />
      </p>
    </Variants>
  </Example>,
  <Example key="held-values" title="Held values" note="What a held record would set.">
    <Variants>
      <HeldValues values={HELD[0]?.values ?? []} />
    </Variants>
  </Example>,
  <Example key="count" title="Count" note="A card head's `Meta`.">
    <Variants>
      <Meta>{LIST_SUMMARY}</Meta>
    </Variants>
  </Example>,
  <Example key="hovering" title="Hover to outline" note="`hovering()`: point at or focus the button to outline what it names.">
    <Variants>
      <button type="button" {...hovering((ids) => say(ids.length ? `outline ${ids.join(", ")}` : "outline none"), ["button-1", "button-2"])}>
        Two Instances
      </button>
    </Variants>
    <Said />
  </Example>,
];
