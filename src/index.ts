import { z } from "zod";
import { inventory, loadSkill, yaml } from "./inspect.js";
import {
  suite,
  doctor,
  trial,
  fixtures,
  image,
  routingPolicy,
  type Trial,
} from "./runner.js";
import { read, envelope, hash, Invalid } from "./common.js";
import { publicReport } from "./public.js";
import { reportSchema } from "./report.js";
export { reportSchema, type EvaluationReport } from "./report.js";
export * from "./inspect.js";
export * from "./public.js";
export { suite } from "./runner.js";
type Pair = { id: string; baseline: Trial; candidate: Trial };
export function score(pairs: Pair[]) {
  const counts = {
    retained: 0,
    gains: 0,
    regressions: 0,
    persistent: 0,
    incomplete: 0,
  };
  const outcomes = new Map<string, Set<string>>();
  let token = 0,
    tn = 0,
    time = 0;
  const results = pairs.map((p) => {
    const a = p.baseline.pass,
      b = p.candidate.pass;
    const category =
      a == null || b == null
        ? "incomplete"
        : a
          ? b
            ? "retained"
            : "regressions"
          : b
            ? "gains"
            : "persistent";
    counts[category]++;
    if (category !== "incomplete") {
      const set = outcomes.get(p.id) ?? new Set();
      set.add(category);
      outcomes.set(p.id, set);
      time += p.candidate.ms - p.baseline.ms;
      if (p.candidate.tokens != null && p.baseline.tokens != null) {
        token += p.candidate.tokens - p.baseline.tokens;
        tn++;
      }
    }
    return { ...p, category };
  });
  const valid = pairs.length - counts.incomplete;
  return {
    pairs: results,
    counts: { ...counts, valid },
    complete: !!valid && !counts.incomplete,
    disagreement: [...outcomes].filter((x) => x[1].size > 1).map((x) => x[0]),
    baseline: valid
      ? (100 * (counts.retained + counts.regressions)) / valid
      : null,
    candidate: valid ? (100 * (counts.retained + counts.gains)) / valid : null,
    delta: valid ? (100 * (counts.gains - counts.regressions)) / valid : null,
    meanTokenDelta: tn ? token / tn : null,
    meanMsDelta: valid ? time / valid : null,
  };
}
export function routing(
  rows: { expected: string | null; selected: string[] | null }[],
) {
  let correct = 0,
    unknown = 0,
    wrong = 0,
    missed = 0,
    falseActivations = 0,
    extra = 0;
  for (const { expected, selected } of rows) {
    if (!selected) {
      unknown++;
      continue;
    }
    extra += Math.max(0, selected.length - 1);
    if ((selected[0] ?? null) === expected) correct++;
    else if (!expected) falseActivations++;
    else if (!selected.length) missed++;
    else wrong++;
  }
  const total = rows.length - unknown;
  return {
    correct,
    unknown,
    wrong,
    missed,
    falseActivations,
    extra,
    total,
    accuracy: total ? correct / total : null,
    wrongRate: total ? wrong / total : null,
  };
}
type Opt = {
  suite: string;
  installed?: string;
  agent?: string;
  candidate?: string;
  baseline?: string;
  repeat?: number;
  model?: string;
  route?: boolean;
  cache?: boolean;
};
export async function evaluateSuite(o: Opt) {
  const source = read(o.suite),
    s = suite.parse(yaml(source)),
    repeat = z.coerce
      .number()
      .int()
      .min(1)
      .max(20)
      .parse(o.repeat ?? 1),
    agent = z
      .enum(["skillproof-local", "replay"])
      .parse(o.agent ?? "skillproof-local");
  if (
    !o.route &&
    (!o.candidate ||
      s.cases.some(
        (c) =>
          !c.checks.some((x) => x.kind === "fixtureTest") ||
          !c.checks.some((x) => x.kind === "allowedChanges"),
      ))
  )
    throw new Invalid("Require candidate, validator and allowed changes");
  const a = o.baseline ? loadSkill(o.baseline, o.cache) : null,
    b = o.candidate ? loadSkill(o.candidate, o.cache) : null;
  if (a && a.id !== b?.id) throw new Invalid("Version names differ");
  const skills = inventory(o.installed, o.cache).filter((x) => x.id !== b?.id);
  if (new Set(skills.map((x) => x.id)).size !== skills.length)
    throw new Invalid("Duplicate inventory names");
  const simulation = agent === "replay",
    model = o.model ?? "qwen2.5-coder:3b";
  const status = simulation
    ? {
        complete: true,
        diagnostics: ["Simulation only. No agent evidence."],
        modelDigest: null,
      }
    : await doctor(model);
  const settings = {
    repeat,
    agent,
    model,
    modelDigest: status.modelDigest,
    seed: 42,
    temperature: 0,
    turns: 12,
    seconds: 120,
    contextTokens: 4096,
    routingPolicy,
    editor: "preserve-single-line-text-endings-v1",
    workerImage: image,
    fixtureDigest: hash(JSON.stringify(fixtures)),
    inventoryDigest: hash(
      JSON.stringify(skills.map((x) => [x.id, x.digest, x.bundleDigest])),
    ),
    runtime: process.version,
  };
  const base = {
    ...envelope(
      {
        suiteId: s.id,
        suiteDigest: hash(source),
        baseline: a?.digest ?? null,
        candidate: b?.digest ?? null,
      },
      settings,
      status.diagnostics,
    ),
    settings,
    tool: simulation
      ? "SkillProof · SIMULATION"
      : "SkillProof · skillproof-local",
    mode: agent,
    simulation,
    identity: b
      ? {
          catalogId: b.id,
          sourceDigest: b.digest,
          bundleDigest: b.bundleDigest,
          version: b.version == null ? null : String(b.version),
        }
      : null,
  };
  const pairs: Pair[] = [],
    observations: {
      id: string;
      expected: string | null;
      selected: string[] | null;
    }[] = [];
  for (let k = 0; k < repeat; k++)
    for (const [i, c] of s.cases.entries()) {
      const arm = async (candidate: boolean): Promise<Trial> => {
        const skill = candidate ? b : a;
        if (!status.complete)
          return {
            pass: null,
            selected: null,
            events: [],
            ms: 0,
            tokens: null,
            error: "unavailable",
          };
        if (simulation)
          return {
            pass: candidate ? i % 3 !== 1 : i % 3 !== 0,
            selected: skill ? [skill.id] : [],
            events: ["simulated"],
            ms: 0,
            tokens: null,
          };
        return trial(
          c,
          [...skills, ...(skill ? [skill] : [])],
          model,
          !!o.route,
        );
      };
      const first = (i + k) % 2 === 0;
      const baseline = o.route ? null : first ? await arm(false) : undefined,
        candidate = await arm(true);
      observations.push({
        id: c.id,
        expected: c.expectedRoute,
        selected: candidate.selected,
      });
      if (!o.route)
        pairs.push({
          id: c.id,
          baseline: baseline ?? (await arm(false)),
          candidate,
        });
    }
  const routes = routing(observations);
  return {
    ...base,
    ...score(pairs),
    routing: routes,
    observations,
    ...(o.route ? { complete: routes.unknown === 0 && routes.total > 0 } : {}),
  };
}
export const compareVersions = (baseline: string, candidate: string, o: Opt) =>
  evaluateSuite({ ...o, baseline, candidate });
export function exportPublicReport(
  r: Awaited<ReturnType<typeof evaluateSuite>>,
  reproduction: string,
) {
  if (
    r.simulation !== false ||
    r.mode !== "skillproof-local" ||
    !r.identity ||
    !r.counts.valid ||
    r.settings?.agent !== "skillproof-local" ||
    !r.pairs?.length ||
    r.pairs.some((p) =>
      [p.baseline, p.candidate].some((t) => t.events?.includes("simulated")),
    )
  )
    throw new Invalid("Requires observed evaluation");
  reportSchema.parse(r);
  const verified = score(r.pairs);
  if (
    Object.entries(verified.counts).some(
      ([key, v]) => v !== r.counts[key as keyof typeof r.counts],
    ) ||
    r.pairs.length !== r.observations.length ||
    r.identity.sourceDigest !== (r.input as any).candidate
  )
    throw new Invalid("Inconsistent evaluation evidence");
  if (
    r.pairs.some(
      (pair, i) =>
        pair.category !== verified.pairs[i].category ||
        pair.id !== r.observations[i].id ||
        JSON.stringify(pair.candidate.selected) !==
          JSON.stringify(r.observations[i].selected),
    )
  )
    throw new Invalid("Inconsistent evaluation evidence");
  const { correct, total, unknown } = routing(r.observations);
  return publicReport.parse({
    schemaVersion: "skillproof.public.v1",
    ...r.identity,
    scope: "SKILL.md",
    suiteId: r.input && (r.input as any).suiteId,
    suiteDigest: (r.input as any).suiteDigest,
    model: r.settings.model.replaceAll(":", "-"),
    modelDigest: r.settings.modelDigest,
    agent: r.mode,
    agentVersion: "0.1.0",
    toolVersion: r.toolVersion,
    timestamp: r.timestamp,
    repeat: r.settings.repeat,
    ...r.counts,
    routing: { correct, total, unknown },
    reproduction,
  });
}
