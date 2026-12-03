import { CheckIcon, EyeIcon, Tag, WarningIcon } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Tag in each look, then as a status chip, its mark before its words. */
export function TagStates() {
  return (
    <States>
      <Frame title="Plain, idle, dashed, empty">
        <div className="wb-line">
          <Tag>State prop</Tag>
          <Tag look="idle">Held for review</Tag>
          <Tag look="dashed">Not visible now</Tag>
          <Tag look="empty">empty</Tag>
        </div>
      </Frame>
      <Frame title="A status chip: ok with its tick, plain with a glyph">
        <div className="wb-line">
          <Tag look="ok" icon={<CheckIcon size={12} />}>
            Supported
          </Tag>
          <Tag icon={<WarningIcon size={12} />}>Not generated yet</Tag>
          <Tag icon={<EyeIcon size={12} />}>Inspect only</Tag>
        </div>
      </Frame>
    </States>
  );
}
