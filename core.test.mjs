import { test, expect } from "vitest";
import {
  score,
  routing,
  inspectSkill,
  evaluateSuite,
  exportPublicReport,
  suite,
} from "./dist/index.js";
const pair = (a, b) => ({
  id: "same",
  baseline: { pass: a, ms: 1 },
  candidate: { pass: b, ms: 2 },
});
test("paired denominator", () => {
  const r = score([
    ...Array(6).fill(pair(true, true)),
    pair(false, true),
    pair(false, true),
    pair(true, false),
    pair(false, false),
    pair(null, true),
    pair(false, null),
  ]);
  expect([
    r.counts.valid,
    r.baseline,
    r.candidate,
    r.delta,
    r.complete,
  ]).toEqual([10, 70, 80, 10, false]);
});
test("equal rates hide loss", () => {
  const r = score([pair(false, true), pair(true, false)]);
  expect(r.counts.regressions).toBe(1);
  expect(r.delta).toBe(0);
  expect(r.disagreement).toEqual(["same"]);
});
test("unknown route does not count", () =>
  expect(routing([{ selected: null, expected: null }]).accuracy).toBeNull());
test("no shell", () =>
  expect(
    suite.safeParse({
      schemaVersion: 1,
      id: "a",
      cases: [
        {
          id: "a",
          fixture: "ui-copy",
          prompt: "a",
          expectedRoute: null,
          checks: [{ kind: "shell" }],
        },
      ],
    }).success,
  ).toBe(false));
const candidate = "examples/installed/subscription-migration";
test("offline inventory", async () => {
  const r = await inspectSkill(candidate, {
    installed: "examples/installed",
    modelDir: "absent",
  });
  expect(r.mode).toBe("lexical");
  expect(r.matches.length).toBe(19);
});
test("simulation cannot export", async () => {
  const r = await evaluateSuite({
    candidate,
    suite: "examples/tasks.yaml",
    agent: "replay",
  });
  expect(() => exportPublicReport(r, "")).toThrow();
});
