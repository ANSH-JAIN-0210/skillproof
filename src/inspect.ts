import { lstatSync, readdirSync } from "node:fs";
import { join, basename, dirname, resolve } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { read, safe, Invalid, cache, envelope, hash } from "./common.js";
import { vectors, revision } from "./model.js";
const meta = z.strictObject({
  name: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  description: z.string().trim().min(1).max(2048),
  version: z.union([z.string(), z.number()]).optional(),
  license: z.string().optional(),
  compatibility: z.string().optional(),
  metadata: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
  "allowed-tools": z.union([z.string(), z.array(z.string())]).optional(),
});
export function yaml(s: string) {
  try {
    return parse(s, { schema: "core", maxAliasCount: 0 });
  } catch {
    throw new Invalid("Invalid YAML");
  }
}
const words = (s: string): string[] =>
  s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
export function loadSkill(path: string, enabled = true) {
  const p = resolve(path),
    single = lstatSync(p).isFile(),
    root = single ? dirname(p) : p;
  if (single && basename(p) !== "SKILL.md")
    throw new Invalid("Expected SKILL.md");
  const text = read(safe(root, "SKILL.md"), 262144),
    digest = hash(text),
    files: string[] = [];
  let excluded = 0,
    bytes = 0,
    visited = 0;
  function visit(dir: string, depth: number) {
    if (depth > 8) throw new Invalid("Depth limit");
    for (const x of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (++visited > 500) throw new Invalid("File limit");
      if (
        x.isSymbolicLink() ||
        /^(\.|node_modules$|dist$|build$|secrets?|credentials|__pycache__)/i.test(
          x.name,
        )
      ) {
        excluded++;
        continue;
      }
      const id = dir + x.name;
      if (x.isDirectory()) {
        visit(id + "/", depth + 1);
        continue;
      }
      if (!x.isFile() || !/\.(md|json|txt|ts|js|py|ya?ml|sh|csv)$/i.test(id)) {
        excluded++;
        continue;
      }
      const s = read(safe(root, id), 262144);
      if ((bytes += Buffer.byteLength(s)) > 2097152)
        throw new Invalid("Bundle limit");
      files.push(id + ":" + hash(s));
    }
  }
  if (!single) visit("", 0);
  const bundleDigest = single ? null : hash(files.sort().join("\n"));
  const data = cache("skillproof", digest, enabled, () => {
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    if (!m) throw new Invalid("Missing frontmatter");
    const info = meta.parse(yaml(m[1])),
      body = text.slice(m[0].length),
      lines = body.split(/\r?\n/).filter((x) => x.trim());
    return {
      id: info.name,
      description: info.description,
      version: info.version ?? info.metadata?.version ?? null,
      tools: info["allowed-tools"] ?? [],
      headings: lines.filter((x) => x.startsWith("#")),
      references: [...body.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]),
      instructions: lines
        .map((x) => words(x).join(" "))
        .filter((x) => x.length > 12),
      body,
      digest,
      tokens: {
        method: "estimated characters / 4",
        description: Math.ceil(info.description.length / 4),
        body: Math.ceil(body.length / 4),
      },
    };
  });
  return { ...data, bundleDigest, excluded };
}
export type Skill = ReturnType<typeof loadSkill>;
export function inventory(path?: string, enabled = true, exclude?: string) {
  if (!path) return [];
  const dir = resolve(path);
  if (lstatSync(dir).isSymbolicLink()) throw new Invalid("Inventory link");
  const entries = readdirSync(dir, { withFileTypes: true });
  if (entries.length > 500) throw new Invalid("Inventory limit");
  if (entries.some((x) => x.name === "SKILL.md"))
    return [loadSkill(dir, enabled)];
  return entries
    .filter(
      (x) =>
        x.isDirectory() &&
        !x.isSymbolicLink() &&
        !/^(\.|node_modules$|dist$|build$)/.test(x.name) &&
        join(dir, x.name) !== exclude &&
        readdirSync(join(dir, x.name)).includes("SKILL.md"),
    )
    .map((x) => loadSkill(join(dir, x.name), enabled));
}
export async function rankOverlaps(
  a: Skill,
  others: Skill[],
  modelDir?: string,
) {
  const docs = others.map((x) => words(x.description)),
    n = docs.length,
    avg = docs.reduce((v, d) => v + d.length, 0) / n || 1;
  const vec = await vectors(
    [a, ...others].map((x) => x.description),
    modelDir,
  );
  const rows = others.map((x, i) => {
    const d = docs[i],
      shared = [...new Set(words(a.description))].filter((t) => d.includes(t));
    const bm25 = shared.reduce((s, t) => {
      const df = docs.filter((y) => y.includes(t)).length,
        tf = d.filter((y) => y === t).length;
      return (
        s +
        (Math.log(1 + (n - df + 0.5) / (df + 0.5)) * tf * 2.2) /
          (tf + 1.2 * (0.25 + (0.75 * d.length) / avg))
      );
    }, 0);
    const cosine = vec
      ? vec[0].reduce((v, t, j) => v + t * vec[i + 1][j], 0)
      : null;
    const identical = a.digest === x.digest,
      duplicateName = a.id === x.id && !identical;
    return {
      id: x.id,
      digest: x.digest,
      identical,
      duplicateName,
      shared,
      bm25,
      cosine,
      repeated: x.instructions.filter((t) => a.instructions.includes(t)),
      rrf: 0,
      next: identical
        ? "Skip duplicate"
        : duplicateName
          ? "Resolve name collision"
          : "Review shared triggers and run labeled routing tests",
    };
  });
  for (const key of ["bm25", "cosine"] as const)
    rows
      .filter((x) => x[key] != null && x[key]! > 0)
      .sort((a, b) => b[key]! - a[key]! || a.id.localeCompare(b.id))
      .forEach((x, i) => (x.rrf += 1 / (61 + i)));
  return rows.sort((a, b) => b.rrf - a.rrf || a.id.localeCompare(b.id));
}
export async function inspectSkill(
  path: string,
  o: { installed?: string; cache?: boolean; modelDir?: string } = {},
) {
  const { body, ...candidate } = loadSkill(path, o.cache),
    others = inventory(
      o.installed,
      o.cache,
      resolve(path).replace(/[\\/]SKILL.md$/, ""),
    ),
    matches = await rankOverlaps({ ...candidate, body }, others, o.modelDir);
  return {
    ...envelope(
      { digest: candidate.digest, inventory: others.map((x) => x.digest) },
      {
        modelRevision: matches.some((x) => x.cosine !== null) ? revision : null,
      },
    ),
    tool: "SkillProof · inspection",
    mode: matches.some((x) => x.cosine !== null)
      ? "semantic + lexical"
      : "lexical",
    modelRevision: matches.some((x) => x.cosine !== null) ? revision : null,
    candidate,
    matches,
    counts: {
      installed: others.length,
      identical: matches.filter((x) => x.identical).length,
      excluded: candidate.excluded,
    },
  };
}
