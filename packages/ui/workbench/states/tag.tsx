import { CheckIcon, EyeIcon, Tag, type TagLook, WarningIcon } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

/** The words each look has in the Toolbar. */
const WORDS: Record<TagLook, string> = {
  plain: "State prop",
  ok: "Supported",
  idle: "Held for review",
  dashed: "Not visible now",
  empty: "empty",
};

const LOOKS: TagLook[] = ["plain", "ok", "idle", "dashed", "empty"];

/** A Tag whose look the reader presses, in the words that look has in the Toolbar. */
export const TAG_PLAYGROUND = playground<{ look: TagLook }>({
  name: "Tag",
  controls: [{ prop: "look", values: LOOKS, default: "plain" }],
  render: ({ look }) => <Tag look={look}>{WORDS[look]}</Tag>,
  children: ({ look }) => WORDS[look],
});

/** Tag's examples: each look, then as a status chip, its mark before its words. */
export const TAG_EXAMPLES = [
  <Example key="looks" title="Looks" note="The default look is `plain`. One per thing a tag says: `plain` qualifies, `ok` went right, `idle` is set aside, `dashed` isn't there now, `empty` has nothing written. The words always say it too.">
    <Variants>
      <Variant label={'look="plain"'}>
        <Tag>State prop</Tag>
      </Variant>
      <Variant label={'look="ok"'}>
        <Tag look="ok">Supported</Tag>
      </Variant>
      <Variant label={'look="idle"'}>
        <Tag look="idle">Held for review</Tag>
      </Variant>
      <Variant label={'look="dashed"'}>
        <Tag look="dashed">Not visible now</Tag>
      </Variant>
      <Variant label={'look="empty"'}>
        <Tag look="empty">empty</Tag>
      </Variant>
    </Variants>
  </Example>,
  <Example key="with-a-mark" title="With a mark" note="No mark by default. `icon` sets a glyph at 12 or a Dot before the words, never read: the tag is then a status chip, its words in `label` and `ink-soft`. Supported with its tick, Not generated yet with its warning.">
    <Variants>
      <Variant label={'look="ok" icon={<CheckIcon />}'}>
        <Tag look="ok" icon={<CheckIcon size={12} />}>
          Supported
        </Tag>
      </Variant>
      <Variant label="icon={<WarningIcon />}">
        <Tag icon={<WarningIcon size={12} />}>Not generated yet</Tag>
      </Variant>
      <Variant label="icon={<EyeIcon />}">
        <Tag icon={<EyeIcon size={12} />}>Inspect only</Tag>
      </Variant>
    </Variants>
  </Example>,
];
