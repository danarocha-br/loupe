import { Tag } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Tag in each look. */
export function TagStates() {
  return (
    <States>
      <Frame title="Plain, amber, ring, dashed, empty">
        <div className="wb-line">
          <Tag>State prop</Tag>
          <Tag look="amber">Source changed</Tag>
          <Tag look="ring">Held for review</Tag>
          <Tag look="dashed">Not visible now</Tag>
          <Tag look="empty">empty</Tag>
        </div>
      </Frame>
    </States>
  );
}
