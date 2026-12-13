import { useState } from "react";
import { Button, Card, CardHead, type CardVariant, CircleSlashIcon, ResetIcon, Row, RowAction, RowLine, type RowVariant, RowMeta, RowName, RowValue, Switch, Tag, TypeIcon } from "../../src/index.js";
import { Example, playground } from "../shell/doc.js";

/** A Switch in a row holds its own state here, so the row's code reads as a caller's. */
function DisabledSwitch() {
  const [on, setOn] = useState(false);
  return <Switch label="Disabled" checked={on} onCheckedChange={setOn} />;
}

/** The card each variant is made for. */
const CARD: Record<RowVariant, CardVariant> = { inset: "divided", ruled: "plain", pair: "plain", item: "list" };

type PlaygroundProps = { variant: RowVariant };

/** A Row whose variant the reader presses, in the card that variant is made for. Its default is Row's own, so the code line is what a caller writes. */
export const ROW_PLAYGROUND = playground<PlaygroundProps>({
  name: "Row",
  controls: [{ prop: "variant", values: ["inset", "ruled", "pair", "item"], default: "inset" }],
  render: ({ variant }) => (
    <div style={{ width: 320, maxWidth: "100%" }}>
      <Card variant={CARD[variant]}>
        <Row variant={variant}>
          <RowLine>
            <RowName>size</RowName>
            <RowValue>"md"</RowValue>
          </RowLine>
        </Row>
      </Card>
    </div>
  ),
  children: () => '<RowLine><RowName>size</RowName><RowValue>"md"</RowValue></RowLine>',
});

/** Row's examples: each variant in the card it is made for, then its meta and a long name at the window's width. */
export const ROW_EXAMPLES = [
  <Example key="inset" title="Inset" width={360} note="The default variant is `inset`: padded 14px, for the `divided` Card, which draws the hairline between its rows. A glyph stands in an 18px column of its own, so the names line up whatever the glyph; a row without one starts at the padding.">
    <Card variant="divided">
      <Row variant="inset" glyph={<TypeIcon size={18} />}>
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
      <Row variant="inset" glyph={<CircleSlashIcon size={18} />}>
        <RowLine>
          <RowName>disabled</RowName>
          <RowAction>
            <DisabledSwitch />
          </RowAction>
        </RowLine>
      </Row>
      <Row variant="inset">
        <RowLine>
          <RowName>noGlyph</RowName>
          <RowValue>12</RowValue>
        </RowLine>
      </Row>
    </Card>
  </Example>,
  <Example key="ruled" title="Ruled" width={360} note={"Not the default variant. `variant=\"ruled\"` draws a hairline above, padded only above and below, for rows on a padded ground: a notice's modules, inside its inset Row. A code name, a value at the line's right, what is under the line 8px apart."}>
    <Card>
      <CardHead>
        <h3>Ruled rows</h3>
      </CardHead>
      <Row variant="ruled">
        <RowLine>
          <RowName>showBetaFeature</RowName>
          <RowValue>true</RowValue>
        </RowLine>
      </Row>
      <Row variant="ruled">
        <RowLine>
          <RowName>checkoutVariant</RowName>
          <Tag variant="dashed">Not visible now</Tag>
          <RowValue>"b"</RowValue>
        </RowLine>
        <p className="wb-note">What is under the line, 8px apart.</p>
      </Row>
    </Card>
  </Example>,
  <Example key="pair" title="Pair" width={360} note={"Not the default variant. `variant=\"pair\"` is ruled and tight, its line two mono columns: the name, muted, in 38% of the line, and the value in ink. A name longer than its column wraps in it."}>
    <Card>
      <Row variant="pair">
        <RowLine>
          <RowName>aria-label</RowName>
          <RowValue>"More actions"</RowValue>
        </RowLine>
      </Row>
      <Row variant="pair">
        <RowLine>
          <RowName>a-much-longer-name-than-its-column</RowName>
          <RowValue>ƒ handleSelect</RowValue>
        </RowLine>
      </Row>
    </Card>
  </Example>,
  <Example key="item" title="Item" width={360} note={"Not the default variant. `variant=\"item\"` is for a `list` Card: edge to edge on its hairline, the text 14px in, what is under the name 2px apart. In a list it is the list item, `as=\"li\"`."}>
    <Card variant="list">
      <CardHead>
        <h3>Items</h3>
      </CardHead>
      <ul className="wb-list">
        <Row as="li" variant="item">
          Dialog
          <span className="wb-note">A line under the name, 2px apart.</span>
        </Row>
        <Row as="li" variant="item">
          Tooltip
        </Row>
      </ul>
    </Card>
  </Example>,
  <Example key="meta" title="Meta" width={344} note="No meta by default. `RowMeta` says what the row says about its value, faint, at the line's right. At 344, the window's card, a code name, its meta and Reset share one line.">
    <Card variant="divided">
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
  </Example>,
  <Example key="a-long-name" title="A long name" width={344} note="A 36-character name on a 288px line: one line at a 16px text size, two at 20px, its meta under it at both. A camelCase name breaks anywhere rather than past the line.">
    <Card variant="divided">
      <Row glyph={<TypeIcon size={18} />}>
        <RowLine>
          <RowName>accessibilityLabelledByWhenCollapsed</RowName>
          <RowMeta>Same on all 4</RowMeta>
        </RowLine>
      </Row>
    </Card>
  </Example>,
  <Example key="pair-with-meta" title="Pair with meta" width={344} note="At 344, a pair's meta stands beside the value where it fits, and on a line under where it doesn't, the value kept whole.">
    <Card>
      <Row variant="pair">
        <RowLine>
          <RowName>onClick</RowName>
          <RowValue>ƒ close</RowValue>
          <RowMeta>FUNCTION</RowMeta>
        </RowLine>
      </Row>
      <Row variant="pair">
        <RowLine>
          <RowName>type</RowName>
          <RowValue>"button"</RowValue>
          <RowMeta>set by the library</RowMeta>
        </RowLine>
      </Row>
      <Row variant="pair">
        <RowLine>
          <RowName>aria-label</RowName>
          <RowValue>"More actions for this member"</RowValue>
          <RowMeta>set by the library</RowMeta>
        </RowLine>
      </Row>
    </Card>
  </Example>,
];
