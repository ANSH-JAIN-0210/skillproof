import { z } from "zod";
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const count = z.number().int().nonnegative();
const trial = z.strictObject({
  pass: z.boolean().nullable(),
  selected: z.array(z.string()).nullable(),
  events: z.array(z.string()),
  ms: count,
  tokens: count.nullable(),
  error: z.string().optional(),
});
const pair = z.strictObject({
  id: z.string(),
  baseline: trial,
  candidate: trial,
  category: z.enum([
    "incomplete",
    "retained",
    "gains",
    "regressions",
    "persistent",
  ]),
});
const counts = z.strictObject({
  valid: count,
  incomplete: count,
  retained: count,
  gains: count,
  regressions: count,
  persistent: count,
});
const routing = z.strictObject({
  correct: count,
  unknown: count,
  wrong: count,
  missed: count,
  falseActivations: count,
  extra: count,
  total: count,
  accuracy: z.number().nullable(),
  wrongRate: z.number().nullable(),
});
export const reportSchema = z
  .object({
    schemaVersion: z.literal(1),
    toolVersion: z.string(),
    runId: z.uuid(),
    timestamp: z.iso.datetime(),
    inputDigest: digest,
    configurationDigest: digest,
    complete: z.boolean(),
    diagnostics: z.array(z.string()),
    input: z.strictObject({
      suiteId: z.string(),
      suiteDigest: digest,
      baseline: digest.nullable(),
      candidate: digest.nullable(),
    }),
    settings: z.object({
      repeat: count.min(1),
      agent: z.enum(["replay", "skillproof-local"]),
      model: z.string(),
      modelDigest: digest.nullable(),
      inventoryDigest: digest,
      fixtureDigest: digest,
    }),
    tool: z.string().startsWith("SkillProof"),
    mode: z.enum(["replay", "skillproof-local"]),
    simulation: z.boolean(),
    identity: z
      .strictObject({
        catalogId: z.string(),
        sourceDigest: digest,
        bundleDigest: digest.nullable(),
        version: z.string().nullable(),
      })
      .nullable(),
    pairs: z.array(pair),
    counts,
    disagreement: z.array(z.string()),
    baseline: z.number().nullable(),
    candidate: z.number().nullable(),
    delta: z.number().nullable(),
    meanTokenDelta: z.number().nullable(),
    meanMsDelta: z.number().nullable(),
    routing,
    observations: z.array(
      z.strictObject({
        id: z.string(),
        expected: z.string().nullable(),
        selected: z.array(z.string()).nullable(),
      }),
    ),
  })
  .refine(
    (x) =>
      x.mode === x.settings.agent &&
      x.simulation === (x.mode === "replay") &&
      x.counts.valid + x.counts.incomplete === x.pairs.length &&
      x.observations.length % x.settings.repeat === 0 &&
      x.routing.correct +
        x.routing.wrong +
        x.routing.falseActivations +
        x.routing.missed ===
        x.routing.total &&
      x.routing.total + x.routing.unknown === x.observations.length,
    "Inconsistent report",
  );
export type EvaluationReport = z.infer<typeof reportSchema>;
