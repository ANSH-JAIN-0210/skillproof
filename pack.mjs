import {
  readFileSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const { name, version } = JSON.parse(readFileSync("package.json")),
  bin = name.split("/")[1],
  art = resolve("artifacts");
mkdirSync(art, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), "packed-"));
function run(cwd, args, expected = 0) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    timeout: 150000,
  });
  assert.equal(result.status, expected, result.stderr + "\n" + result.stdout);
  return result.stdout;
}
const pnpm = process.env.npm_execpath;
try {
  run(process.cwd(), [pnpm, "pack", "--pack-destination", art]);
  const tgz = join(art, "ansh-jain-" + bin + "-" + version + ".tgz");
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  run(dir, [pnpm, "add", "--ignore-scripts", tgz]);
  const pkg = join(dir, "node_modules", name),
    cli = join(pkg, "dist/cli.js");
  console.log(
    readdirSync(pkg),
    run(dir, [
      "--input-type=module",
      "-e",
      "import * as sdk from '" + name + "';console.log(Object.keys(sdk))",
    ]),
  );
  if (bin === "impactlens") {
    const { fixture } = await import("./demo.mjs"),
      { root } = fixture();
    for (const head of ["breaking", "repair"]) {
      const args = [
          cli,
          "analyze",
          "--base",
          "base",
          "--head",
          head,
          "--format",
        ],
        code = head === "breaking" ? 1 : 0;
      const json = run(root, [...args, "json"], code);
      assert.equal(JSON.parse(json).counts.confirmed, code * 2);
      writeFileSync(join(art, head + ".json"), json);
      writeFileSync(
        join(art, head + ".html"),
        run(root, [...args, "html"], code),
      );
    }
    rmSync(root, { recursive: true, force: true });
  } else {
    const args = [
      cli,
      "inspect",
      join(pkg, "examples/installed/subscription-migration"),
      "--installed",
      join(pkg, "examples/installed"),
      "--format",
    ];
    writeFileSync(join(art, "inspection.html"), run(dir, [...args, "html"]));
    const runArgs = [
      cli,
      "evaluate",
      "--suite",
      join(pkg, "examples/tasks.yaml"),
      "--candidate",
      args[2],
      "--format",
      "json",
    ];
    const replay = run(dir, [...runArgs, "--agent", "replay"]);
    assert.equal(JSON.parse(replay).counts.regressions, 2);
    writeFileSync(join(art, "simulation.json"), replay);
  }
  console.log("Clean consumer passed", bin);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
