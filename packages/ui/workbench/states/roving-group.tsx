import { useState } from "react";
import { Button, RovingButton, RovingGroup } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

// RovingGroup has no look of its own: its buttons are the caller's to draw and place. Here
// they are plain seats on a grid (frame.css), to try the keys on.

const SEATS = ["A1", "A2", "A3", "B1", "B2", "B3"];

function Seats({ order, onPress }: { order: readonly string[]; onPress(seat: string): void }) {
  return (
    <RovingGroup label="Seats" className="wb-seats">
      {order.map((seat) => (
        <RovingButton key={seat} value={seat} className="wb-seat" onClick={() => onPress(seat)}>
          {seat}
        </RovingButton>
      ))}
    </RovingGroup>
  );
}

/** RovingGroup's states: one Tab stop on a grid, all four arrows; and buttons drawn in a new order, focus kept. */
export function RovingGroupStates() {
  const [pressed, setPressed] = useState("—");
  const [order, setOrder] = useState<readonly string[]>(SEATS);
  return (
    <States>
      <Frame title="One Tab stop; Right and Down go on, Left and Up back, Home and End to the ends">
        <Seats order={SEATS} onPress={setPressed} />
        <p className="wb-note">Last pressed: {pressed}</p>
      </Frame>
      <Frame title="Drawn in a new order: the focused button keeps focus as it moves">
        <Seats order={order} onPress={() => setOrder((now) => [...now.slice(1), now[0] as string])} />
        <div className="wb-line">
          <Button onClick={() => setOrder((now) => [...now].reverse())}>Reverse</Button>
        </div>
        <p className="wb-note">Pressing a seat moves the first to the end.</p>
      </Frame>
    </States>
  );
}
