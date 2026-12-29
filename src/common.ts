import * as fs from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import { homedir } from "node:os";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Command } from "commander";
import { ZodError } from "zod";
export const hash = (v: string | Buffer) =>
  createHash("sha256").update(v).digest("hex");
export class Invalid extends Error {}
export function safe(root: string, file: string) {
  const p = resolve(root, file),
    r = relative(root, p);
  if (
    isAbsolute(r) ||
    r.startsWith("..") ||
    r.includes(":") ||
    fs.lstatSync(root).isSymbolicLink()
  )
    throw new Invalid("Unsafe root or traversal");
  let cur = root;
  for (const name of r.split(/[\\/]/)) {
    cur = join(cur, name);
    if (fs.lstatSync(cur).isSymbolicLink()) throw new Invalid("Link excluded");
  }
  return p;
}
export function read(p: string, max = 1048576) {
  const s = fs.lstatSync(p);
  if (!s.isFile() || s.size > max) throw new Invalid("Invalid file or size");
  const data = fs.readFileSync(p, "utf8");
  if (data.includes("\0")) throw new Invalid("Binary input");
  return data;
}
export function envelope(
  input: unknown,
  config: unknown,
  diagnostics: string[] = [],
) {
  return {
    schemaVersion: 1,
    toolVersion: "0.1.0",
    runId: randomUUID(),
    timestamp: new Date().toISOString(),
    input,
    inputDigest: hash(JSON.stringify(input)),
    configurationDigest: hash(JSON.stringify(config)),
    mode: "lexical",
    complete: true,
    diagnostics,
  };
}
export function cache<T>(
  name: string,
  key: string,
  enabled: boolean,
  calc: () => T,
): T {
  if (!enabled) return calc();
  const dir = join(homedir(), ".cache", name);
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, "v1.db"), { timeout: 2000 });
  let computed: { value: T } | undefined;
  try {
    db.exec("CREATE TABLE IF NOT EXISTS results(k TEXT PRIMARY KEY,v TEXT);");
    if (key === "clear") {
      db.exec("DELETE FROM results; VACUUM");
      return calc();
    }
    const k = hash("0.1.0-parser4-lexical" + key),
      row = db.prepare("SELECT v FROM results WHERE k=?").get(k);
    if (row)
      try {
        return JSON.parse(String(row.v));
      } catch {}
    const result = calc();
    computed = { value: result };
    const v = JSON.stringify(result);
    if (v.length < 1000000) {
      db.prepare("INSERT OR REPLACE INTO results VALUES(?,?)").run(k, v);
      db.exec(
        "DELETE FROM results WHERE rowid NOT IN (SELECT rowid FROM results ORDER BY rowid DESC LIMIT 64)",
      );
    }
    return result;
  } catch (error) {
    if (
      key === "clear" ||
      !(error instanceof Error) ||
      !("errcode" in error) ||
      ![5, 6].includes(Number(error.errcode))
    )
      throw error;
    return computed ? computed.value : calc();
  } finally {
    db.close();
  }
}
const esc = (x: unknown) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function output(r: any, o: any = {}, gate = false) {
  const raw = JSON.stringify(r, null, 2),
    items: any[] = r.findings ?? r.matches ?? r.pairs ?? [],
    title = r.tool ?? "Report";
  const label = (x: any) =>
    x.field
      ? [x.method, x.route, x.client, x.field, x.confidence, x.kind].join(" · ")
      : (x.id ?? "Details");
  const summary = [
    title,
    r.complete === false ? "Incomplete" : "",
    JSON.stringify(r.counts),
    ...(r.diagnostics ?? []),
    ...items.map(
      (x) =>
        label(x) +
        " " +
        (x.evidence ?? [])
          .map(
            (e: any) => e.span.file + ":" + e.span.line + ":" + e.span.column,
          )
          .join(" → "),
    ),
  ]
    .filter(Boolean)
    .join("\n");
  let body = raw;
  switch (o.format ?? "text") {
    case "json":
      break;
    case "text":
      body = items.length ? summary : raw;
      break;
    case "md":
      body =
        "## " +
        esc(title) +
        "\n\n    " +
        esc(summary + "\n" + raw).replaceAll("\n", "\n    ");
      break;
    case "html":
      body =
        '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'"><title>' +
        esc(title) +
        "</title><style>body{max-width:860px;margin:auto;padding:5vw;font:17px/1.6 system-ui;color:#163745;background:#f6faf9;overflow-wrap:anywhere}details{background:white;border-left:4px solid #008275;margin:16px 0;padding:16px}summary{cursor:pointer;font-weight:600}pre{white-space:pre-wrap}#confirmed:checked~.possible,#confirmed:checked~.unknown,#gaps:checked~.confirmed,#gaps:checked~.possible{display:none}</style><h1>" +
        esc(title) +
        "</h1><pre>" +
        esc(JSON.stringify(r.counts, null, 2) ?? "") +
        "</pre><p>" +
        esc(r.diagnostics?.join(" • ") ?? "") +
        "</p>" +
        (r.findings
          ? "<input name=f type=radio id=all checked><label for=all>All</label> <input name=f type=radio id=confirmed><label for=confirmed>Confirmed</label> <input name=f type=radio id=gaps><label for=gaps>Gaps</label>"
          : "") +
        items
          .map(
            (x) =>
              '<details class="' +
              (["confirmed", "possible", "unknown"].includes(x.confidence)
                ? x.confidence
                : "item") +
              '"><summary>' +
              esc(label(x)) +
              "</summary><pre>" +
              esc(JSON.stringify(x, null, 2)) +
              "</pre></details>",
          )
          .join("") +
        "<details open><summary>Full evidence</summary><pre>" +
        esc(raw) +
        "</pre></details>";
      break;
    default:
      throw new Invalid("Unknown format");
  }
  if (o.out) fs.writeFileSync(o.out, body + "\n", { flag: "wx" });
  else console.log(body);
  process.exitCode = r.complete === false ? 3 : gate ? 1 : 0;
}
export function command(c: Command) {
  return c
    .option("--format <format>")
    .option("--out <file>")
    .option("--no-cache");
}
export async function run(c: Command) {
  c.command("cache clear").action((op) => {
    if (op !== "clear") throw new Invalid("Expected cache clear");
    cache(c.name(), "clear", true, () => null);
  });
  try {
    await c.exitOverride().parseAsync();
  } catch (e: any) {
    if (e.exitCode === 0) return;
    console.error(e.message);
    process.exitCode =
      e instanceof Invalid ||
      e instanceof ZodError ||
      e.code?.startsWith("commander")
        ? 2
        : 3;
  }
}
