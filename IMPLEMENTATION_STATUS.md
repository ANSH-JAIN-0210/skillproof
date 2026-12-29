# 0.1.0 preview

Local Windows verification with Node 24 and pnpm 11.25.0. `pnpm test` and `pnpm test:pack` exited 0. CI is tracked under Actions. No registry release.

Eleven tests cover scoring, equal-rate regressions, missing routing observations, offline inspection, restricted suites and replay rejection. Local embedding inference produced 384 dimensions. Windows Docker failed to start. Live checks require a working daemon plus Ollama. Do not use simulation counts as model results.

Only built-in task fixtures are supported. Keep the model endpoint private. Untrusted text can influence model choices. File actions are restricted to fixture paths and checks use disposable, non-root network-disabled containers. The host keeps a bounded in-memory file map. No host mounts or shell actions. This preview is for controlled fixtures, not adversarial code or certification. Review generated data before export. Only top-level skill folders are discovered in the selected inventory.

## December 29 verification

The first live run exposed an invalid baseline action. The empty inventory now removes skill selection. The [first rerun](https://github.com/ANSH-JAIN-0210/skillproof/actions/runs/52425526978) had six valid pairs with four retained passes, two persistent failures and zero unavailable selections. Its selection check failed because the model skipped the candidate on all six tasks.

The updated runner makes a separate, explicit choice from the available skill IDs or an empty selection before editing. The selected body is loaded only after that choice. Both arms use the same model and fixture restrictions. The 50-prompt benchmark runs separately from task evaluation. Local pnpm test and pnpm lint exited 0. The public demo uses replay data.

## Release and rollback

Check package ownership and version availability before publishing. Inspect the archive with `tar -tf`, test a clean install and pin the reviewed commit. Disable gates and reinstall the previous known-good archive to roll back. For the Store remove the separate evaluation index to hide evidence.
