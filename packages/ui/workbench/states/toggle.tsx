import { useState } from "react";
import { Toggle } from "../../src/index.js";
import { Frame, Glyph, States } from "../shell/frame.js";

/** Toggle pressed, unpressed and unmarked: a tool, a soft toggle in the `changed` tone, one whose pressed shows elsewhere, and both pressed drawings. */
export function ToggleStates() {
  const [pressed, setPressed] = useState(false);
  const [held, setHeld] = useState(true);
  const [dark, setDark] = useState(false);
  return (
    <States>
      <Frame title="A tool, a soft toggle, and one whose pressed shows elsewhere">
        <div className="wb-line">
          <Toggle look="tool" iconOnly pressed={pressed} onPressedChange={setPressed} title="Hide marks">
            <Glyph />
            <span className="sr-only">Hide marks</span>
          </Toggle>
          <Toggle tone="changed" pressed={held} onPressedChange={setHeld}>
            Hold open
          </Toggle>
          <Toggle look="tool" size="lg" iconOnly marksPressed={false} pressed={dark} onPressedChange={setDark} title="Dark theme">
            <Glyph />
            <span className="sr-only">Dark theme</span>
          </Toggle>
        </div>
        {/* Unmarked: in the panel the theme itself shows it's pressed; here this line does. */}
        <p className="wb-note">Dark theme {dark ? "pressed" : "not pressed"}: the button draws no mark</p>
      </Frame>
      <Frame title="Pressed and unpressed, side by side">
        <div className="wb-line">
          <Toggle look="tool" iconOnly pressed onPressedChange={() => {}} title="Pressed">
            <Glyph />
            <span className="sr-only">Pressed</span>
          </Toggle>
          <Toggle look="tool" iconOnly pressed={false} onPressedChange={() => {}} title="Not pressed">
            <Glyph />
            <span className="sr-only">Not pressed</span>
          </Toggle>
          <Toggle pressed onPressedChange={() => {}}>
            Pressed
          </Toggle>
          <Toggle pressed={false} onPressedChange={() => {}}>
            Not pressed
          </Toggle>
        </div>
      </Frame>
      <Frame title="The changed tone, off and on: the lock comes with the wash">
        <div className="wb-line">
          <Toggle tone="changed" pressed={false} onPressedChange={() => {}}>
            Hold open
          </Toggle>
          <Toggle tone="changed" pressed onPressedChange={() => {}}>
            Hold open
          </Toggle>
        </div>
      </Frame>
    </States>
  );
}
