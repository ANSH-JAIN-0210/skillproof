import { evaluateSuite, inspectSkill } from "./dist/index.js";
const candidate = "examples/installed/subscription-migration",
  installed = "examples/installed";
const r = await inspectSkill(candidate, { installed });
console.log(r.mode, r.counts, r.matches[0]);
const p = await evaluateSuite({
  candidate,
  installed,
  agent: "replay",
  suite: "examples/tasks.yaml",
});
console.log(p.tool, p.counts, p.delta);
