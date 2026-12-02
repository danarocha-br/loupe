import { useState } from "react";
import { Field } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

const LONG_TEXT = Array.from({ length: 14 }, (_, line) => `${line + 1}. A line of a long read-only text, to select and copy by hand.`).join("\n");

/** Field's looks: a field with its marker, error and hint, and one that grows with its lines; the read-only well. */
export function FieldStates() {
  const [title, setTitle] = useState("");
  const [designer, setDesigner] = useState("");
  const [text, setText] = useState("Save changes to this workspace, then tell everyone who can see it what changed, who changed it and why they did");
  return (
    <States>
      <Frame title="Field: a label, an optional marker, a placeholder">
        <Field label="Designer" optional="optional" placeholder="Who is asking for this?" value={designer} onValueChange={setDesigner} />
      </Frame>
      <Frame title="Field, with an error until it has text, and a hint">
        <Field label="Title" required hint="It heads the text." error={title.trim() === "" ? "Give it a title." : undefined} value={title} onValueChange={setTitle} />
      </Frame>
      <Frame title="Multiline: a hidden label and hint, grows with its text">
        <Field label="children" labelHidden hint="Text" hintHidden multiline rows={1} value={text} onValueChange={setText} />
      </Frame>
      <Frame title="Well: read-only, fades out at its foot">
        <Field label="Long text" labelHidden look="well" multiline readOnly value={LONG_TEXT} />
      </Frame>
    </States>
  );
}
