// Settings helpers: the theme choice, its boot script, and which browser keys each Clear button removes. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { THEME_BOOT_SCRIPT, THEME_KEY, parseThemeChoice, resolveTheme } from "../src/lib/theme";
import { ADD_PROBLEM_DRAFT_KEY, SESSION_DRAFT_KEY, keysInGroup } from "../src/lib/localData";
import { SKETCH_DRAFT_KEY } from "../src/lib/sketch";

test("an unknown or missing theme choice means system", () => {
  assert.equal(parseThemeChoice(null), "system");
  assert.equal(parseThemeChoice("blue"), "system");
  assert.equal(parseThemeChoice("dark"), "dark");
  assert.equal(parseThemeChoice("light"), "light");
});

test("system follows the device; light and dark ignore it", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

// The boot script repeats resolveTheme in plain JS; run it against every case.
test("the boot script agrees with resolveTheme", () => {
  for (const stored of [null, "light", "dark", "junk"]) {
    for (const deviceDark of [true, false]) {
      const classes = new Set<string>();
      const env = {
        localStorage: { getItem: (k: string) => (k === THEME_KEY ? stored : null) },
        window: { matchMedia: () => ({ matches: deviceDark }) },
        document: { documentElement: { classList: { add: (c: string) => classes.add(c) } } },
      };
      new Function("localStorage", "window", "document", THEME_BOOT_SCRIPT)(env.localStorage, env.window, env.document);
      const want = resolveTheme(parseThemeChoice(stored), deviceDark) === "dark";
      assert.equal(classes.has("dark"), want, `stored=${stored} deviceDark=${deviceDark}`);
    }
  }
});

test("clearing drafts or layout touches only its own keys", () => {
  const keys = [SESSION_DRAFT_KEY, ADD_PROBLEM_DRAFT_KEY, SKETCH_DRAFT_KEY, "ascent.panels.session.v1", THEME_KEY, "ascent.learned.other"];
  assert.deepEqual(keysInGroup("drafts", keys).sort(), [SESSION_DRAFT_KEY, ADD_PROBLEM_DRAFT_KEY, SKETCH_DRAFT_KEY].sort());
  assert.deepEqual(keysInGroup("layout", keys), ["ascent.panels.session.v1"]);
});
