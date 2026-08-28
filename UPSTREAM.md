# Upstream Sync

This knowledge base is curated from the official DeepSeek Harness documentation and release notes.

## Current baseline

- Repository: https://github.com/deepseek-ai/deepseek-harness
- Branch: `master`
- Head: `cd5ef8148158c3a752a658978873241fdf8e2bbc`
- Snapshot date: 2026-08-28
- Release: [`dsh-v0.1.2-alpha.1`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.2-alpha.1)

## Captured changes

The `upstream-0.1.2` entry in `src/knowledge.ts` records the user-facing changes that matter when developing or operating DSH plugins:

- API layer refactor: the legacy `APIProxy` interface is migrated and removed; everything now goes through the `@Remote` gateway. `packages/host/apiproxy` is deleted; the API layer is split into `api/session-controller` (`ctx.sessionController`, owns `agentFor()` cold-resume), `api/settings-controller` (`ctx.settingsController`), `api/workspace-controller` (`ctx.workspaceController`), plus `credentialsController` / `directoryPickerController` / `sessionFileReferences` / `sessionSkillCatalog`. The Connection owns transport, RPC ids, cancellation and exact Fetch routes; unclaimed endpoints return 404. New `api-session/*` events.
- PTC mode: Code Mode is uniformly renamed PTC mode (`mode: code` → `mode: ptc`, source `code-mode.ts` → `ptc.ts`); `run_code` remains the registry's reserved transport and the only wire contribution under `ptc`; SDK features are callable only through `run_code`, no longer exposed as ordinary tools; existing session records remain readable.
- Subagent model selection: Host-owned `subagent-model-selection` setting (`enabled` + `allowedModels` exact `{provider, model}` allowlist, default off); new `list_subagent_models` tool; `subagent/model-selection-policy` durable snapshot per top-level Session inherited by children; the delegation executor rejects selections outside the Session list; `subagent_fork` stays fixed-route.
- DeepSeek official adapter wire extensions: new `deepseek-llm-api-extensions` (`ctx.deepseekLlmApiExtensions` registry), `plugin-package-inventory-deepseek` (`dsh_plugin_packages`, enabled plugin package names/versions in requests, can be disabled) and `session-log-deepseek` (`dsh_session_log`, optional session-log incremental upload, default off); DSH-specific request headers (`user-agent`, `x-deepseek-harness-user-id/session-id/compact`).
- Webhook subsystem: new `packages/webhook` (`ctx.webhookRuntime`, fire-and-forget conversion of verified external deliveries into optional root Sessions) and `webhook-github`; the `github-review` guide creates read-only review Sessions from signed GitHub PR events.
- Session view engineering split: three new subsystem pages `conversation` / `slots` / `web-client` (plus `todo` / `webhook`; 47 → 52 pages); `ui-conversation` assembly layer with Event/View Definitions; Slots is the typed React composition system (`ctx.slots.register`).
- Python SDK: new Windows x64 distribution; unified `dsh --profile sdk-minimal` startup (sdk-app/sdk-minimal bundles).
- Web/network: public WebFetch is enabled by default (built-in SSRF protection, public requests no longer require per-request approval); one-time token authentication when the Web UI is accessed over the network; periodic WebSocket heartbeats; conversation-stream folding, exact token usage, compact turn navigation, font sizing; provider sign-in controls in Model settings.
- Other: persistent Bash/PowerShell fixes, Windows directory-picker encoding fix, `str_replace_editor` null placeholders for unused parameters, Agent Preset startup-loss fix, headless stderr progress / stdout final result, pi-ai model updates with vLLM thinking budget, session storage size reduction, unified `dsh` Profile startup (Python SDK, ACP), SAFETY note (no security audit yet).

Primary upstream references:

- https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.2-alpha.1
- https://github.com/deepseek-ai/deepseek-harness/blob/cd5ef8148158c3a752a658978873241fdf8e2bbc/docs/api-gateway.md
- https://github.com/deepseek-ai/deepseek-harness/blob/cd5ef8148158c3a752a658978873241fdf8e2bbc/.agents/notes/implemented/feature/2026-08-24-user-authorized-subagent-model-routes.md
- https://github.com/deepseek-ai/deepseek-harness/blob/cd5ef8148158c3a752a658978873241fdf8e2bbc/.agents/notes/implemented/feature/2026-08-22-fire-and-forget-webhook-sessions.md
- https://github.com/deepseek-ai/deepseek-harness/blob/cd5ef8148158c3a752a658978873241fdf8e2bbc/.agents/notes/implemented/architecture/2026-08-09-client-conversation-node-assembly.md

## Refresh procedure

1. Check the latest `master` commit and rc release notes in the upstream repository.
2. Review changes under `docs/`, relevant package READMEs, and implemented Agent Notes.
3. Update the `upstream-*` knowledge entry and this baseline file together.
4. Run `pnpm run typecheck` and `pnpm run build`.
5. Exercise `ds_docs_index`, `ds_docs_search`, and `ds_docs_read` against the built plugin before publishing.
