#!/usr/bin/env node
import { Command } from "commander";
import { writeFileSync } from "node:fs";
import { command, output, run, read, Invalid } from "./common.js";
import { evaluateSuite, inspectSkill, exportPublicReport } from "./index.js";
import { doctor, cleanup } from "./runner.js";
import { prepare } from "./model.js";
const cli = new Command("skillproof");
cli
  .command("init")
  .action(() =>
    writeFileSync(
      "suite.yaml",
      read(
        new URL("../examples/tasks.yaml", import.meta.url).pathname
          .replace(/^\/([A-Za-z]:)/, "$1")
          .replaceAll("%20", " "),
      ),
      { flag: "wx" },
    ),
  );
command(cli.command("doctor")).action(async (o) => output(await doctor(), o));
cli.command("cleanup").action(cleanup);
cli
  .command("model")
  .command("prepare")
  .action(async () => output(await prepare()));
command(cli.command("inspect <path>"))
  .option("--installed <path>")
  .option("--model-dir <dir>")
  .action(async (p, o) => output(await inspectSkill(p, o), o));
for (const name of ["evaluate", "route", "compare"]) {
  command(cli.command(name === "compare" ? "compare <a> <b>" : name))
    .requiredOption("--suite <file>")
    .option("--candidate <path>")
    .option("--installed <path>")
    .option("--agent <id>")
    .option("--model <tag>")
    .option("--repeat <n>")
    .option("--max-regressions <n>")
    .option("--min-route-accuracy <n>")
    .action(async (...args: any[]) => {
      const o = args.at(-2);
      if (name === "compare") {
        o.baseline = args[0];
        o.candidate = args[1];
      }
      if (
        (o.maxRegressions !== undefined && !/^\d+$/.test(o.maxRegressions)) ||
        (o.minRouteAccuracy !== undefined &&
          !(+o.minRouteAccuracy >= 0 && +o.minRouteAccuracy <= 1))
      )
        throw new Invalid("Invalid gate");
      const r = await evaluateSuite({ ...o, route: name === "route" });
      if (
        (o.maxRegressions != null && !r.counts.valid) ||
        (o.minRouteAccuracy != null && !r.routing.total)
      )
        r.complete = false;
      output(
        r,
        o,
        r.counts.regressions > +o.maxRegressions ||
          (r.routing.accuracy != null &&
            r.routing.accuracy < +o.minRouteAccuracy),
      );
    });
}
command(cli.command("report <file>")).action((p, o) => {
  const r = JSON.parse(read(p));
  if (r.schemaVersion !== 1 || !r.tool?.startsWith("SkillProof"))
    throw new Invalid("Invalid report");
  output(r, o);
});
command(cli.command("export <file>"))
  .requiredOption("--public")
  .requiredOption("--reproduction <url>")
  .action((p, o) =>
    output(exportPublicReport(JSON.parse(read(p)), o.reproduction), {
      ...o,
      format: "json",
    }),
  );
await run(cli);
