import { CheckIcon, EyeIcon, Tag, type TagVariant, WarningIcon } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

/** The words each variant has in the Toolbar. */
const WORDS: Record<TagVariant, string> = {
  plain: "State prop",
  ok: "Supported",
  idle: "Held for review",
  dashed: "Not visible now",
  empty: "empty",
};

const VARIANTS: TagVariant[] = ["plain", "ok", "idle", "dashed", "empty"];

/** A Tag whose variant the reader presses, in the words that variant has in the Toolbar. */
export const TAG_PLAYGROUND = playground<{ variant: TagVariant }>({
  name: "Tag",
  controls: [{ prop: "variant", values: VARIANTS, default: "plain" }],
  render: ({ variant }) => <Tag variant={variant}>{WORDS[variant]}</Tag>,
  children: ({ variant }) => WORDS[variant],
});

/** Tag's examples: each variant, then as a status chip, its mark before its words. */
export const TAG_EXAMPLES = [
  <Example key="variants" title="Variants" note="The default variant is `plain`. One per thing a tag says: `plain` qualifies, `ok` went right, `idle` is set aside, `dashed` isn't there now, `empty` has nothing written. The words always say it too.">
    <Variants>
      <Variant>
        <Tag variant="plain">State prop</Tag>
      </Variant>
      <Variant>
        <Tag variant="ok">Supported</Tag>
      </Variant>
      <Variant>
        <Tag variant="idle">Held for review</Tag>
      </Variant>
      <Variant>
        <Tag variant="dashed">Not visible now</Tag>
      </Variant>
      <Variant>
        <Tag variant="empty">empty</Tag>
      </Variant>
    </Variants>
  </Example>,
  <Example key="with-a-mark" title="With a mark" note="No mark by default. `icon` sets a glyph at 12 or a Dot before the words, never read: the tag is then a status chip, its words in `label` and `ink-soft`. Supported with its tick, Not generated yet with its warning.">
    <Variants>
      <Variant>
        <Tag variant="ok" icon={<CheckIcon size={12} />}>
          Supported
        </Tag>
      </Variant>
      <Variant>
        <Tag icon={<WarningIcon size={12} />}>Not generated yet</Tag>
      </Variant>
      <Variant>
        <Tag icon={<EyeIcon size={12} />}>Inspect only</Tag>
      </Variant>
    </Variants>
  </Example>,
];
