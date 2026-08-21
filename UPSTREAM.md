# Upstream Sync

This knowledge base is curated from the official DeepSeek Harness documentation and release notes.

## Current baseline

- Repository: https://github.com/deepseek-ai/deepseek-harness
- Branch: `master`
- Head: `b150a551b8d465e31e418e1b2eaf5e79bbb7d28e`
- Snapshot date: 2026-08-21
- Release: [`dsh-v0.1.1-rc.2`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.1-rc.2) (also covers `dsh-v0.1.1-rc.1`, baseline `528c682e06`)

## Captured changes

The `upstream-0.1.1` entry in `src/knowledge.ts` records the user-facing changes that matter when developing or operating DSH plugins:

- New authorization seam (`ctx.authorization`, `packages/credentials/authorization`): credential-obtaining flow registry with one attempt per key; `authorization/settled` event; `llm-pi-ai` can sign in to a provider instead of withholding it.
- Credentials gain a durable `CredentialKey` record space (`readRecord` / `modifyRecord` / `deleteRecord` / `listRecords`), and `credentials/updated` is split into `credentials/reference-updated` and `credentials/record-updated`.
- Unified image pipeline: provider-independent normalized attachment storage (`ImageAttachmentRef.originalDimensions`, `readImageRequest`), canonical image admission budgets, and DeepSeek adapter prioritization of Files API uploads with reuse, inline fallback, and model-driven resize/format conversion.
- DeepSeek vision model catalog adds `DeepSeek-V4-Flash-Vision-Exp`; new `llm-deepseek` request-image/Files budget config and `llm-pi-ai` request-image budget config.
- Session projection separates host fold state from client-visible views (`SessionProjectionStateMap` + `wire` blocks, `stateOf`, unified checkpointing).
- Sandbox hardening: Bubblewrap private PID namespace isolation and a `/proc/<pid>/root` escape fix.
- Web/UX: multiline `ask_user_question` answers, responsive wide Markdown tables, 99.x% cache-hit precision, subagent header switcher, composer `@` reference editing fixes, feedback note popover.
- Docs/CI: docs site serves raw Markdown with an `llms.txt` index, `webserver/index-inject` event, client build artifact binding/validation, i18n link localization.

Primary upstream references:

- https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.1-rc.2
- https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.1-rc.1
- https://github.com/deepseek-ai/deepseek-harness/blob/b150a551b8d465e31e418e1b2eaf5e79bbb7d28e/.agents/notes/implemented/architecture/2026-08-13-credential-records-and-authorization-flows.md
- https://github.com/deepseek-ai/deepseek-harness/blob/b150a551b8d465e31e418e1b2eaf5e79bbb7d28e/.agents/notes/implemented/feature/2026-08-20-unified-image-request-pipeline.md
- https://github.com/deepseek-ai/deepseek-harness/blob/b150a551b8d465e31e418e1b2eaf5e79bbb7d28e/.agents/notes/implemented/architecture/2026-08-19-session-projection-state-and-client-views.md

## Refresh procedure

1. Check the latest `master` commit and rc release notes in the upstream repository.
2. Review changes under `docs/`, relevant package READMEs, and implemented Agent Notes.
3. Update the `upstream-*` knowledge entry and this baseline file together.
4. Run `pnpm run typecheck` and `pnpm run build`.
5. Exercise `ds_docs_index`, `ds_docs_search`, and `ds_docs_read` against the built plugin before publishing.
