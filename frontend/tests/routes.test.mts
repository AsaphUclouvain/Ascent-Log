// lib/routes.ts: which paths are public, and where sign-in may send you back. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROUTES, isPublicPath, problemReviewPath, safeNext, sessionPath } from "../src/lib/routes";

test("the homepage is public as itself only, not as a prefix of every path", () => {
  assert.equal(isPublicPath("/"), true);
  assert.equal(isPublicPath("/logbook"), false);
  assert.equal(isPublicPath("/settings"), false);
  assert.equal(isPublicPath("/login"), true);
  assert.equal(isPublicPath("/register/x"), true);
  assert.equal(isPublicPath("/loginx"), false);
});

test("safeNext keeps same-site app paths and sends everything else into the app", () => {
  assert.equal(safeNext("/redo?x=1"), "/redo?x=1");
  for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil", "/", "/login", "/register?next=/"]) {
    assert.equal(safeNext(bad), ROUTES.app, String(bad));
  }
});

test("path builders encode their query", () => {
  assert.equal(problemReviewPath(4, 9), "/problems/4/review?attempt_id=9");
  assert.equal(problemReviewPath(4), "/problems/4/review");
  assert.equal(sessionPath({ group: "manual entries" }), "/session?group=manual%20entries");
});
