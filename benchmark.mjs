import { evaluateSuite } from "./dist/index.js";
import { cpus } from "node:os";
const start = performance.now(),
  r = await evaluateSuite({
    route: true,
    suite: "examples/routing.yaml",
    installed: "examples/installed",
    agent: "skillproof-local",
    repeat: 3,
  });
console.log(
  JSON.stringify(
    {
      cpu: cpus()[0].model,
      peakKiB: process.resourceUsage().maxRSS,
      ms: performance.now() - start,
      ...r,
    },
    null,
    2,
  ),
);
if (!r.complete) process.exitCode = 3;
