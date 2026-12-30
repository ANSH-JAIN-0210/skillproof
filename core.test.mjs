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
  const mock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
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
test("replay cannot be exported by changing only the mode and simulation flag", async () => {
  const r = await evaluateSuite({
    candidate,
    suite: "examples/tasks.yaml",
    agent: "replay",
  });
  r.simulation = false;
  r.mode = "skillproof-local";
  r.settings.agent = "skillproof-local";
  r.settings.modelDigest = "a".repeat(64);
  expect(() =>
    exportPublicReport(
      r,
      "https://github.com/example/tool/commit/" + "a".repeat(40),
    ),
  ).toThrow("Requires observed evaluation");
});
test("observed counts must match the paired evidence", async () => {
  const r = await evaluateSuite({
    candidate,
    suite: "examples/tasks.yaml",
    agent: "replay",
  });
  r.simulation = false;
  r.mode = "skillproof-local";
  r.settings.agent = "skillproof-local";
  r.settings.modelDigest = "a".repeat(64);
  for (const p of r.pairs)
    for (const t of [p.candidate, p.baseline]) t.events = ["finish"];
  const ref = "https://github.com/example/tool/commit/" + "a".repeat(40);
  expect(exportPublicReport(r, ref).valid).toBe(6);
  r.counts.gains++;
  expect(() => exportPublicReport(r, ref)).toThrow(
    "Inconsistent evaluation evidence",
  );
});
test("routing can abstain or load exactly one selected skill", async () => {
  const skill = {
    id: "migration",
    description: "Change the API",
    body: "PRIVATE BODY",
  };
  const mock = vi.spyOn(globalThis, "fetch");
  try {
    for (const choice of ["no_skill", "migration"]) {
      mock.mockResolvedValueOnce(
        Response.json({
          message: { content: JSON.stringify({ skill: choice }) },
        }),
      );
      const result = await trial(
        {
          fixture: "ui-copy",
          prompt: "Change the API",
          checks: [],
          expectedRoute: "migration",
          id: "task",
        },
        [skill],
        "local",
        true,
      );
      const request = JSON.parse(mock.mock.calls.at(-1)[1].body);
      expect(request.format.properties.skill.enum).toEqual([
        "no_skill",
        "migration",
      ]);
      expect(JSON.stringify(request.messages)).not.toContain(skill.body);
      expect(result.selected).toEqual(choice === "no_skill" ? [] : [choice]);
      expect(result.pass).toBe(choice !== "no_skill");
    }
  } finally {
    mock.mockRestore();
  }
});
test("declining a skill gives the editor the exact baseline context", async () => {
  const mock = vi.spyOn(globalThis, "fetch");
  const task = {
    fixture: "ui-copy",
    prompt: "Edit the help text",
    checks: [],
    expectedRoute: null,
    id: "test",
  };
  const reply = (x) =>
    Response.json({ message: { content: JSON.stringify(x) } });
  try {
    mock
      .mockResolvedValueOnce(reply({ action: "finish" }))
      .mockResolvedValueOnce(reply({ skill: "no_skill" }))
      .mockResolvedValueOnce(reply({ action: "finish" }));
    await trial(task, [], "local", false);
    await trial(
      task,
      [{ id: "migration", description: "Migrate the API", body: "private" }],
      "local",
      false,
    );
    const request = (i) => JSON.parse(mock.mock.calls[i][1].body);
    expect(request(2)).toEqual(request(0));
    expect(request(1).messages[0].content).toContain("Migrate the API");
  } finally {
    mock.mockRestore();
  }
});
import { reportSchema } from "./dist/index.js";
import { summarize } from "./summarize.mjs";
test("repeat summaries check the observed denominator and case identity", async () => {
  const report = await evaluateSuite({
    suite: "examples/tasks.yaml",
    candidate,
    repeat: 3,
    agent: "replay",
  });
  expect(reportSchema.safeParse(report).success).toBe(true);
  expect(() => summarize(report)).toThrow();
  report.simulation = false;
  report.settings.agent = report.mode = "skillproof-local";
  report.settings.modelDigest = "a".repeat(64);
  const summary = summarize(report);
  expect(summary.runs.map((x) => x.counts.valid)).toEqual([6, 6, 6]);
  expect(summary.totals.valid).toBe(18);
  report.observations[6].id = "different";
  expect(() => summarize(report)).toThrow();
});
test("report validation rejects a broken routing denominator", async () => {
  const report = await evaluateSuite({
    suite: "examples/routing.yaml",
    route: true,
    agent: "replay",
  });
  expect(reportSchema.safeParse(report).success).toBe(true);
  report.routing.total++;
  expect(reportSchema.safeParse(report).success).toBe(false);
});
import { readMessage, textEdit, fixtures } from "./dist/runner.js";
test("plain text edits preserve the exact original line terminator", () => {
  const input = fixtures["ui-copy"]["src/help.txt"];
  expect(readMessage("src/help.txt", input)).toContain(JSON.stringify(input));
  expect(textEdit("src/help.txt", input, "Renew subscription")).toBe(
    "Renew subscription\n",
  );
  expect(textEdit("src/help.txt", "one\r\n", "two\n")).toBe("two\r\n");
  expect(textEdit("src/title.txt", "old", "new\n")).toBe("new");
  expect(textEdit("src/title.txt", "old\n", "first\nsecond")).toBe(
    "first\nsecond",
  );
  expect(textEdit("src/file.js", "old\n", "new")).toBe("new");
  expect(textEdit("src/help.txt", input, "Renew subscripton")).toBe(input);
});
import { selectionPrompt } from "./dist/runner.js";
test("routing sees descriptions, not hidden instructions or expected labels", () => {
  const skills = [
    { id: "records", description: "Count rows", body: "private instructions" },
  ];
  const p = selectionPrompt(skills);
  expect(p).toContain("Count rows");
  expect(p).not.toContain(skills[0].body);
  expect(p).not.toContain("expectedRoute");
  expect(p).toContain("no_skill");
});
test("incompatible operations block a proposal without exposing its body", async () => {
  const mock = vi.spyOn(globalThis, "fetch");
  const skills = [
    { id: "one", description: "Rename labels", body: "PRIVATE" },
    { id: "two", description: "Sort items", body: "PRIVATE" },
  ];
  const reply = (skill) =>
    Response.json({ message: { content: JSON.stringify({ skill }) } });
  try {
    mock.mockResolvedValueOnce(reply("one"));
    const r = await trial(
      {
        id: "case",
        fixture: "ui-copy",
        prompt: "Count the rows",
        checks: [],
        expectedRoute: null,
      },
      skills,
      "local",
      true,
    );
    expect(r.selected).toEqual([]);
    expect(r.events).toEqual(["operation_mismatch", "no_skill"]);
    const review = JSON.parse(mock.mock.calls[0][1].body);
    expect(review.format.properties.skill.enum).toEqual([
      "no_skill",
      "one",
      "two",
    ]);
    expect(JSON.stringify(review.messages)).not.toContain("PRIVATE");
  } finally {
    mock.mockRestore();
  }
});
import { resolveIntent } from "./dist/runner.js";
test("intent resolution distinguishes accessibility and unit labels from adjacent work", () => {
  const image = { id: "alt", description: "Write alt text for images" };
  const units = { id: "units", description: "Label measurement units" };
  const skills = [image, units];
  expect(
    resolveIntent("Write an accessible description for a photograph", skills),
  ).toBe(image);
  expect(resolveIntent("Append kilograms to the weight value", skills)).toBe(
    units,
  );
  expect(
    resolveIntent("Compress images for the website", skills),
  ).toBeUndefined();
  expect(
    resolveIntent("Compute the length in feet", skills, units),
  ).toBeUndefined();
  expect(
    resolveIntent("Count the rows", skills, {
      id: "rows",
      description: "Count rows",
    }).id,
  ).toBe("rows");
  expect(
    resolveIntent("Add an accessible description to a picture", [
      image,
      { ...image, id: "other" },
    ]),
  ).toBeUndefined();
});
test("a calculation noun inside a repair request does not veto a repair skill", () => {
  const skill = { id: "add", description: "Repair addition of two numbers" };
  expect(
    resolveIntent("Make the sum function work with decimals", [skill], skill),
  ).toBe(skill);
  expect(resolveIntent("Calculate the total", [skill], skill)).toBe(skill);
});
