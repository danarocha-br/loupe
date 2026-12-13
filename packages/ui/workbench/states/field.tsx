import { type ReactNode, useState } from "react";
import { Field, type FieldVariant } from "../../src/index.js";
import { Example, playground } from "../shell/doc.js";

const LONG_TEXT = Array.from({ length: 14 }, (_, line) => `${line + 1}. A line of a long read-only text, to select and copy by hand.`).join("\n");

const SENTENCE = "Save changes to this workspace, then tell everyone who can see it what changed, who changed it and why they did";

/** A value kept as a caller keeps it, handed to the Field it draws: Field never keeps its own. */
function WithValue({ initial, children }: { initial: string; children(value: string, setValue: (value: string) => void): ReactNode }) {
  const [value, setValue] = useState(initial);
  return children(value, setValue);
}

type PlaygroundProps = { label: string; variant: FieldVariant; multiline: boolean; labelHidden: boolean; readOnly: boolean };

/** A Field whose label, variant and lines the reader presses. Each default is Field's own; its value is kept here, as a caller keeps it. */
export const FIELD_PLAYGROUND = playground<PlaygroundProps>({
  name: "Field",
  controls: [
    { prop: "label", values: ["Title", "Designer"], default: "Title", required: true },
    { prop: "variant", values: ["field", "well"], default: "field" },
    { prop: "multiline", values: [false, true], default: false },
    { prop: "labelHidden", values: [false, true], default: false },
    { prop: "readOnly", values: [false, true], default: false },
  ],
  render: ({ label, variant, multiline, labelHidden, readOnly }) => (
    <div style={{ width: 320, maxWidth: "100%" }}>
      {/* The long read-only text is many lines: only a multiline well takes it, and a one-line field a line. */}
      <WithValue key={`${variant} ${multiline}`} initial={variant === "well" && multiline ? LONG_TEXT : "Calmer rows"}>
        {(value, setValue) =>
          multiline ? (
            <Field label={label} variant={variant} multiline labelHidden={labelHidden} readOnly={readOnly} value={value} onValueChange={setValue} />
          ) : (
            <Field label={label} variant={variant} labelHidden={labelHidden} readOnly={readOnly} value={value} onValueChange={setValue} />
          )
        }
      </WithValue>
    </div>
  ),
  children: () => "",
});

/** Field's examples, one prop each, at the width of Copy Proposal's popover. */
export const FIELD_EXAMPLES = [
  <Example key="variants" title="Variants" width={320} note="The default variant is `field`: a box to type in, 36px, on the `field` ground. `well` is a fixed window onto a long read-only text that fades out at its foot: the Proposal's text in a refused copy.">
    <WithValue initial="Calmer rows">{(title, setTitle) => <Field label="Title" variant="field" value={title} onValueChange={setTitle} />}</WithValue>
    <Field label="Long text" variant="well" multiline readOnly value={LONG_TEXT} />
  </Example>,
  <Example key="optional-marker" title="Optional marker" width={320} note="No marker by default. `optional` puts the caller's words after the label, part of the name a screen reader says: Copy Proposal's Designer.">
    <WithValue initial="">
      {(designer, setDesigner) => <Field label="Designer" optional="optional" placeholder="Who is asking for this?" value={designer} onValueChange={setDesigner} />}
    </WithValue>
  </Example>,
  <Example key="error" title="Error" width={320} note="None by default. While `error` is set it stands under the control, turns its ring `error` and describes it: here, until the field has text. A `hint` stands under the control too.">
    <WithValue initial="">
      {(title, setTitle) => <Field label="Title" required hint="It heads the text." error={title.trim() === "" ? "Give it a title." : undefined} value={title} onValueChange={setTitle} />}
    </WithValue>
  </Example>,
  <Example key="multiline" title="Multiline" width={320} note="Not by default: one line. `multiline` makes it a `textarea` that grows with its text in the `field` variant; the `well` keeps its height.">
    <WithValue initial={SENTENCE}>{(text, setText) => <Field label="Text" multiline value={text} onValueChange={setText} />}</WithValue>
  </Example>,
  <Example key="hidden-label-and-hint" title="Hidden label and hint" width={320} note="Both shown by default. `labelHidden` and `hintHidden` keep them for a screen reader only: a text prop's field in the Inspector is named by the prop (`children`), as its row shows it, and described by its label (`Text`).">
    <WithValue initial="Save changes">{(text, setText) => <Field label="children" labelHidden hint="Text" hintHidden value={text} onValueChange={setText} />}</WithValue>
  </Example>,
];
