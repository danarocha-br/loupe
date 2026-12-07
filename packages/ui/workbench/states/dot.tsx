import { Dot } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/**
 * Dot in each tone and size. `current` and `current-ring` draw in the colour a caller sets,
 * so they sit under two hues, as a pattern's `[data-hue]` colours them (frame.css).
 */
export function DotStates() {
  return (
    <States>
      <Frame title="Hidden; the words beside it say what it marks: error, changed, off, dashed, idle">
        <div className="wb-line">
          <span className="wb-mark">
            <Dot tone="error" /> Product layer missing
          </span>
          <span className="wb-mark">
            <Dot tone="changed" /> Not generated yet
          </span>
          <span className="wb-mark">
            <Dot tone="changed" small /> Previewing on
          </span>
          <span className="wb-mark">
            <Dot tone="off" small /> App decides
          </span>
          <span className="wb-mark">
            <Dot tone="dashed" small /> On the server
          </span>
          <span className="wb-mark">
            <Dot tone="idle" /> Held for review
          </span>
        </div>
      </Frame>
      {["0", "1"].map((hue) => (
        <Frame key={hue} title={`current and current-ring, in hue ${hue}`}>
          <div className="wb-line" data-hue={hue}>
            <span className="wb-mark">
              <Dot tone="current" /> Reached
            </span>
            <span className="wb-mark">
              <Dot tone="current-ring" /> An Instance
            </span>
            <span className="wb-mark">
              <Dot tone="current" small /> Small
            </span>
            <span className="wb-mark">
              <Dot tone="current-ring" small /> Small ring
            </span>
          </div>
        </Frame>
      ))}
      <Frame title="Sizes: 8, small 6, and the idle ring's 10">
        <div className="wb-line">
          <span className="wb-mark">
            <Dot tone="error" /> 8
          </span>
          <span className="wb-mark">
            <Dot tone="error" small /> 6
          </span>
          <span className="wb-mark">
            <Dot tone="idle" /> 10
          </span>
        </div>
      </Frame>
    </States>
  );
}
