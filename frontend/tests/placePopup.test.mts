// Where the sketch's phone colour popup opens: under its control, never off screen. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { POPUP_EDGE, POPUP_GAP, placePopup } from "../src/components/sketch/placePopup";

const popup = { width: 150, height: 104 };

test("centred under the control when there is room", () => {
  const anchor = { left: 180, top: 100, width: 40, height: 40 };
  assert.deepEqual(placePopup(anchor, popup, 390, 844), { left: 200 - 75, top: 140 + POPUP_GAP });
});

test("pushed back on screen at the left and right edges", () => {
  assert.equal(placePopup({ left: 0, top: 100, width: 40, height: 40 }, popup, 390, 844).left, POPUP_EDGE);
  assert.equal(placePopup({ left: 360, top: 100, width: 40, height: 40 }, popup, 390, 844).left, 390 - 150 - POPUP_EDGE);
});

test("opens above the control when there is no room below", () => {
  const anchor = { left: 100, top: 780, width: 40, height: 40 };
  assert.equal(placePopup(anchor, popup, 390, 844).top, 780 - POPUP_GAP - 104);
});

test("never above the top of the screen", () => {
  const anchor = { left: 100, top: 20, width: 40, height: 40 };
  assert.equal(placePopup(anchor, popup, 390, 120).top, POPUP_EDGE);
});
