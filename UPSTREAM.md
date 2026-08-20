# Upstream Sync

This knowledge base is curated from the official DeepSeek Harness documentation and release notes.

## Current baseline

- Repository: https://github.com/deepseek-ai/deepseek-harness
- Branch: `master`
- Head: `141eb6fef83422698aef7a981029e843e8161534`
- Snapshot date: 2026-08-19
- Release: [`dsh-v0.1.0-rc.8`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.0-rc.8)

## Captured changes

The `upstream-rc8` entry in `src/knowledge.ts` records the user-facing changes that matter when developing or operating DSH plugins:

- Experimental Agent Teams coordination domain (`ctx.agentTeams` + `tool-agent-team` 10 tools, disabled by default) with a durable roster, peer mailbox, and shared task DAG in the Lead Session log.
- SQLite persistence v2 (schema 17) physical chunk-row compression; the storage format is incompatible with the previous schema.
- Multimodal expansion: configurable native image requests for DeepSeek adapters, image input for `/goal` and `/plan`, and file/session references in the `@` menu via the new `ctx.fileReferences` seam.
- Claude Code and Codex subagents installable on demand as Profile Bundles; Codex non-interactive permission modes and named instances.
- Persistent PowerShell sessions on Windows PTY (`tool-pwsh-persistent`).
- `assistant/message` `interrupted` marker for cancelled-stream prefix finalize.
- pi-ai OpenAI-compatible gateway `compat` configuration.
- Web UI and tooling improvements (`~` home abbreviation, auto-open browser, concurrent `web_search`, brand guidelines).

Primary upstream references:

- https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.0-rc.8
- https://github.com/deepseek-ai/deepseek-harness/pull/2783
- https://github.com/deepseek-ai/deepseek-harness/pull/2306
- https://github.com/deepseek-ai/deepseek-harness/pull/2300
- https://github.com/deepseek-ai/deepseek-harness/pull/2410
- https://github.com/deepseek-ai/deepseek-harness/pull/2554

## Refresh procedure

1. Check the latest `master` commit and rc release notes in the upstream repository.
2. Review changes under `docs/`, relevant package READMEs, and implemented Agent Notes.
3. Update the `upstream-*` knowledge entry and this baseline file together.
4. Run `pnpm run typecheck` and `pnpm run build`.
5. Exercise `ds_docs_index`, `ds_docs_search`, and `ds_docs_read` against the built plugin before publishing.
