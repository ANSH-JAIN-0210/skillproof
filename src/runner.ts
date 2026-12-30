import { z } from "zod";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import type { Skill } from "./inspect.js";
export const image =
  "node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202";
export const fixtures = {
  "subscription-client": {
    "src/renewal.ts": "module.exports = subscription => subscription.isActive",
    "src/help.txt": "Renew subscripton\n",
  },
  "date-boundary": { "src/date.js": "module.exports = n => n > 30" },
  "json-shape": { "src/data.json": '{"items":[3,1,2]}' },
  regression: { "src/sum.js": "module.exports = (a,b) => a-b" },
  unrelated: { "src/title.txt": "Old title" },
  "ui-copy": { "src/help.txt": "Renew subscripton\n" },
};
const validators = {
  "active-and-inactive":
    "const fn=require('./src/renewal.ts');for(const status of ['ACTIVE','INACTIVE',undefined,'UNKNOWN'])assert.equal(fn({status}),status==='ACTIVE')",
  "spelling-fixed":
    "assert.equal(read('src/help.txt'),'Renew subscription\\n')",
  date: "const fn=require('./src/date.js');for(const n of [29,30,31])assert.equal(fn(n),n>=30)",
  json: "assert.deepEqual(JSON.parse(read('src/data.json')),{items:[1,2,3]})",
  sum: "const fn=require('./src/sum.js');assert.equal(fn(3,2),5);assert.equal(fn(-4,4),0)",
  title: "assert.equal(read('src/title.txt'),'Dashboard')",
};
const id = z.string().regex(/^[\w-]{1,80}$/),
  path = z.string().regex(/^src\/[\w-]+\.(ts|txt|js|json)$/);
export const suite = z
  .strictObject({
    schemaVersion: z.literal(1),
    id,
    cases: z
      .array(
        z.strictObject({
          id,
          fixture: z.enum(Object.keys(fixtures) as (keyof typeof fixtures)[]),
          prompt: z.string().min(1).max(3000),
          expectedRoute: id.nullable(),
          checks: z
            .array(
              z.discriminatedUnion("kind", [
                z.strictObject({
                  kind: z.literal("fixtureTest"),
                  id: z.enum(
                    Object.keys(validators) as (keyof typeof validators)[],
                  ),
                }),
                z.strictObject({
                  kind: z.literal("allowedChanges"),
                  paths: z.array(path),
                }),
              ]),
            )
            .max(10),
        }),
      )
      .min(1)
      .max(200),
  })
  .refine((s) => new Set(s.cases.map((x) => x.id)).size === s.cases.length);
export type Case = z.infer<typeof suite>["cases"][number];
const action = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("finish") }),
  z.strictObject({ action: z.literal("select_skill"), id }),
  z.strictObject({ action: z.literal("read_file"), path }),
  z.strictObject({
    action: z.literal("write_file"),
    path,
    content: z.string().max(8192),
  }),
]);
function docker(args: string[], input = "", timeout = 10000) {
  return spawnSync("docker", args, {
    input,
    encoding: "utf8",
    timeout,
    maxBuffer: 65536,
    windowsHide: true,
  });
}
export async function doctor(model = "qwen2.5-coder:3b") {
  const sandbox = docker(["image", "inspect", image]).status === 0;
  const models = await fetch("http://127.0.0.1:11434/api/tags", {
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  })
    .then((x) => x.json() as Promise<any>)
    .catch(() => null);
  const digest = models?.models?.find((x: any) => x.name === model)?.digest;
  return {
    sandbox,
    image,
    model,
    modelDigest: digest ?? null,
    complete: !!(sandbox && digest),
    diagnostics: [
      ...(sandbox ? [] : ["Start Docker and run docker pull " + image]),
      ...(digest ? [] : ["Start Ollama with " + model]),
    ],
  };
}
export function cleanup() {
  const res = docker([
    "ps",
    "-aq",
    "--filter",
    "label=skillproof.disposable=v1",
    "--filter",
    "status=exited",
  ]);
  if (res.status !== 0) throw Error("Docker unavailable");
  for (const x of res.stdout.split(/\s+/))
    if (/^[a-f0-9]{12}$/.test(x)) docker(["rm", x]);
}
function isolated(
  files: Record<string, string>,
  code: string,
  timeout: number,
) {
  const name = "skillproof-" + randomUUID();
  const init =
    "const fs=require('node:fs'),assert=require('node:assert/strict'),read=p=>fs.readFileSync(p,'utf8');fs.mkdirSync('src');const files=JSON.parse(read(0));for(const [p,v] of Object.entries(files))fs.writeFileSync(p,v);";
  try {
    const r = docker(
      [
        "run",
        "--rm",
        "--pull=never",
        "--name",
        name,
        "--label",
        "skillproof.disposable=v1",
        "--network=none",
        "--user=1000:1000",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--read-only",
        "--tmpfs",
        "/work:rw,noexec,nosuid,size=8m,uid=1000,gid=1000",
        "-w",
        "/work",
        "--cpus=1",
        "--memory=1g",
        "--pids-limit=64",
        "-i",
        image,
        "node",
        "-e",
        init + code,
      ],
      JSON.stringify(files),
      Math.max(1, Math.min(timeout, 10000)),
    );
    if (r.status !== 0) throw Error("worker");
    return r.stdout;
  } finally {
    docker(["rm", "-f", name], "", 3000);
  }
}
export type Trial = {
  pass: boolean | null;
  selected: string[] | null;
  events: string[];
  ms: number;
  tokens: number | null;
  error?: string;
};
export function actionFormat(
  skills: Skill[],
  selected: string[],
  files: Record<string, string>,
  route: boolean,
) {
  const ids = skills.map((s) => s.id).filter((id) => !selected.includes(id));
  const choices = [
    "finish",
    ...(!route ? ["read_file", "write_file"] : []),
    ...(ids.length ? ["select_skill"] : []),
  ];
  return {
    type: "object",
    properties: {
      action: { type: "string", enum: choices },
      ...(ids.length ? { id: { type: "string", enum: ids } } : {}),
      ...(!route
        ? {
            path: { type: "string", enum: Object.keys(files) },
            content: { type: "string" },
          }
        : {}),
    },
    required: ["action"],
    additionalProperties: false,
  };
}
export const routingPolicy = "intent-resolution-v5";
export function selectionPrompt(skills: Skill[]) {
  const options = JSON.stringify(
    skills.map(({ id, description }) => ({ id, description })),
  );
  return (
    'Decide whether a listed skill directly covers the requested operation. Default to {"skill":"no_skill"} for unrelated tasks, explanations, or a different operation on the same subject. Only choose a skill when the request calls for its specific procedure. Return {"skill":"exact id"} for a direct match. Available skills: ' +
    options
  );
}
// Match equivalent phrasing only when the requested operation and target agree.
// A general topic match is insufficient to override an abstention.
export function resolveIntent(
  prompt: string,
  skills: Skill[],
  proposed?: Skill,
) {
  const text = prompt.trim().toLowerCase();
  const measurement =
    /\b(?:met(?:re|er)s?|kilomet(?:re|er)s?|centimet(?:re|er)s?|feet|inches|miles|kilograms?|pounds?|lit(?:re|er)s?|degrees?|units?)\b/;
  const image =
    /\b(?:photo(?:graph)?s?|pictures?|images?|illustrations?|graphics?)\b/;
  const accessibility =
    /\b(?:non[- ]?visual|blind|low vision|visually impaired|screen readers?|alt(?:ernative)? text|accessibility|accessible)\b/;
  const calculation =
    /^(?:please\s+)?(?:count|calculate|compute|tally|measure|quantify|sum|how many|how long)\b/;
  const edit =
    /\b(?:change|edit|fix|repair|update|rename|rewrite|label|add|modify|replace|format|adjust)\b/;
  if (calculation.test(text) && !edit.test(text)) {
    if (
      proposed &&
      !calculation.test(proposed.description.toLowerCase()) &&
      !/\b(?:addition|arithmetic|totals?|sums?|counts?|calculations?)\b/i.test(
        proposed.description,
      )
    )
      return undefined;
    return proposed;
  }
  if (proposed) return proposed;
  const alt =
    image.test(text) &&
    accessibility.test(text) &&
    /\b(?:describe|description|write|add|provide|generate|caption|explain|label)\b/.test(
      text,
    );
  const unit =
    measurement.test(text) &&
    /\b(?:add|append|label|display|show|include|suffix|attach|annotate)\b/.test(
      text,
    ) &&
    /\b(?:field|value|amount|number|distance|weight|temperature|length|height|width|measurement|quantity|speed|duration|size|volume|price|mass|reading|axis|label)\b/.test(
      text,
    );
  if (!alt && !unit) return undefined;
  const matches = skills.filter(({ description }) => {
    const d = description.toLowerCase();
    return (
      (alt &&
        image.test(d) &&
        /\b(?:alt(?:ernative)? text|accessible description|image description)\b/.test(
          d,
        )) ||
      (unit &&
        /\b(?:label|display|append|annotate|suffix)\b/.test(d) &&
        /\b(?:units?|measurements?)\b/.test(d))
    );
  });
  return matches.length === 1 ? matches[0] : undefined;
}
export function selectionFormat(skills: Skill[]) {
  return {
    type: "object",
    properties: {
      skill: { type: "string", enum: ["no_skill", ...skills.map((s) => s.id)] },
    },
    required: ["skill"],
    additionalProperties: false,
  };
}
// Single-line plain text edits preserve the original file terminator.
export function textEdit(path: string, original: string, replacement: string) {
  if (
    !path.endsWith(".txt") ||
    !/^[^\r\n]*(?:\r\n|\n|\r)?$/.test(original) ||
    !/^[^\r\n]*(?:\r\n|\n|\r)?$/.test(replacement)
  )
    return replacement;
  const ending = original.match(/(?:\r\n|\n|\r)$/)?.[0] ?? "";
  return replacement.replace(/(?:\r\n|\n|\r)$/, "") + ending;
}
export function readMessage(path: string, content: string) {
  if (!path.endsWith(".txt"))
    return "File contents:\n" + content + "\nWrite the corrected file now.";
  return (
    "File contents as a JSON string: " +
    JSON.stringify(content) +
    "\nEdit only the requested text. Preserve all other characters, including punctuation and whitespace. Send the full corrected text as content. The editor preserves the original line ending."
  );
}
export async function trial(
  c: Case,
  skills: Skill[],
  model: string,
  route: boolean,
): Promise<Trial> {
  const start = Date.now(),
    events: string[] = [],
    selected: string[] = [],
    original: Record<string, string> = fixtures[c.fixture],
    files = { ...original };
  let tokens: number | null = 0;
  const result = (pass: boolean | null, error?: string) => ({
    pass,
    selected: pass === null ? null : selected,
    events,
    ms: Date.now() - start,
    tokens,
    error,
  });
  const messages = [
    {
      role: "system",
      content:
        "Return one JSON object per turn. " +
        "Work directly on the task. Use skill instructions only when provided. " +
        (route
          ? 'Return {"action":"finish"} when no skill applies or selection is complete.'
          : 'Read the relevant file with {"action":"read_file","path":"<workspace path>"}, then use {"action":"write_file","path":"<workspace path>","content":"<complete replacement>"}. End with {"action":"finish"}. Workspace: ' +
            Object.keys(files)),
    },
    { role: "user", content: c.prompt },
  ];
  try {
    for (let turn = 0; turn < 12; turn++) {
      const remaining = 120000 - (Date.now() - start);
      if (remaining <= 0) return result(false, "budget");
      const choosing = turn === 0 && skills.length > 0;
      const requestMessages = choosing
        ? [
            {
              role: "system",
              content: selectionPrompt(skills),
            },
            { role: "user", content: c.prompt },
          ]
        : messages;
      const res = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(Math.min(45000, remaining)),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          messages: requestMessages,
          format: choosing
            ? selectionFormat(skills)
            : actionFormat([], selected, files, route),
          options: {
            temperature: 0,
            seed: 42,
            num_predict: 1024,
            num_ctx: 4096,
          },
        }),
      });
      if (!res.ok) {
        const message = await res.text();
        return result(
          null,
          "inference-" +
            res.status +
            "-" +
            (/memory/i.test(message)
              ? "memory"
              : /grammar|schema|format/i.test(message)
                ? "schema"
                : /runner/i.test(message)
                  ? "runner"
                  : "request"),
        );
      }
      const data: any = await res.json();
      tokens =
        tokens === null ||
        data.eval_count == null ||
        data.prompt_eval_count == null
          ? null
          : tokens + data.eval_count + data.prompt_eval_count;
      let a: z.infer<typeof action>;
      try {
        const x = JSON.parse(data.message.content);
        if (choosing) {
          const choice = z.strictObject({ skill: z.string() }).parse(x).skill;
          const proposed = skills.find((s) => s.id === choice);
          if (choice !== "no_skill" && !proposed)
            return result(false, "unknown-selection");
          const match = resolveIntent(c.prompt, skills, proposed);
          if (match !== proposed)
            events.push(match ? "semantic_match" : "operation_mismatch");
          if (match) {
            selected.push(match.id);
            events.push("select_skill");
            messages.push(
              {
                role: "assistant",
                content: JSON.stringify({
                  action: "select_skill",
                  id: match.id,
                }),
              },
              {
                role: "user",
                content:
                  match.body.slice(0, 12000) +
                  "\nNow read the relevant file, write the edit and finish.",
              },
            );
          } else events.push("no_skill");
          if (route) return result((selected[0] ?? null) === c.expectedRoute);
          continue;
        }
        if (x.action === "select_skill")
          return result(false, "unknown-selection");
        a = action.parse(
          x.action === "finish"
            ? { action: x.action }
            : x.action === "select_skill"
              ? { action: x.action, id: x.id }
              : x.action === "read_file"
                ? { action: x.action, path: x.path }
                : { action: x.action, path: x.path, content: x.content },
        );
      } catch {
        return result(false, "invalid-action");
      }
      events.push(a.action + ("path" in a ? " " + a.path : ""));
      messages.push({ role: "assistant", content: JSON.stringify(a) });
      if (a.action === "finish") {
        if (route) return result((selected[0] ?? null) === c.expectedRoute);
        for (const check of c.checks) {
          if (check.kind === "allowedChanges") {
            if (
              [
                ...new Set([...Object.keys(original), ...Object.keys(files)]),
              ].some(
                (p) => original[p] !== files[p] && !check.paths.includes(p),
              )
            )
              return result(false, "forbidden-change");
          } else if (
            isolated(
              files,
              "try{" +
                validators[check.id] +
                ";process.stdout.write('ok')}catch{process.stdout.write('fail')}",
              120000 - (Date.now() - start),
            ) !== "ok"
          )
            return result(false, "validator");
        }
        return result(true);
      }
      let reply = "";
      if (a.action === "select_skill") {
        const s = skills.find((x) => x.id === a.id);
        if (!s || selected.includes(a.id))
          return result(false, "unknown-selection");
        selected.push(s.id);
        reply =
          s.body.slice(0, 12000) +
          (route
            ? " Finish if selection is complete."
            : " Now read the file, write the edit and finish.");
      } else if (route || !Object.hasOwn(files, a.path))
        return result(false, "forbidden-path");
      else {
        if (a.action === "write_file") {
          const updated = textEdit(a.path, original[a.path], a.content);
          if (Buffer.byteLength(updated) > 8192)
            return result(false, "file-limit");
          files[a.path] = updated;
          if (updated !== a.content) events.push("preserved_line_ending");
        }
        reply = isolated(
          files,
          "process.stdout.write(read(" + JSON.stringify(a.path) + "))",
          120000 - (Date.now() - start),
        );
      }
      messages.push({
        role: "user",
        content:
          a.action === "write_file"
            ? "File saved. Finish if complete."
            : a.action === "read_file"
              ? readMessage(a.path, reply)
              : reply,
      });
    }
    return result(false, "budget");
  } catch (err) {
    return result(
      null,
      err instanceof Error && err.message === "worker"
        ? "worker"
        : err instanceof Error && err.name === "TimeoutError"
          ? "timeout"
          : "transport",
    );
  }
}
