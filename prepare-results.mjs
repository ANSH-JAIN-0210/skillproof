import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { reportSchema, exportPublicReport } from "./dist/index.js";
import { summarize } from "./summarize.mjs";
const [folder, run, sha] = process.argv.slice(2);
assert.match(run, /^[0-9]+$/);
assert.match(sha, /^[a-f0-9]{40}$/);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const previous = read("docs/tasks.json");
const docs = {};
for (const key of ["tasks", "routing"]) {
  const report = read(folder + "/" + key + ".json");
  reportSchema.parse(report);
  assert.ok(report.complete && !report.simulation);
  assert.equal(report.settings.repeat, 3);
  assert.equal(report.input.suiteId, key);
  assert.equal(
    report.input.suiteDigest,
    digest(readFileSync("examples/" + key + ".yaml")),
  );
  assert.equal(report.settings.modelDigest, previous.settings.modelDigest);
  assert.equal(report.settings.fixtureDigest, previous.settings.fixtureDigest);
  assert.equal(report.settings.editor, "preserve-single-line-text-endings-v1");
  const summary = summarize(report);
  assert.equal(summary.cases, key === "tasks" ? 6 : 50);
  if (key === "tasks") {
    assert.equal(report.input.candidate, previous.input.candidate);
    assert.equal(report.counts.valid, 18);
    assert.ok(report.pairs.every((p) => p.baseline.selected.length === 0));
    const spelling = report.pairs.filter((p) => p.id === "positive-1");
    assert.equal(spelling.length, 3);
    console.log(
      "Spelling outcomes",
      spelling.map((p) => [p.baseline.pass, p.candidate.pass]),
    );
    assert.ok(
      spelling.every((p) => p.baseline.pass && p.candidate.pass),
      "Spelling task still failing",
    );
    const publicResult = exportPublicReport(
      report,
      "https://github.com/ANSH-JAIN-0210/skillproof/commit/" + sha,
    );
    docs[folder + "/public.json"] = json(publicResult);
  } else {
    assert.equal(report.routing.total, 150);
    assert.equal(report.routing.unknown, 0);
  }
  docs["docs/" + key + ".json"] = json(report);
  docs["docs/benchmarks/" + key + ".json"] = json(summary);
  console.log(key, summary.totals);
}
const link = "https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/" + run;
const ui = readFileSync("docs/report.js", "utf8");
assert.match(ui, /actions\/runs\/\d+/);
docs["docs/report.js"] = ui.replace(
  /https:\/\/github.com\/ANSH-JAIN-0210\/skillproof\/actions\/runs\/\d+/,
  link,
);
for (const [file, contents] of Object.entries(docs))
  writeFileSync(file, contents);
