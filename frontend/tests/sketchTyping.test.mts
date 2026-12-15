// Typing on the quick sketch canvas, as in a spreadsheet (D89). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { addCell, addNode, addTable, addText, connect, parseSketch, EMPTY_SKETCH, type Sketch } from "../src/lib/sketch";
import { editValue, keyIntent, writeValue } from "../src/components/sketch/typeToEdit";
import { many, only } from "../src/components/sketch/selection";

const k = (key: string, mods: { ctrl?: boolean; meta?: boolean; alt?: boolean; composing?: boolean } = {}) =>
  ({ key, ctrlKey: !!mods.ctrl, metaKey: !!mods.meta, altKey: !!mods.alt, isComposing: !!mods.composing });

test("characters replace the value; digits, letters, signs, space, astral", () => {
  for (const key of ["7", "a", "Z", "-", ",", " ", "é", "∞", "𝑥"]) assert.equal(keyIntent(k(key)), "replace", key);
});

test("AltGr characters (Ctrl+Alt on Windows) and Option characters type; shortcuts don't", () => {
  assert.equal(keyIntent(k("@", { ctrl: true, alt: true })), "replace");
  assert.equal(keyIntent(k("µ", { alt: true })), "replace");
  for (const key of ["z", "y", "c", "x", "v", "d", "a", "Z"]) {
    assert.equal(keyIntent(k(key, { ctrl: true })), null, `Ctrl+${key}`);
    assert.equal(keyIntent(k(key, { meta: true })), null, `Cmd+${key}`);
  }
});

test("canvas keys keep their meaning: Delete, Backspace, arrows, Escape, Tab, [ and ]", () => {
  for (const key of ["Delete", "Backspace", "ArrowLeft", "ArrowUp", "Escape", "Tab", "Shift", "Control", "[", "]"]) {
    assert.equal(keyIntent(k(key)), null, key);
  }
});

test("Enter and F2 open the value; on a focused button Enter and Space press the button", () => {
  assert.equal(keyIntent(k("Enter")), "edit");
  assert.equal(keyIntent(k("F2")), "edit");
  assert.equal(keyIntent(k("Enter"), true), null);
  assert.equal(keyIntent(k(" "), true), null);
  assert.equal(keyIntent(k("5"), true), "replace");
});

test("dead keys and input methods compose in the field", () => {
  assert.equal(keyIntent(k("Dead")), "compose");
  assert.equal(keyIntent(k("Process")), "compose");
  assert.equal(keyIntent(k("e", { composing: true })), "compose");
});

function scene() {
  let s: Sketch = EMPTY_SKETCH;
  const n = addNode(s, 100, 100); s = n.sketch;
  const m = addNode(s, 200, 100); s = m.sketch;
  const c = addCell(s, 300, 100); s = c.sketch;
  const t = addText(s, 100, 300); s = t.sketch;
  const tb = addTable(s, 300, 300); s = tb.sketch;
  const e = connect(s, n.shape.id, m.shape.id, "end"); s = e.sketch;
  return { s, node: n.shape.id, other: m.shape.id, cell: c.shape.id, text: t.shape.id, table: tb.shape.id, edge: e.edge!.id };
}

test("typing writes a circle, a square, a text and a line's label", () => {
  const x = scene();
  for (const id of [x.node, x.cell, x.text]) {
    const next = writeValue(x.s, only(id), "8");
    assert.equal(editValue(next, only(id)), "8");
    assert.equal((next.shapes.find((s) => s.id === id) as { label: string }).label, "8");
  }
  const withLabel = writeValue(x.s, only(x.edge), "5");
  assert.equal(withLabel.edges[0].label, "5");
  assert.equal("label" in writeValue(withLabel, only(x.edge), "").edges[0], false, "an empty line label is dropped");
});

test("typing writes only the selected table cell", () => {
  const x = scene();
  const next = writeValue(x.s, only(x.table, 4), "42");
  const table = next.shapes.find((s) => s.id === x.table)!;
  assert.ok(table.kind === "table");
  assert.equal(table.cells[4], "42");
  assert.equal(table.cells.filter((v) => v !== "").length, 1);
});

test("nothing to type into: no cell, several items, nothing selected", () => {
  const x = scene();
  for (const sel of [only(x.table, -1), many([x.node, x.other]), many([x.node, x.edge]), many([])]) {
    assert.equal(editValue(x.s, sel), null);
    assert.equal(writeValue(x.s, sel, "9"), x.s, "unchanged");
  }
});

test("typed values survive saving and reloading the draft", () => {
  const x = scene();
  let s = writeValue(x.s, only(x.node), "17");
  s = writeValue(s, only(x.table, 0), "dp");
  s = writeValue(s, only(x.edge), "w");
  const back = parseSketch(JSON.stringify(s));
  assert.equal(editValue(back, only(x.node)), "17");
  assert.equal(editValue(back, only(x.table, 0)), "dp");
  assert.equal(editValue(back, only(x.edge)), "w");
});
