import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { score, routing } from "./dist/index.js";
import assert from "node:assert/strict";

// Recalculate repeat-level metrics from observed results, preserving incomplete attempts.
export function summarize(report) {
  const { repeat, agent, modelDigest } = report.settings;
  assert.equal(agent, "skillproof-local");
  assert.equal(report.simulation, false);
  assert.match(modelDigest, /^[a-f0-9]{64}$/);
  assert.ok(Number.isInteger(repeat) && repeat > 0);
  const observations = report.observations;
  const size = observations.length / repeat;
  assert.ok(Number.isInteger(size) && size > 0);
  const ids = observations.slice(0, size).map((x) => x.id);
  assert.equal(new Set(ids).size, size);
  const paired = report.pairs.length > 0;
  if (paired) assert.equal(report.pairs.length, observations.length);
  const runs = [];
  for (let index = 0; index < repeat; index++) {
    const start = index * size,
      end = start + size;
    const rows = observations.slice(start, end);
    assert.deepEqual(
      rows.map((x) => x.id),
      ids,
    );
    const result = { repeat: index + 1 };
    if (paired) {
      const pairs = report.pairs.slice(start, end);
      assert.deepEqual(
        pairs.map((x) => x.id),
        ids,
      );
      assert.deepEqual(
        pairs.map((x) => x.candidate.selected),
        rows.map((x) => x.selected),
      );
      const {
        counts,
        baseline,
        candidate,
        delta,
        meanTokenDelta,
        meanMsDelta,
      } = score(pairs);
      Object.assign(result, {
        counts,
        baseline,
        candidate,
        delta,
        meanTokenDelta,
        meanMsDelta,
      });
    } else Object.assign(result, routing(rows));
    runs.push(result);
  }
  const disagreement = ids.filter(
    (id, i) =>
      new Set(
        runs.map((_, k) => JSON.stringify(observations[k * size + i].selected)),
      ).size > 1,
  );
  const aggregate = paired ? score(report.pairs) : routing(observations);
  if (paired) assert.deepEqual(aggregate.counts, report.counts);
  else assert.deepEqual(aggregate, report.routing);
  return {
    suite: report.input.suiteId,
    model: report.settings.model,
    modelDigest,
    repeat,
    cases: size,
    runs,
    selectionDisagreement: disagreement,
    ...(paired
      ? {
          outcomeDisagreement: aggregate.disagreement,
          totals: aggregate.counts,
          baseline: aggregate.baseline,
          candidate: aggregate.candidate,
          delta: aggregate.delta,
        }
      : { totals: aggregate }),
  };
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  for (const file of process.argv.slice(2))
    console.log(
      JSON.stringify(
        summarize(JSON.parse(readFileSync(file, "utf8"))),
        null,
        2,
      ),
    );
}
