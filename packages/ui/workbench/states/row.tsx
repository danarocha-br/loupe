import { useState } from "react";
import { Button, Card, CardHead, CircleSlashIcon, ResetIcon, Row, RowAction, RowLine, RowMeta, RowName, RowValue, Switch, Tag, TypeIcon } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Row's four looks, each in the card it is made for, and its parts: a glyph, a code name, a value, meta, an action, and the widths a name and its meta must hold in. */
export function RowStates() {
  const [on, setOn] = useState(false);
  return (
    <States>
      <Frame title="Inset, in a divided card: an 18px glyph, a code name, an action">
        <Card look="divided">
          <Row glyph={<TypeIcon size={18} />}>
            <RowLine>
              <RowName>children</RowName>
              <RowAction>
                <Button>
                  <ResetIcon size={14} />
                  Reset
                </Button>
              </RowAction>
            </RowLine>
          </Row>
          <Row glyph={<CircleSlashIcon size={18} />}>
            <RowLine>
              <RowName>disabled</RowName>
              <RowAction>
                <Switch label="Disabled" checked={on} onCheckedChange={setOn} />
              </RowAction>
            </RowLine>
          </Row>
          <Row>
            <RowLine>
              <RowName>noGlyph</RowName>
              <RowValue>12</RowValue>
            </RowLine>
          </Row>
        </Card>
      </Frame>
      <Frame title="Code name with meta at 344, the window's card: name, meta and Reset share one line" width={344}>
        <Card look="divided">
          <Row glyph={<TypeIcon size={18} />}>
            <RowLine>
              <RowName>focusableWhenDisabled</RowName>
              <RowMeta>Same on all 4</RowMeta>
              <RowAction>
                <Button>
                  <ResetIcon size={14} />
                  Reset
                </Button>
              </RowAction>
            </RowLine>
          </Row>
          <Row glyph={<CircleSlashIcon size={18} />}>
            <RowLine>
              <RowName>disabled</RowName>
              <RowValue>false</RowValue>
              <RowMeta>Set in code</RowMeta>
            </RowLine>
          </Row>
        </Card>
      </Frame>
      <Frame title="A 36-character name on a 288px line: one line at 16px, two at 20px, the meta under it at both" width={344}>
        <Card look="divided">
          <Row glyph={<TypeIcon size={18} />}>
            <RowLine>
              <RowName>accessibilityLabelledByWhenCollapsed</RowName>
              <RowMeta>Same on all 4</RowMeta>
            </RowLine>
          </Row>
        </Card>
      </Frame>
      <Frame title="Ruled, in a plain card: a code name, a value at the line's right">
        <Card>
          <CardHead>
            <h3>Ruled rows</h3>
          </CardHead>
          <Row look="ruled">
            <RowLine>
              <RowName>showBetaFeature</RowName>
              <RowValue>true</RowValue>
            </RowLine>
          </Row>
          <Row look="ruled">
            <RowLine>
              <RowName>checkoutVariant</RowName>
              <Tag look="dashed">Not visible now</Tag>
              <RowValue>"b"</RowValue>
            </RowLine>
            <p className="wb-note">What is under the line, 8px apart.</p>
          </Row>
        </Card>
      </Frame>
      <Frame title="Pair: two mono columns">
        <Card>
          <Row look="pair">
            <RowLine>
              <RowName>aria-label</RowName>
              <RowValue>"More actions"</RowValue>
            </RowLine>
          </Row>
          <Row look="pair">
            <RowLine>
              <RowName>a-much-longer-name-than-its-column</RowName>
              <RowValue>ƒ handleSelect</RowValue>
            </RowLine>
          </Row>
        </Card>
      </Frame>
      <Frame title="Pair with meta at 344: beside the value where it fits, on a line under where it doesn't, the value whole" width={344}>
        <Card>
          <Row look="pair">
            <RowLine>
              <RowName>onClick</RowName>
              <RowValue>ƒ close</RowValue>
              <RowMeta>FUNCTION</RowMeta>
            </RowLine>
          </Row>
          <Row look="pair">
            <RowLine>
              <RowName>type</RowName>
              <RowValue>"button"</RowValue>
              <RowMeta>set by the library</RowMeta>
            </RowLine>
          </Row>
          <Row look="pair">
            <RowLine>
              <RowName>aria-label</RowName>
              <RowValue>"More actions for this member"</RowValue>
              <RowMeta>set by the library</RowMeta>
            </RowLine>
          </Row>
        </Card>
      </Frame>
      <Frame title="Item, in a list card: edge to edge, a line under the name">
        <Card look="list">
          <CardHead>
            <h3>Items</h3>
          </CardHead>
          <ul className="wb-list">
            <Row as="li" look="item">
              Dialog
              <span className="wb-note">A line under the name, 2px apart.</span>
            </Row>
            <Row as="li" look="item">
              Tooltip
            </Row>
          </ul>
        </Card>
      </Frame>
    </States>
  );
}
