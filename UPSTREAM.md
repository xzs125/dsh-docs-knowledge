# Upstream Sync

This knowledge base is curated from the official DeepSeek Harness documentation and release notes.

## Current baseline

- Repository: https://github.com/deepseek-ai/deepseek-harness
- Branch: `master`
- Head: `99f6f02fecdb7dff40c3fbc9470f5907c29f74ca`
- Snapshot date: 2026-08-17
- Release: [`dsh-v0.1.0-rc.7`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.0-rc.7)

## Captured changes

The `upstream-rc7` entry in `src/knowledge.ts` records the user-facing changes that matter when developing or operating DSH plugins:

- Durable image attachments across MCP and ACP, including `saveImages()` batch admission and closed error codes.
- Replay state alignment and provider-neutral degradation for max-token truncation or incompatible metadata.
- Plugin-owned settings cards and the new settings-card cookbook.
- The built-in `Code mode` preset is now named `PTC mode`.
- DeepSeek models expose `low` reasoning effort; the default remains `high`.
- Persistent Bash controlled-prompt readiness and Python SDK model-visible snapshots.

Primary upstream references:

- https://github.com/deepseek-ai/deepseek-harness/pull/2252
- https://github.com/deepseek-ai/deepseek-harness/pull/2404
- https://github.com/deepseek-ai/deepseek-harness/pull/2462
- https://github.com/deepseek-ai/deepseek-harness/pull/2559
- https://github.com/deepseek-ai/deepseek-harness/pull/2586
- https://github.com/deepseek-ai/deepseek-harness/pull/2596

## Refresh procedure

1. Check the latest `master` commit and rc release notes in the upstream repository.
2. Review changes under `docs/`, relevant package READMEs, and implemented Agent Notes.
3. Update the `upstream-*` knowledge entry and this baseline file together.
4. Run `pnpm run typecheck` and `pnpm run build`.
5. Exercise `ds_docs_index`, `ds_docs_search`, and `ds_docs_read` against the built plugin before publishing.
