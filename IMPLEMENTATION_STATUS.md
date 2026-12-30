# 0.1.0 preview

Local Windows verification with Node 24 and pnpm 11.25.0. `pnpm test` and `pnpm test:pack` exited 0. CI is tracked under Actions. No registry release.

Nineteen tests cover scoring, equal-rate regressions, missing routing observations, offline inspection, restricted suites and replay rejection. Local embedding inference produced 384 dimensions. Windows Docker failed to start. Live checks require a working daemon plus Ollama. Do not use simulation counts as model results.

Only built-in task fixtures are supported. Keep the model endpoint private. Untrusted text can influence model choices. File actions are restricted to fixture paths and checks use disposable, non-root network-disabled containers. The host keeps a bounded in-memory file map. No host mounts or shell actions. This preview is for controlled fixtures, not adversarial code or certification. Review generated data before export. Only top-level skill folders are discovered in the selected inventory.

## December 29 verification

The first live run exposed an invalid baseline action. The empty inventory now removes skill selection. The [first rerun](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52425526978) had six valid pairs with four retained passes, two persistent failures and zero unavailable selections. Its selection check failed because the model skipped the candidate on all six tasks.

The updated runner makes a separate, explicit choice from the available skill IDs or an empty selection before editing. The selected body is loaded only after that choice. Both arms use the same model and fixture restrictions. The 50-prompt benchmark runs separately from task evaluation. Local pnpm test and pnpm lint exited 0. The public explorer supports a separate replay view.

### Live evidence

The [50-prompt run](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52426967598) used Qwen2.5-Coder 3B through Ollama on a Linux GitHub runner. The model digest was f72c60cabf6237b07f6e632b2c48d533cef25eda2efbd34bed21c5e9c01e6225. With explicit `no_skill`, the frozen suite scored 46/50 (92%), up from 34/50. The two missed skills were image-alt and unit-label. The false activations were date-boundary and csv-header. Both runs used the same suite digest. These are single-repeat measurements on the development suite. The final prompt was adjusted after inspecting the earlier results.

The [paired run](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52426963949) produced one gain, one regression, three retained passes and one persistent failure. The baseline tried no unavailable skills. The date task regressed even though the candidate declined the skill. The runner now removes inventory text from the editing prompt and uses identical editing requests for both arms whenever no skill was chosen. A regression test compares the entire inference request.

The [final run](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52427543106) at ff17452 completed all six pairs. Baseline 4/6, candidate 5/6, one gain, zero regressions, four retained passes and one persistent failure. Only the renewal task selected subscription-migration. Both arms failed the spelling check. The date regression cleared. Windows and Linux CI passed including clean installs. These results describe a single run on six fixtures, with a separate 50-prompt routing test.

To reproduce, run `pnpm test`, `pnpm test:pack`, then `node dist/cli.js evaluate --suite examples/tasks.yaml --candidate examples/installed/subscription-migration --format json --out trial.json` with the workflow's Docker and Ollama prerequisites. `pnpm benchmark` runs three repeats of the routing suite. A missing runtime returns exit 3 and six incomplete task pairs in the smoke suite.

### Three-repeat live benchmark

[GitHub Actions run 52428352953](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52428352953) ran both suites at dd42701 with the same Qwen2.5-Coder 3B digest listed above. [Routing](docs/benchmarks/routing.json) scored 46/50 in each repeat, 138/150 overall. The same two missed selections and two false activations occurred each time. The routing job took 241 seconds on an AMD EPYC 7763 runner. Peak memory for the Node controller was 103,140 KiB, excluding the model container.

[Paired tasks](docs/benchmarks/tasks.json) completed 18 pairs with 12 retained, 3 gains, 0 regressions, 3 persistent failures and 0 incomplete. Each repeat passed 4/6 without the skill and 5/6 with it. The renewal task improved each time. The spelling task failed in both arms every time. The average cost per pair increased by 149 tokens and about 10.3 seconds. There was no disagreement across repeats. The task job offered only the migration skill, so use the separate routing job for selection accuracy. The 18 comparisons represent six distinct tasks.

The new report schema and summary utility were checked against the original CI artifacts. The public explorer opens on the measured task run and labels simulated results separately. The Store import was verified on a disposable catalog with matching original bytes and a one-byte change.

## Plain-text editing and benchmark rerun

The [three-repeat rerun](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52555796706) at df97da5 used the same suite, fixture, candidate and model digests as the earlier benchmark. The editor now shows plain text as a JSON string so whitespace is visible. Single-line text replacements preserve the original line terminator. The original spelling validator still compares the entire output byte for byte.

Both arms passed the spelling task on all three repeats. No write required the line-ending fallback. The baseline passed 15/18 and the candidate passed 18/18. All three gains came from the renewal task. There were 15 retained passes, zero regressions, zero persistent failures and zero incomplete pairs. The average difference was 149 tokens and 7.8 seconds per pair. Routing remained 138/150, with no variation between repeats. These are repeated runs of the same six tasks and 50 prompts.

The public explorer now displays this run. Recalculate the summaries with `node summarize.mjs docs/routing.json docs/tasks.json`. The earlier figures above describe the original run. The [smoke test](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52555776917) passed on Linux with Docker and Ollama. Windows and Linux CI, local tests, lint and clean package installation passed.

## Routing revision

The [three-repeat live run](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52654835481) at 8028b87 matched 50/50 prompts on each repeat. The same inventory, model, prompts and labels were used. The router distinguishes requests for calculations from editing tasks and recognizes equivalent wording for accessible descriptions and measurement labels. A unique match can resolve an initial abstention. The four prior errors were the only decisions that changed. The 150 choices include repeated observations of 50 prompts used during development. The result does not estimate performance on new prompts.

A broader prompt produced 102/150 and a separate review pass produced 99/150. The first intent filter reached 147/150 but rejected a repair request containing a calculation noun. Narrowing that filter restored the arithmetic repair selection. The final run had zero misses, false activations, wrong selections and unknowns. The separate paired suite retained 15 passes and gained three, with zero regressions and incomplete pairs. The baseline passed 15/18 and the candidate passed 18/18. All spelling checks passed. The candidate used an average of 149 more tokens and 9.2 more seconds per pair.

## Release and rollback

Check package ownership and version availability before publishing. Inspect the archive with `tar -tf`, test a clean install and pin the reviewed commit. Disable gates and reinstall the previous known-good archive to roll back. For the Store remove the separate evaluation index to hide evidence.
