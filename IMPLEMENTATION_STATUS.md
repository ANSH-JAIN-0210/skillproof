# 0.1.0 preview

Local Windows verification with Node 24 and pnpm 11.25.0. `pnpm test` and `pnpm test:pack` exited 0. CI is tracked under Actions. No registry release.

Six tests cover scoring, equal-rate regressions, missing routing observations, offline inspection, restricted suites and replay rejection. Local embedding inference produced 384 dimensions. Windows Docker failed to start. Live checks require a working daemon plus Ollama. Do not use simulation counts as model results.

Only built-in task fixtures are supported. Keep the model endpoint private. Untrusted text can influence model choices. File actions are restricted to fixture paths and checks use disposable, non-root network-disabled containers. The host keeps a bounded in-memory file map. No host mounts or shell actions. This preview is for controlled fixtures, not adversarial code or certification. Review generated data before export. Only top-level skill folders are discovered in the selected inventory.

## Release and rollback

Check package ownership and version availability before publishing. Inspect the archive with `tar -tf`, test a clean install and pin the reviewed commit. Disable gates and reinstall the previous known-good archive to roll back. For the Store remove the separate evaluation index to hide evidence.
