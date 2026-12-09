import { useState } from "react";
import { Button, RovingButton, RovingGroup } from "../../src/index.js";
import { Example } from "../shell/doc.js";

// RovingGroup has no look of its own: its buttons are the caller's to draw and place. Here
// they are plain seats on a grid (frame.css), to try the keys on. It has no props to press,
// so no Playground.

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

/** A grid of seats that says which was pressed last. */
function PressedSeats() {
  const [pressed, setPressed] = useState("none");
  return (
    <div className="wb-states">
      <Seats order={SEATS} onPress={setPressed} />
      <p className="wb-note">Last pressed: {pressed}</p>
    </div>
  );
}

/** A grid of seats whose order a press changes, focus kept on the seat as it moves. */
function MovingSeats() {
  const [order, setOrder] = useState<readonly string[]>(SEATS);
  return (
    <div className="wb-states">
      <Seats order={order} onPress={() => setOrder((now) => [...now.slice(1), now[0] as string])} />
      <div className="wb-line">
        <Button onClick={() => setOrder((now) => [...now].reverse())}>Reverse</Button>
      </div>
      <p className="wb-note">Pressing a seat moves the first to the end.</p>
    </div>
  );
}

/** RovingGroup's examples: the keys on a grid, and buttons drawn in a new order. */
export const ROVING_GROUP_EXAMPLES = [
  <Example key="keys" title="Keys" note="Tab reaches one seat. Right and Down go on, Left and Up back, Home and End to the ends, in the order the seats are drawn; nothing past an end.">
    <PressedSeats />
  </Example>,
  <Example key="new-order" title="Drawn in a new order" note="Press a seat, or Reverse: the seats move, and the focused one keeps focus as it moves, in a shadow root too.">
    <MovingSeats />
  </Example>,
];
