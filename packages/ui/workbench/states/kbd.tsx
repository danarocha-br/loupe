import { Kbd } from "../../src/index.js";
import { Example, Variant, Variants } from "../shell/doc.js";

/** Kbd's examples. It has no props but the key it names, so no Playground. */
export const KBD_EXAMPLES = [
  <Example key="in-running-text" title="In running text" note="One look for every key, Esc and Alt alike, read in the sentence it sits in: here on a `chosen` status line.">
    <Variants>
      <Variant label="<Kbd>Esc</Kbd>">
        <p className="wb-status">
          Press <Kbd>Esc</Kbd> to close the menu
        </p>
      </Variant>
      <Variant label="<Kbd>Alt</Kbd>">
        <p className="wb-status">
          Hold <Kbd>Alt</Kbd> to show the shortcuts
        </p>
      </Variant>
    </Variants>
  </Example>,
];
