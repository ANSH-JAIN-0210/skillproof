# SkillProof

Inspect a skill before installation, then test whether it helps or breaks existing tasks. Static overlap and observed behavior are reported separately.

**Developer preview · Node 24 · pnpm 11.25.0**  
[Interactive example](https://ansh-jain-0210.github.io/skillproof/) · [Schemas](schemas/) · [Verification and limits](IMPLEMENTATION_STATUS.md)

The explorer opens on the three-repeat evaluation. Switch to Routing for all 50 prompts or Simulation for the replay example. Use Open JSON to inspect a local evaluation, routing or inventory report without uploading it.

## Try it locally

```sh
git clone https://github.com/ANSH-JAIN-0210/skillproof.git
cd skillproof
pnpm install --frozen-lockfile
pnpm demo
pnpm pack
```

Install the resulting archive with `pnpm add -g ./ansh-jain-skillproof-0.1.0.tgz` or run `node dist/cli.js` directly. For an SDK consumer install the tarball in the consuming project. No npm release is required.

```sh
skillproof inspect examples/installed/subscription-migration --installed examples/installed --format html --out preview.html
skillproof doctor
skillproof evaluate --suite examples/tasks.yaml --candidate examples/installed/subscription-migration --agent replay --format json --out simulation.json
skillproof report simulation.json --format html --out comparison.html
```

Replay generates synthetic outcomes for testing the reporting path. It never invokes an agent and cannot be exported as evidence.

For live runs, use Linux Docker and a local Ollama server on 127.0.0.1:11434. See [the workflow](.github/workflows/check.yml) for pinned container images. Use `docker pull` with the exact worker image printed by doctor, then `ollama pull qwen2.5-coder:3b`. Model digests are recorded with each run.

```sh
skillproof route --installed examples/installed --suite examples/routing.yaml --agent skillproof-local
skillproof evaluate --candidate examples/installed/subscription-migration --suite examples/tasks.yaml --repeat 3 --format json --out run.json
skillproof compare ./v1 ./v2 --suite examples/tasks.yaml --max-regressions 0
```

Use `--min-route-accuracy 0.8` to gate labeled selections. For reviewed live data use `skillproof export run.json --public --reproduction https://github.com/OWNER/REPO/commit/FULL_SHA --out public.json` with a real commit. See [suite](schemas/suite.json) and [public contract](schemas/publicReport.json). The Store maintainer verifies original entry bytes independently.

```js
import { inspectSkill } from '@ansh-jain/skillproof'
console.log((await inspectSkill('./candidate',{installed:'./installed'})).matches)
```

Matches use BM25 and optional cosine retrieval with reciprocal rank fusion (60, skill ID breaks ties). Token counts estimate characters divided by four. Use `init` for a suite template and `cleanup` for exited disposable workers.

## Three-repeat benchmark

The [live workflow](.github/workflows/benchmark.yml) runs three rounds of the 50-prompt routing suite and three rounds of the six paired tasks. The available inventory is different for these two jobs. Use the routing suite to measure selection accuracy and the paired suite to measure task outcomes.

```sh
pnpm build
node benchmark.mjs > routing.json
node dist/cli.js evaluate --suite examples/tasks.yaml --candidate examples/installed/subscription-migration --repeat 3 --format json --out tasks.json
node summarize.mjs routing.json tasks.json
```

For a local preview of the benchmark refresh, run `node prepare-results.mjs <artifact-directory> <run-id> <commit-sha>` with reviewed live reports named `tasks.json` and `routing.json`. This checks the benchmark inputs and spelling results before updating the explorer files. Review the diff before pushing.

The summary checks case order, denominators and recorded selections. The [evaluation schema](schemas/reportSchema.json) describes private reports. Use the public export command for a reviewed, shareable summary.

## Operation and privacy

See the [dependency inventory](DEPENDENCIES.md) for declared licenses.

Use `--format text|json|md|html` and a new path for `--out`. Exit 0 completes, 1 trips a gate, 2 flags invalid input and 3 indicates an operational failure or incomplete run. Inspect diagnostics before relying on a clean result. Output may contain source metadata. Keep reports private by default.

Optional `skillproof model prepare` downloads Xenova/all-MiniLM-L6-v2 (Apache-2.0) revision 751bff37182d3f1213fa05d7196b954e230abad9, quantized ONNX, mean pooled, normalized, 384 dimensions. Use `--model-dir` with trusted offline files. Without weights ranking stays lexical. No telemetry. Use `--no-cache` or `skillproof cache clear` for parsed data. Remove with `pnpm remove -g @ansh-jain/skillproof`. Shared weights remain under ~/.cache/engineering-tools.

Run `pnpm check`, `pnpm lint`, `pnpm test`, `pnpm test:pack` and `pnpm benchmark`. The package test installs a real archive outside the checkout. The benchmark requires live prerequisites. Examples are original synthetic tasks and instructions. Calibration is separate from the 50 routing cases.
