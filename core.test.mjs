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
import { actionFormat, trial } from "./dist/runner.js";
import { vi } from "vitest";
test("empty baseline cannot select a skill or a nonexistent path", async () => {
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({
        message: { content: JSON.stringify({ action: "finish" }) },
      }),
    );
  try {
    const r = await trial(
      {
        fixture: "ui-copy",
        prompt: "Fix spelling",
        checks: [],
        expectedRoute: null,
        id: "test",
      },
      [],
      "local",
      true,
    );
    const request = JSON.parse(mock.mock.calls[0][1].body);
    expect(request.format.properties.action.enum).toEqual(["finish"]);
    expect(request.messages[0].content).not.toContain("select_skill");
    expect(r.selected).toEqual([]);
    const edit = actionFormat([], [], { "src/help.txt": "" }, false);
    expect(edit.properties.action.enum).toEqual([
      "finish",
      "read_file",
      "write_file",
    ]);
    expect(edit.properties.path.enum).toEqual(["src/help.txt"]);
    expect(edit.properties.id).toBeUndefined();
  } finally {
    mock.mockRestore();
  }
});
test("a selected skill disappears from the next set of choices", () => {
  const skills = [{ id: "one" }, { id: "two" }];
  expect(actionFormat(skills, ["one"], {}, true).properties.id.enum).toEqual([
    "two",
  ]);
  expect(
    actionFormat(skills, ["one", "two"], {}, true).properties.action.enum,
  ).toEqual(["finish"]);
});
