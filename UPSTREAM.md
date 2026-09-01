# Upstream Sync

This knowledge base is curated from the official DeepSeek Harness documentation and release notes.

## Current baseline

- Repository: https://github.com/deepseek-ai/deepseek-harness
- Branch: `master`
- Head: `4e84901e6471b79ec0338099867ebb4606d12bb5`
- Snapshot date: 2026-09-02
- Release: [`dsh-v0.1.2-alpha.4`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.2-alpha.4)

## Captured changes

The `upstream-0.1.2`, `upstream-0.1.2-alpha.2` and `upstream-0.1.2-alpha.4` entries in `src/knowledge.ts` record the user-facing changes that matter when developing or operating DSH plugins:

- alpha.3/alpha.4 delta (0a53fb55 → 4e84901e, 2026-09-02): **breaking** — `Session.events` accessor removed, replaced by intent-specific reads `seq` / `eventAt(seq)` / `snapshotEvents(fromSeq, toSeqExclusive)` / `ownEvents()` / `isOwnSeq(seq)` (plugins must migrate; router-standard / better-sidebar / turn-rewind were fixed in the 2026-09-02 ecosystem upgrade); Session event identity vs log offset are now branded (`SessionSeq` / `SessionLogOffset`, `SessionHeader.seedLength` → `isSeeded` + `inheritedEventCount`, v0 JSONL byte-compatible); **JSONL-only first-party Session persistence** — `dsh-session-persistence-sqlite` removed, SQLite session DBs are a compatibility cut (export with an older build first); the shipped `ptc` preset no longer provides a generic `workflow` tool (generated SDK exposes only `run_code` + `ralph`); shared-base Web fetch is enabled by default (`fetch: true`, headless/SDK/ACP/base-only profiles inherit `web_search` + `web_fetch`, public http/https only); new produced-files row (`@deepseek-ai/dsh-client-ui-deliverables` on the `conversation.chat.turnTail` hole); settings plugin cards moved to the `settings.plugin.item` keyed slot; Web UI polish (superellipse corners, elevation stroke shadows, viewport-activated syntax highlighting).

- alpha.2 delta (cd5ef81 → 0a53fb55, 2026-08-30): ctx.remote 统一失败词汇（单一 `RemoteError<Code>` + `<domain>/<reason>` 码 + `RemoteErrorDetailsMap` 合并扩展；Gateway 装配码原样上线；`ctx.remote.$host` 暴露 home/isLoopback）；设置页插件清单按 agent preset 分组（`pluginInventory/list` 的 `agentPresets` 块、General 默认 preset 下拉删除）；`SessionEvent` 信封保留 `ignorable?: true`（SQLite 物理格式 schema 20）；Web 连接恢复控制（Host Ping 默认 2s、指数退避 500ms→10s、`ctx.connection.state`/`reconnect()`、侧栏 ConnectionIndicator）；Turn 尾部 Usage/耗时统计 pill；新增零依赖 `util/deque` 环形数组线性化流队列 drain；修复 Windows 原子替换瞬时失败重试、`@` 菜单 stale-while-revalidate、drill 面包屑一致性与 POSIX absent-probe stat 消减等。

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

- https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.2-alpha.4
- https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.2-alpha.3
- https://github.com/deepseek-ai/deepseek-harness/blob/4e84901e6471b79ec0338099867ebb4606d12bb5/.agents/notes/implemented/simplification/2026-08-30-jsonl-only-session-persistence.md
- https://github.com/deepseek-ai/deepseek-harness/blob/4e84901e6471b79ec0338099867ebb4606d12bb5/.agents/notes/implemented/architecture/2026-08-31-session-sequence-and-log-offset-brands.md
- https://github.com/deepseek-ai/deepseek-harness/blob/4e84901e6471b79ec0338099867ebb4606d12bb5/.agents/notes/implemented/architecture/2026-08-21-session-log-read-intent.md
- https://github.com/deepseek-ai/deepseek-harness/blob/4e84901e6471b79ec0338099867ebb4606d12bb5/.agents/notes/implemented/simplification/2026-09-01-ptc-omits-workflow-tool.md
- https://github.com/deepseek-ai/deepseek-harness/blob/4e84901e6471b79ec0338099867ebb4606d12bb5/.agents/notes/implemented/feature/2026-09-01-shared-base-web-fetch-default.md
- https://github.com/deepseek-ai/deepseek-harness/blob/4e84901e6471b79ec0338099867ebb4606d12bb5/.agents/notes/implemented/feature/2026-07-31-web-workspace-file-links.md
- https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.1.2-alpha.2
- https://github.com/deepseek-ai/deepseek-harness/blob/0a53fb55bea101816fa226bb964ae2bed71c343b/.agents/notes/implemented/architecture/2026-08-28-ctx-remote-failure-vocabulary.md
- https://github.com/deepseek-ai/deepseek-harness/blob/0a53fb55bea101816fa226bb964ae2bed71c343b/.agents/notes/implemented/architecture/2026-08-29-plugin-inventory-agent-preset-scopes.md
- https://github.com/deepseek-ai/deepseek-harness/blob/0a53fb55bea101816fa226bb964ae2bed71c343b/.agents/notes/implemented/architecture/2026-08-30-retain-ignorable-external-session-events.md
- https://github.com/deepseek-ai/deepseek-harness/blob/0a53fb55bea101816fa226bb964ae2bed71c343b/.agents/notes/implemented/feature/2026-08-28-web-connection-recovery-control.md

## Refresh procedure

1. Check the latest `master` commit and rc release notes in the upstream repository.
2. Review changes under `docs/`, relevant package READMEs, and implemented Agent Notes.
3. Update the `upstream-*` knowledge entry and this baseline file together.
4. Run `pnpm run typecheck` and `pnpm run build`.
5. Exercise `ds_docs_index`, `ds_docs_search`, and `ds_docs_read` against the built plugin before publishing.
