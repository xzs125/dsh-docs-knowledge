# DSH 官方 Discussions 问题与解决办法记录

> 来源：deepseek-ai/deepseek-harness 官方仓库 Discussions（该仓库禁止 issue，问题反馈集中在 Discussions 的 General 与 Q&A 分类）。
> 收录范围：General + Q&A 全部 1224 条讨论中筛选出的「有明确解决办法」的记录，共 265 条。
> 抓取时间：2026-08-15。
> 使用方式：按编号检索；每条含问题描述与解决办法，解决办法均来自原文（官方回答/评论/讨论结论）。

## 目录

<!-- 来源: part-01.md（30 条） -->
# DSH Discussions 问题与解决办法记录（批次 01/10）

## #783 [Bug] Tool calls fail with "Cannot read properties of undefined (reading prepare)" after pnpm install in a profile
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/783
- 分类: general
- 问题: profile 内执行 pnpm install 后，@deepseek-ai/dsh-tools 被重复安装（materialize 两份副本），模块级 Symbol 分裂导致调度器查找失败，所有工具调用报 `Cannot read properties of undefined (reading 'prepare')`；崩溃还会在会话历史留下无 tool/result 配对的孤儿 tool/call 记录，切到严格校验的官方 DeepSeek 端点后报 `INVALID_REQUEST 400`。
- 解决办法:
  1. 根治（插件侧）：外部 bundle 插件的 dsh 依赖必须声明为 **peerDependencies** 而非 dependencies。profile 自带 pnpm-workspace.yaml 的 `autoInstallPeers: false`，pnpm 不会装第二份；插件的 `import { defineTool } from '@deepseek-ai/dsh-tools'` 经由 flat fallback（$DSH_HOME/profiles/node_modules 软链接，由 healProfilesModuleFallback 维护）解析到安装树唯一副本，Symbol 保持单例。
  2. Windows 快速修复脚本：dsh-fix.ps1（https://github.com/user-attachments/files/31067053/dsh-fix.ps1.txt ，Windows 11 + pwsh 7 验证可用）。
  3. 防御性修复建议：prepare/dispatch 抛出时回滚已 append 的 tool/call 或补合成错误 tool/result；serializeMessages 防御性丢弃/配对孤儿 tool-call 块。

## #2068 Bug: two different session events share the same seq — "corrupt session log: seq gap" on load
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2068
- 分类: general
- 问题: 同一 turn 内 `session/end-seed` 与 `agent/inbox/spliced` 两个事件被分配了相同 seq（461420），而 `SessionLogScanner.consumeEventLine` 要求 `event.seq === events.length`，导致会话加载报 `corrupt session log: seq gap`、无法打开。
- 解决办法:
  1. 恢复导出：`npx dsh-shelf rescue <id>`（会话无法加载时也可导出，内容完好）。
  2. 上游修复分支（cherry-pick 基准 `47f943859b`）：`zoahdev/deepseek-harness@fix/session-log-duplicate-seq-tolerance`（jsonl 侧：seq 等于最后已接受事件的 seq 时跳过并记入 skippedDuplicateSeqs，contiguity 校验不变，jsonl.spec 152/152 绿）；`fix/session-log-duplicate-seq-tolerance-sqlite`（sqlite 同款单重复容忍，9/9 绿）。持久修复（序列化 reopen/adopt 边界防双写）仍需复现样本。
  3. 诊断：`dsh-doctor --session <log>`（boyin111-1/dsh-doctor）对展开后的事件流做 contiguity 扫描，可区分 gap/duplicate/rewind 三种形状并给出行号（如 `L30976 seq 461420 倒退`），零依赖、只读、可对 live 日志运行。

## #2075 Agent 在用户连续拒绝权限审批后陷入无限思考循环
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2075
- 分类: general
- 问题: `ToolRuntime.serviceAsk` 把权限审批 `rejected` 映射为普通工具 `deny` 错误字符串（`Error: the user rejected tool "bash"`），模型把它当普通工具失败重试，再叠加沙箱 escalation 提示的显式邀请，形成「拒绝→重试→再申请」无限循环。
- 解决办法: 官方修复分支 `zoahdev/deepseek-harness@fix/approval-reject-conclude-turn`（cherry-pick 基准 `47f943859b`，取代仅消息层的 fix/approval-reject-stop-instruction）：rejected 现在返回 `The user rejected tool "X". Stop and ask the user what they would like to do instead — do not retry the same action or try to work around the rejection.`；deny 决策携带 `concludesTurn` 标记，agent loop 提交结果并结束当前 turn 不再自动继续；**sandbox denial 仍不结束 turn**（保留 escalation）。tools.spec 136/136 绿，pnpm typecheck 通过。

## #408 web_search 固定请求官方端点，导致自配网关的用户搜索必现认证失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/408
- 分类: general
- 问题: web_search 工具端点写死官方 DeepSeek（key 先读环境变量再读 .dsh/），不跟随用户选的 provider；自配网关/无官方 key 用户搜索必现认证失败（401/400）。
- 解决办法:
  1. `dsh plugin --profile web add github:shinjiyu/dsh-plugin-search`——关掉内置 `web-search-deepseek`，默认零配置（Tavily keyless），重启 dsh。
  2. 搜索与聊天完全解耦：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @juicesharp/rpiv-web-tools`，注册正式 `web_search`/`web_fetch`；可接独立 SearXNG：`export WEB_SEARCH_PROVIDER=searxng` + `export SEARXNG_URL=https://your-searxng.example.com`。

## #387 [Bug] Agent 重启 DSH 时会杀死自身宿主，导致会话永久停留在"运行中"
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/387
- 分类: general
- 问题: workspace-write 沙箱只限制文件写、不限制进程操作，沙箱内 taskkill 可杀死宿主；宿主 turn 中途死亡后会话日志停在未闭合 turn/tool，客户端投影为永久"运行中"，服务端冷启动无活体 agent，两处状态矛盾且无冷启动协调。
- 解决办法:
  1. 推荐修复方案（加载时补写中断 closeout 事件）见 https://github.com/deepseek-ai/deepseek-harness/discussions/466 。
  2. 临时 fail-closed 审核门：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add pi-approval-guardian`，并设置 `export PI_APPROVAL_GUARDIAN_MODEL=deepseek-official/deepseek-v4-flash`、`export PI_APPROVAL_GUARDIAN_POLICY='禁止终止、重启或向当前 DSH 宿主及其父进程发送信号；此类操作必须由宿主外部监督器执行。'`——只有 reviewer 返回有效 `allow` 才执行，deny/超时/模型或认证失败均 fail closed。

## #356 [Bug] Image upload rejected with "current model does not support images" even after switching to a non-DeepSeek model — custom pi-ai provider models silently default to text-only input
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/356
- 分类: general
- 问题: 自定义 pi-ai provider 模型未声明能力时静默默认为 text-only 输入，即使切到非 DeepSeek 模型，上传图片仍报 "current model does not support images"。
- 解决办法:
  1. 原帖修法：在自定义模型声明 `input: [text, image]`。
  2. 伴生路由（已端到端验证）：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`，配置 `export VISION_BRIDGE_BASE_URL=https://gateway.example.com/v1`、`export VISION_BRIDGE_MODEL=vision-model`、`export VISION_BRIDGE_API_KEY=$MY_GATEWAY_API_KEY`；重启后选 DeepSeek + Vision Bridge 伴生分组并贴图，视觉模型负责图片准入，分析注入上下文，发给文本主模型的请求移除图片块，不触发 `MODEL_DOES_NOT_SUPPORT_IMAGES`。

## #297 安装一个自己开发的图片识别插件，把dsh搞崩了（ Invalid schema for function 'vision_query'）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/297
- 分类: general
- 问题: 自研插件注册 vision_query 工具时 parameters 传裸属性表而非 JSON Schema object 根（应为 `{ type: "object", properties: {...} }`），DeepSeek API 拒绝每一个请求（`Invalid schema for function 'vision_query': ... got 'type: null'`）；Harness 侧 register() 只校验 output.schema 不校验 parameters，第三方坏 schema 可让整个会话所有请求 400。
- 解决办法:
  1. 应急恢复：手动把 ~/.dsh/profiles/web/cordis.patch.yml 重置为空 `[]` 并重启，让注册坏 schema 的插件不再加载。
  2. 插件侧根治（wangyang10/image-vision PR）：parameters 改为 `{ type: "object", additionalProperties: false, required: ["images"], properties: {...} }`，修掉 images 属性内错位的 `required: true`，版本升至 0.1.1。
  3. Harness 侧：register() 在注册时校验 parameters 根契约（必须是 `type: "object"`），违规抛 JsonSchemaError（分支 wangyang10:fix/validate-tool-parameters-root，同时覆盖 #447 'cmd' 同根因；只校验根契约以兼容 MCP 的 `$schema` 等合法词汇）。
  4. 或直接用现成插件：`dsh plugin --profile web add pi2dsh@0.10.0` + `dsh plugin --profile web add @kassing/pi-vision`，配置 VISION_BRIDGE_BASE_URL/MODEL/API_KEY（如 OpenRouter + `qwen/qwen2.5-vl-72b-instruct`），重启后选 DeepSeek + Vision Bridge。

## #202 文件不能拖进窗口里面
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/202
- 分类: general
- 问题: 文件不能拖进 DSH 窗口；其中图片能拖进来但 DeepSeek 本身不识图。
- 解决办法: 图片场景：`dsh plugin --profile web add pi2dsh@0.10.0` + `dsh plugin --profile web add @kassing/pi-vision`，配置 `export VISION_BRIDGE_BASE_URL=https://openrouter.ai/api/v1`、`export VISION_BRIDGE_MODEL=qwen/qwen2.5-vl-72b-instruct`、`export VISION_BRIDGE_API_KEY=$OPENROUTER_API_KEY`；重启 dsh web 后模型选择器出现 DeepSeek + Vision Bridge 分组，粘贴/拖入图片即可，图片不会发送到文本模型。（zip/md/代码拖入、`@` 文件选择、Windows 路径选择仍是独立的 DSH 客户端未实现需求。）

## #2078 Fix: `reading 'prepare'` crash from duplicate `@deepseek-ai/dsh-tools` copies (Symbol-key mismatch) — a one-line `Symbol.for` fix
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2078
- 分类: general
- 问题: @deepseek-ai/dsh-tools 出现多份物理副本时模块级 unique Symbol 求值不同，`ctx.tools[TOOL_RUNTIME_SCHEDULER]` 为 undefined，工具调用报 reading 'prepare' 崩溃。
- 解决办法: 一行修复：把模块级 unique Symbol 改为 `Symbol.for('@deepseek-ai/dsh-tools.scheduler')`（registry-based key）。补充建议：增加 `TOOL_RUNTIME_SCHEDULER_PROTOCOL_VERSION` 协议版本守卫——共享 registry 存 `{ version, scheduler }`，读取方断言版本，版本漂移时响亮失败而非静默交叉接线（分支 `zoahdev/deepseek-harness@fix/tool-runtime-scheduler-symbol-for`，cherry-pick 基准 `47f943859b`，三态矩阵验证：同版本重复/版本漂移/单实例）。

## #2081 [Bug] profiles/node_modules 直接 npm install 会清空依赖树；多实例 EADDRINUSE；npm 11 allow-scripts 文档缺失
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2081
- 分类: general
- 问题: 四个问题：① profiles/node_modules 内直接 `npm install` 把所有包当 extraneous 剪掉（healProfilesModuleFallback 只重链 fallback 符号链接，不重填被剪的运行时树）；② 多实例启动 EADDRINUSE 直接裸栈；③ npm 11 默认 `allow-scripts=false`，koffi/node-pty/dsh-subprocess-local 不构建；④ bun/旧 Node 报裸模块错误（`node:module.stripTypeScriptTypes` 需 Node>=22.6）。
- 解决办法:
  1. 工具+文档：dsh-plugin-doctor v1.14.0 新增 --profile tripwire：`profile-deps`（启动前发现被剪的 @deepseek-ai 运行时树）、`native-modules`（发现缺失 koffi/node-pty）；社区排障文档 https://github.com/zoahdev/dsh-docs/blob/main/docs/troubleshooting.md 覆盖 profile-prune 恢复、完整 `--allow-scripts=` 安装命令、Node >= 22.19 下限（bun 不支持）、EADDRINUSE workaround。
  2. 上游补丁（cherry-pick 基准 `47f943859b`）：`fix/node-version-startup-gate`（启动时打印 `dsh: DeepSeek Harness requires Node.js ^22.19.0 || >=24.0.0 (running <ver>)` 而非裸模块错误）；`fix/webserver-eaddrinuse-message`（打印 `dsh web is already running: <host>:<port> is in use...` 而非裸栈）。
  3. 根治方向：让 `dsh plugin add` 成为唯一安装路径并对 profile 目录裸 npm install 拒绝/加固；启动时检测不完整 profile 树并从部署锚点重同步。

## #2003 [Bug] web 会话无正式途径开启 web_fetch 工具
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2003
- 分类: general
- 问题: web_fetch 工具代码在 dsh-tool-web 内完整内置、注册逻辑齐全，但产品无任何正式途径开启它——无默认挂载的 fetch 提供方、预设层 `fetch: false`、提供方不在运行时模块闭包内。
- 解决办法:
  1. 社区方案（无需改 preset/源码）：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @juicesharp/rpiv-web-tools`，重启 dsh web 后 web_fetch 无需 key 直接抓公开 HTTP(S) 页面；web_search 可经 `/web-tools` 选 Brave/Tavily/Serper/Exa/Jina/SearXNG/Ollama 后端或设环境变量；自带 SSRF 边界（拒绝 private/loopback/metadata 地址），长网页截断并把全文落临时文件。
  2. 报告者已实施部署级修复：自包含插件目录挂载 + 宿主 patch `insert` + 用户预设开启 `fetch`；上游建议把 `@deepseek-ai/dsh-web-fetch-http` 纳入 apps/cli 运行时依赖并在 standard 预设提供 fetch 开关（或文档写明开启方式）。

## #879 [bug]llm-deepseek: SSE tool_calls id/name overwritten by empty-string deltas
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/879
- 分类: general
- 问题: llm-deepseek 的 SSE 流装配器用 `call.id !== void 0` / `call.function?.name !== void 0` 作写入守卫，兼容 OpenAI 网关在后续 delta 用空字符串 `""` 占位 id/name，导致首块好值被覆盖、工具调用折叠为 `unknown tool ""`。
- 解决办法:
  1. Workaround：改用 Custom Provider 接同一端点而非 `deepseek-official`（`api: openai-completions`、`compat: { thinkingFormat: deepseek }` 等），复用现有 key，无需改 DSH/网关；切换后需新建 session（旧会话保留原 provider）。
  2. 官方修复（packages/llm/llm-deepseek/src/translate.ts）：守卫改为 truthy —— `if (call.id) block.callId = call.id`、`if (call.function?.name) block.name = call.function.name`，空串视为缺失、保留首个出现的值（对规范合规的省略字段行为不变）；附回归测试（修复前失败、修复后通过）。

## #527 [web] Cannot create a workspace on Windows: native OS folder dialog is used instead of in-browser browse picker
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/527
- 分类: general
- 问题: Windows（win32 + loopback 127.0.0.1）下 `resolveDirectoryPickerBackend` 解析为 native，点新建 workspace 时调用 Win32 `IFileOpenDialog`，OS 对话框隐藏在浏览器/其它窗口后面，页面无任何进度/错误提示，看起来像卡死。
- 解决办法: 在 `$DSH_HOME/profiles/web/cordis.patch.yml` 打补丁并重启 dsh web：
  ```yaml
  - id: directory-picker
    disabled: true
  - insert:
      - id: directory-picker-browse
        name: '@deepseek-ai/dsh-host-directory-picker-browse'
      - id: directory-picker-browse-ui
        name: '@deepseek-ai/dsh-client-ui-directory-picker-browse'
  ```
  之后 workspace 流程改用浏览器内目录树选择器，规避焦点/z-order 问题。建议上游对 dsh web 默认 browse 或提供 `directoryPicker: browse | native | auto` 配置。

## #893 无法识图
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/893
- 分类: general
- 问题: DeepSeek 文本模型无法识图（硬门控在插件执行前拒绝图片）。
- 解决办法: 两条路线（均已在真实 DSH Web 验证）：
  1. 伴生自动路线：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`，安装后选自动生成的 `<DeepSeek路由>-vision` 伴生模型——视觉端点分析图片，结果作为 context injection 注入，随后从请求树剥离像素再调用原 DeepSeek 文本模型。
  2. 按需工具路线：`dsh plugin --profile web add pi-vision-tool`，图片有可用文件路径后 Agent 可调 `describe_image` 自行决定何时识图。

## #911 [Bug Report] llm-deepseek 适配器把 `inputModalities` 硬编码为 `["text"]`：自定义网关的视觉模型永远无法通过图片受理门控
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/911
- 分类: general
- 问题: llm-deepseek 适配器把 `inputModalities` 硬编码为 `["text"]`，自定义网关上的视觉模型永远过不了图片受理门控（选了多模态模型仍报"模型不支持图片"），给模型卡片加 `input: [text, image]` 改不了官方适配器。
- 解决办法:
  1. `dsh plugin --profile web add github:shinjiyu/dsh-plugin-multimodal`——坐适配层：让 Web 先收图；主模型纯文本走 sidecar 转写，主模型本身能看图就原样转发。重启 dsh web；`DSH_VISION_MODEL` 必须是真能看图的模型。
  2. pi2dsh 伴生路由：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`，选 `<原路由>-vision` 伴生项——原 provider 仍诚实声明 text-only，像素不会误发给它。

## #901 [Bug][Fix available] Zero-output image failures prevent switching back to DeepSeek text-only models
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/901
- 分类: general
- 问题: 图片发送产生零输出失败后，会话被锁到支持图片的模型，无法切回 DeepSeek 纯文本模型（历史图片守卫拒绝）。
- 解决办法: 安装视觉伴生路由：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`；不要直接选被历史图片守卫拒绝的原 route，改选自动生成的 `<原路由>-vision`——对 DSH 准入面可接收图片，能接管已有含图会话；真正请求原 DeepSeek route 前中间层注入视觉证据并递归剥掉所有 image block。不删除/回滚原始图片事件，像素不发给文本端点。

## #1056 [BUG][subagent] Settlement notice and report relays have no delivery ordering - parents misjudge delegation completion
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1056
- 分类: general
- 问题: 子代理 settlement notice 与 report relay 无投递顺序，父 Agent 会误判委托完成；附加发现：dsh-app-boot 的 `watchUserPatches()` HMR watcher 会吞掉 in-flight tool-call receipts——写 cordis.patch.yml 的工具调用在 UI 显示 "tool call aborted" 但写入实际已落盘并热应用。
- 解决办法:
  1. 规避：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @tintinweb/pi-subagents`——`run_in_background:false` 时子代理完成前 `Agent` 工具不返回，完整结果作为同一 tool result；后台运行时完成有通知，父 Agent 可用 `get_subagent_result(id)` 主动取最终结果。
  2. 对 HMR watcher：建议 harness 自有文件工具写被 watch 路径时挂起/释放 patch watcher，或把 tool-call receipt 排在 HMR refresh 前；无法避免时给出不同状态（如 "applied via HMR"）而非通用 abort。

## #1029 接入其他多模态无法上传图片 gpt-5.4、kimi、o1/o3/o4、gro
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1029
- 分类: general
- 问题: 接入 gpt-5.4、kimi、o1/o3/o4、Grok 等第三方多模态模型后无法上传图片。
- 解决办法: `dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`——每条文本路由自动多出一个 `<route>-vision` 伴生项；选择后即可粘贴/上传图片：视觉插件先用配置的 vision endpoint 生成分析，中间层注入分析、从完整消息树剥离 image block，仍由原来的 GPT/Kimi/o 系/Grok/DeepSeek 文本路由回答，不需要把未知能力 provider 冒充成原生多模态。

## #1136 Bug: 子代理（subagent / subagent_fork）在后台运行时全部 silent-fail，怀疑认证状态未继承
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1136
- 分类: general
- 问题: subagent / subagent_fork 在后台运行时全部 silent-fail（怀疑认证状态未继承，父进程环境变量未复制给子代理）。
- 解决办法: `dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @tintinweb/pi-subagents`——子代理模型不是靠复制父进程环境变量启动：Pi 的 `createAgentSession` 桥到 DSH 原生 `ctx.agents`，每个 child 仍走 DSH 已配置的 provider/credentials route；省略 `model` 时继承父模型，也可在 Agent 调用或 `.pi/agents/*.md` 显式写 `provider/model`；失败/停止/达轮数都会保留状态、部分结果和 transcript，后台完成可用 `get_subagent_result` 主动读取。

## #1418 Bug: 每次工具调用崩溃 reading 'prepare' — profile 内独立 dsh-tools 副本分裂 Symbol
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1418
- 分类: general
- 问题: profile 内独立 @deepseek-ai/dsh-tools 副本分裂 Symbol，每次工具调用崩溃 reading 'prepare'。
- 解决办法: 一行 `Symbol.for` 修复（无论几份副本、怎么产生都免疫），已本地验证，详见 https://github.com/deepseek-ai/deepseek-harness/discussions/2078 。

## #572 ToolRuntime scheduler lookup silently returns `undefined` when multiple physical copies of `@deepseek-ai/dsh-tools` exist in one process (Symbol-key mismatch)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/572
- 分类: general
- 问题: 进程内存在多份 @deepseek-ai/dsh-tools 物理副本时（Symbol-key mismatch），ToolRuntime scheduler lookup 静默返回 undefined。
- 解决办法: registry-based key 修复——一行 `Symbol.for` 变更，已在 0.1.0-rc.6 上验证，详见 https://github.com/deepseek-ai/deepseek-harness/discussions/2078 。

## #1190 [Bug] headless 模式下 subagent 子代理结果丢失（backgroundMode: continuable 是 base bundle 的默认配置）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1190
- 分类: general
- 问题: headless 模式下 subagent 子代理结果丢失——`backgroundMode: continuable` 是 base bundle 默认配置，`whenIdle()` 可能在结果到达前结束一次性进程。
- 解决办法: 用前台子代理规避：`dsh plugin --profile headless add pi2dsh@0.11.0` + `dsh plugin --profile headless add @tintinweb/pi-subagents`，调用时保持 `Agent({ subagent_type: "Explore", prompt: "...", run_in_background: false })`——子代理完成前 `Agent` 工具不返回，最终结果以内联 tool result 交给父 Agent。注意：若仍显式 `run_in_background: true`，一次性进程退出前等待后台任务仍需要上游修复。

## #1264 [Bug] After a failed image send, the session is locked to image-capable models — cannot switch back to a text-only model
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1264
- 分类: general
- 问题: 图片发送失败后会话被锁到支持图片的模型，无法切回纯文本模型（原文本路由被含历史图片的守卫拒绝）。
- 解决办法: pi2dsh@0.11.0 为文本模型路由自动生成可接收图片的伴生路由 `<原路由>-vision`：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`，改选对应的 `-vision` 路由即可接管包含历史图片的会话——中间层先把图片交给视觉模型形成文本上下文，再从发给原文本模型的完整消息树递归剥离 image block，最后调用原文本路由。不替代上游修复（失败轮次回滚/删除仍应修），但无需新开会话即可继续。

## #1327 我希望给dpPro接入视觉模型，但是似乎聊天框的输入检测比插件的时机更早，如果不更换对应的模型的话 无法hook
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1327
- 分类: general
- 问题: 聊天框的输入检测比插件 hook 时机更早——附件校验发生在模型选择之前，视觉模型未选中时附件已被拒，无法 hook 给 dpPro 接视觉。
- 解决办法:
  1. dsh-image-bridge 补丁（https://github.com/hZsFN/dsh-image-bridge）：改 packages/host/apiproxy/src/api-proxy.ts 的 admit()——图片先落盘，再在附件对象旁建带扩展名的硬链接（`<sha256>.png`，符号链接会被 vision 工具 realpath() 穿透导致格式失败），消息改写为 `[用户上传了一张图片，本地路径: ...]` 文本交给纯文本模型；保留模态检查，只有模型真不支持图片才走桥接。
  2. dsh-drop-to-path 项目（https://github.com/loudMore/dsh-drop-to-path）：提示词用路径替换文件。
  3. pi2dsh@0.11.0 伴生 route（dpPro + Vision Bridge）：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`，选 dpPro + Vision Bridge 分组；视觉端点可换 OpenRouter、DashScope、本地 vLLM 等任意 OpenAI-compatible VLM；把第二行换成 `pi-vision-tool` 则提供 `describe_image` 让 dpPro 自行决定看图。

## #1472 [Bug] Subagents inherit session-start options.model instead of the current UI-selected model (causes unexpected v4-pro billing)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1472
- 分类: general
- 问题: 子代理继承 session-start 时的 `options.model` 而非当前 UI 选中的模型，导致意外产生 v4-pro 计费。
- 解决办法: `dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @tintinweb/pi-subagents`——默认模型策略 `inherit parent`：在创建子代理当刻从 Pi runtime 当前 `ctx.model` 解析路由，pi2dsh 的 ctx.model 投影来自 DSH 当前会话选择，并把解析出的 provider/model 显式写进新 child 的 agentOptions，不读原生 `parent.options.model` 创建时快照。费用必须绝对固定时可在 `.pi/agents/<name>.md` 写 `model: deepseek-official/deepseek-v4-flash`，再用 `Agent({ subagent_type: "<name>", ... })` 调度。

## #1729 Agent shell execution ran `rm -rf` after a failed `&&` chain (`;` semantics) - no dry-run or guard, caused real data loss
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1729
- 分类: general
- 问题: shell 执行把 `&&` 链当 `;` 语义处理，前半段失败后 `rm -rf` 仍无条件执行；无 dry-run 或 guard，造成真实数据丢失。
- 解决办法: 加独立模型审批门：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add pi-approval-guardian`；可复用 DSH reviewer 模型：`export PI_APPROVAL_GUARDIAN_MODEL=deepseek-official/deepseek-v4-flash`、`export PI_APPROVAL_GUARDIAN_POLICY='拒绝递归删除、不可恢复删除，以及失败链之后仍会无条件执行的破坏性命令。'` 后启动 dsh web。Guardian 审查整条 planned command（如 `... && ...; rm -rf cpp/build cpp && ...`），只有 reviewer 返回有效 `allow` 才进入 DSH 工具执行；deny、超时、模型错误或无效结果都 fail closed；通过后的 tool input 被锁定，避免"审的是 A、执行成 B"。

## #2034 [Bug] Session becomes permanently un-resumable after a turn ends in error with an unrecorded tool call
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2034
- 分类: general
- 问题: turn 以错误结束且存在未记录的 tool call（tool/call 已持久化但无 tool/result）时会话永久不可恢复（#1959/#1697 家族持久疤痕）；本部署环境侧根因是 pnpm 把插件依赖的旧版 @deepseek-ai/dsh-tools（0.0.1-rc.1）hoist 到 profile root node_modules，两副本共存导致 `ctx.tools[TOOL_RUNTIME_SCHEDULER]` undefined。
- 解决办法:
  1. 内容恢复：`npx dsh-shelf verify`（找孤儿 tool call/未完成 turn）+ `npx dsh-shelf rescue <id>`（把 transcript 导出为 Markdown，即使会话不可恢复）。
  2. 环境侧修复：从 profile root `node_modules/@deepseek-ai/` 删除被 hoist 的旧 dsh-tools 副本（.pnpm 下的插件依赖不受影响）。
  3. 手工修复已验证可行：在悬空 tool/call 后立即插入 `interrupted-tool-result`（`ToolOutcomeUnknownError` / `TOOL_OUTCOME_UNKNOWN`），重排后续所有事件 seq（含 packed chunk rows 的 `seq0` 与 `sourceEventSeqs` 引用）并重编码 zstd JSONL，会话即可恢复并正常执行工具；**注意恢复写入必须保留 header-only 首帧布局**，否则报 `corrupt Zstandard session log: first frame is not exactly one header line`。
  4. 建议上游：让 `interruptedTurnClosers`（dsh-session repair.js）也覆盖 CLOSED error turn——在该 turn 的 turn/end 前合成 interrupted-tool-result，使日志保持 provider-valid。

## #2060 Web UI 发送消息偶发报错 "signal timed out (internal)"：unary RPC 固定 30s 超时且不可配置
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2060
- 分类: general
- 问题: packages/host/apiproxy/src/fetch/client.ts 中 `WebFetchClient` 对所有 unary RPC 固定 30s 超时（`AbortSignal.timeout(this.timeoutMs)`，DEFAULT_TIMEOUT_MS = 30_000）且无设置/环境变量可调；宿主负载高（多插件/后台任务）时 `session.prompt` 合法超时，报 `signal timed out (internal)`。
- 解决办法:
  1. 立即缓解：减少并发负载（少装重型插件/后台任务）把 prompt 延迟压回 30s 内；或在前面加本地反向代理吸收慢 unary。
  2. 官方修复分支：`zoahdev/deepseek-harness@fix/prompt-user-paced-no-deadline`——`session.prompt` 与 `subagent.prompt` 重分类为 `caller-signal-only`（同 native `pickDirectory` 对话框的用户节奏策略），caller/连接中止保留，固定 30s deadline 取消；其余 unary 方法保持有界超时。验证：tsc host clean、fetch-carrier.spec 36/36（含 30s 后完成的新回归用例：`AbortSignal.timeout` 未被调用）。

## #2058 Profile-local host package copies shadow the installation and crash PTC run_code ('prepare'); the failed turn then poisons session history
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2058
- 分类: general
- 问题: profile 本地宿主包副本（真实目录 @deepseek-ai/* 遮蔽安装树）导致 PTC run_code 崩溃 reading 'prepare'，失败 turn 再毒化会话历史——#1697 家族第 9 个同签名报告（#1337/#1633/#1665/#1677/#1697/#1959/#1974/#2058）。
- 解决办法:
  1. 修复：https://github.com/zoahdev/deepseek-harness/tree/fix/tool-runtime-scheduler-symbol-for —— `TOOL_RUNTIME_SCHEDULER` 由模块级 unique Symbol 改为 `Symbol.for(...)` + `TOOL_RUNTIME_SCHEDULER_PROTOCOL_VERSION` 守卫，三态回归套件（同版本重复/版本漂移/单实例）。
  2. 事前检测：`npx dsh-plugin-doctor --profile ~/.dsh/profiles/web`——`profile-shadow` 检查找出遮蔽宿主的真实目录 `@deepseek-ai/*` 副本并点名违规插件。
  3. 事后恢复：`npx dsh-shelf verify`（找孤儿 tool call）+ `npx dsh-shelf rescue <id>`（导出 transcript）。

## #2057 dsh web server crashes with ENOENT when subprocess temp dir is cleaned mid-task (no self-healing)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2057
- 分类: general
- 问题: 子进程临时目录（spill dir）任务中途被清理时，`OutputCollector.spillAll()` 抛 ENOENT，dsh web server 直接崩溃，无自愈。
- 解决办法: 同 #1961，已有 cherry-pick-ready 修复分支 `zoahdev/deepseek-harness@fix/subprocess-spill-recreate-on-enoent`——`spillAll()` 捕获 ENOENT 后重建私有 spill 目录（`mkdirSync recursive, mode 0700`）并重试 open；重建仍失败则降级为内存 tail，不再从 stream `data` 回调崩溃；非 ENOENT 打开错误保持原行为。验证：host typecheck clean、purged spill dir 运行时复现不抛错、回归测试在 spawn.spec.ts（Linux CI lane）。建议与 #1961 互相链接以免维护者找漏。

<!-- 来源: part-02.md（28 条） -->
## #1961 Bug: service crashes with ENOENT when the %TEMP% spill directory is removed (Windows)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1961
- 分类: general
- 问题: Windows 下 `%TEMP%` 中的子进程输出 spill 目录（`spawn.ts` 的 `privateSpillDir()` 用 `mkdtempSync` 创建、无人负责删除）被 Storage Sense / 第三方清理工具删除后，下一次子进程输出溢出内存上限触发 `OutputCollector.spillAll()` 时 `openSync` 抛 ENOENT，异常从 stream data 回调逃逸，整个服务崩溃。
- 解决办法: 补丁分支 `fix/subprocess-spill-recreate-on-enoent`（zoahdev，基于 master 47f9438）：`spillAll` 捕获 ENOENT 后 `mkdirSync(..., { recursive: true, mode: 0o700 })` 重建私有 spill 目录并重试一次 `openSync`；重建仍失败则降级为内存尾部（`discardSpill`）而不是崩溃；非 ENOENT 错误保持原行为。已应用验证：fast-forward 到 6fb61d6 后重启服务运行正常，回归测试加在 `spawn.spec.ts`（Windows runner 排除、走 Linux CI 通道）。临时方案：把 dsh 的临时目录排除出系统清理范围（与 #758 Storage Sense 删沙箱临时目录同类处理）。

## #1473 [Bug] A single corrupted session log prevents the whole workspace from booting (loader entry "workspace" fails to apply)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1473
- 分类: general
- 问题: 单个损坏的会话日志导致整个 workspace 无法启动：`listArtifacts`（session-persistence-jsonl/src/index.ts:472）调用 `readFirstZstdLine`，遇到结构完整的首帧解码为 0 或 2+ 行时 `assertZstdHeaderFrame` 抛 `corrupt Zstandard session log: first frame is not exactly one header line`，throw 沿 `list()` → workspace loader entry 传播，整棵插件树 boot 失败（同一损坏日志因损坏方式不同有两种失败形态：撕裂首帧返回 undefined 继续，完整但多行的帧则中止一切）。
- 解决办法: ① 临时：找到 `~/.dsh/sessions/<workspace>/` 中异常大小的日志文件移走/删除后再启动。② 补丁 `1473-skip-and-warn.patch`（基于 master @ 47f9438，作用于 `packages/session/session-persistence-jsonl/`，+148/−12）：`listArtifacts` 逐条捕获 header 校验失败并 warn+跳过，不再传播 throw；可选 `quarantineCorrupt` 配置（默认 false）把损坏 artifact 重命名为 `.corrupt-<ts>` 兄弟文件；`encodingMismatch`、`SessionFormatUnsupportedError`、重复 session id 等仍保持 loud。应用：`git apply 1473-skip-and-warn.patch`。③ 无损恢复（针对"有效 JSONL 被外部一次性重压成单个 zstd 帧"的结构损坏）：停止 DSH、备份原文件、`zstd -d` 解压后在第 2 行前拆分、再分别压成两个串联的 zstd 帧（header frame + body frame），校验解压字节一致后替换（会话数据零丢失）。

## #1997 Windows 下点「停止」后回合被中止了, 但 turn/end 序列化失败, 变成了 host/agent-error
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1997
- 分类: general
- 问题: Windows 下点击「停止」后回合被中止，但被中止控制器携带的 `signal.reason` 是 `DOMException`（非 JSON 可序列化），`session.append` 拒绝该记录，`finally` 块把序列化失败转成 `host/agent-error`——「用户停止」与「真实失败」无法区分，依赖取消语义的插件（如 dsh-auto-continue）无法工作。
- 解决办法: 补丁分支 `fix/agent-abort-reason-json-safe`（zoahdev，基于 master 47f9438）：aborted-turn 原因在持久化前规范化——typed causes（`user` / `parent` / `hook` / `disposed`）直通，任何非规范值（`DOMException`、`Error`、unknown）扁平化为持久的 `{ kind: 'user' }` 原因（`AgentCancelCause` union 无 message 字段，按类型跟随）。`cancel.spec` 32/32 通过，含新增 Windows 路径回归测试：运行中的回合用 `new DOMException(...)` 中止后，turn/end 落为 `{ kind: 'aborted', reason: { kind: 'user' } }` 且无 error turn end。

## #848 Bug: cordis_inspect_query (platform=client) hangs when the page returns an error resolution
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/848
- 分类: general
- 问题: `cordis_inspect_query`（platform=client）在页面返回 error resolution 时挂起，pending query 永远不被 settle。
- 解决办法: 修复思路（po-et 已在当前 master 复现并备好小补丁）：对未知、跨 agent、迟到的响应保持 `accepted: false`，但允许第一个匹配的响应 settle 该 pending query；结构化 Client failures 透传；成功响应由 Host 验证，验证失败经现有 `provider-error` 呈现。已补两条失败路径、abort-after-answer、late-answer rejection 的回归测试，cordis-host-runner 93 测试与 `pnpm typecheck` 通过。

## #1994 [Bug] Tool calls fail with 'Cannot read properties of undefined (reading prepare)' — unclear error, hard to debug
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1994
- 分类: general
- 问题: 工具调用报 `Cannot read properties of undefined (reading 'prepare')`，错误不明确、难调试。须区分两个「prepare」家族：① #1697 家族（tool scheduler）：`ctx.tools[TOOL_RUNTIME_SCHEDULER]` 未定义，源于 `@deepseek-ai/dsh-tools` 重复拷贝（修复分支 `fix/tool-runtime-scheduler-symbol-for`）；② 本报告（session-persistence）：`this.coordinator` 未定义，源于 `PersistenceCoordinator` 从未构造——清除 `~/.dsh` 后问题解决，指向 corrupted/legacy storage state 而非重复包。
- 解决办法: 本场景清除 `~/.dsh` 存储状态可恢复（指向损坏的 `storages/*.json` 等遗留状态）。长期加固建议：① coordinator 必须在注册任何调用 `prepare()` 的工具前构造，构造条件化于存储校验时，无效的 `storages/*.json` 应带文件路径 loud abort 而非静默留下 undefined；② 加 doctor 检查在 boot 前校验每个 `storages/*.json`（parse + schema shape）与会话 JSONL 尾部（同类加固见 #1891 的 `fix/session-persistence-recreate-on-enoent`）。

## #1983 ubuntu 24.04 bubblewrap sandbox cannot run well together with deepseek-harness native package [including solution]
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1983
- 分类: general
- 问题: Ubuntu 24.04 上 bubblewrap 沙箱与 deepseek-harness 原生包无法一起运行：bubblewrap 的路径/设备模型 vs 假设无限制 rootfs 的原生二进制——典型诱因是 (1) bind-mount `/usr` 或动态加载器路径在包布局里未暴露进沙箱；(2) 原生二进制解析的绝对路径在沙箱 root 中不存在。
- 解决办法: 将沙箱 root 与原生包布局对齐，并为 loader/toolchain 路径显式 binds（该方案获确认是正确模式）。两点使其持久：① 加 `dsh doctor` 式 preflight——检测「native package + sandbox enabled」时在 boot 前验证沙箱 root 能解析二进制的 interpreter 与运行时路径，失败时大声给出修复提示而非会话中途静默 EPERM；② 把该方案固化为文档化的 `sandbox-local` 配置 recipe 进社区文档，避免各发行版用户重复摸索。

## #1977 [启动错误]让dsh安装插件时会导致报错，启动失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1977
- 分类: general
- 问题: 安装插件后 dsh 启动失败：`duplicate loader entry id`——同一 entry id 在合成插件树中出现两次（本贴两例：`ui-skin-maid-atelier`、`llm-headers`），boot 在 `EntryGroup.update` 死亡。属 #1404 家族：bundle 的 `cordis.patch.yml` insert id 与另一 insert 冲突（通常重复安装，或用户 patch 重插了 bundle 已提供的 id）；「首次正常、第二次失败」形态指向安装过程重复加了同一条目。
- 解决办法: 定位：检查 profile 的 `cordis.patch.yml` 与每个 bundle 的 patch 中相同的 `id:`，删除重复条目（或移除双重安装）即可修复启动。优先使用作者提供的安装命令而非走捷径。安装后启动前可离线预检：`dsh-doctor --profile <name>`（moonquake2004/dsh-doctor 的 P2 检查专门检测 bundle vs user-patch insert id 冲突并点名冲突 id）。

## #1965 一个由插件引起的dsh web启动失败的问题与解决
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1965
- 分类: general
- 问题: 安装插件后 dsh web 启动失败：marketplace 把整个仓库拷贝进 `node_modules\dsh-browser`，而真实包在 `packages/browser/bridge-browser` 子目录，且 `main: lib/index.js` 没有 `lib/`（未构建源码树）——「source-copy install without build」失败类（dsh-market #18 同族，其 `retargetCollections` 已用 pnpm `#path:` 选择器修复过同类）。
- 解决办法: ① 机器检查：`npx dsh-plugin-doctor --profile ~/.dsh/profiles/web`——v1.12.0 新增 `entry-points` 检查，扫描每个已装插件 `package.json` 的 `main`/`exports` 目标，构建产物缺失即 FAIL（`[fail] entry-points: installed plugin entry points point at missing files ... dsh-browser: lib/index.js`），提示「Reinstall from npm or run the plugin's build」；覆盖 unscoped/scoped、`main`、string `exports`、`exports["."]` maps。② 修复契约：安装器应安装发布的 npm 包或运行插件自身构建（`tsc -b && tsdown`）后再写 `cordis.patch.yml`，GitHub 原始 checkout 不是可加载插件；monorepo 插件必须安装子包。③ 本机 workaround：Node 24 下 `tsdown.config.ts` 报 "Stripping types is currently unsupported" 时用 `tsc` 输出 fallback。

## #1903 启动harness时报错
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1903
- 分类: general
- 问题: 启动 dsh web 报错：profile 的 `package.json` 开头带 UTF-8 BOM（`EF BB BF` 三字节），`readProfileManifest`（profile.ts:264）读取 `$DSH_HOME/profiles/<name>/package.json`（`DSH_HOME` 默认 `~/.dsh`，即 `C:\Users\<用户名>\.dsh\profiles\web\package.json`）后 `JSON.parse` 拒绝不可见的 `U+FEFF`，报 `Unexpected token`；Windows 记事本等工具保存文件易悄悄加 BOM。
- 解决办法: 先验证：`Format-Hex "$env:USERPROFILE\.dsh\profiles\web\package.json" | Select-Object -First 1`，首字节为 `EF BB BF` 即实锤。修复二选一：① VSCode 打开该文件，右下角编码切换为 UTF-8（无 BOM）保存；② PowerShell 一行去 BOM：`$p = "$env:USERPROFILE\.dsh\profiles\web\package.json"; $b = [System.IO.File]::ReadAllBytes($p); if ($b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF) { [System.IO.File]::WriteAllBytes($p, $b[3..($b.Length-1)]); "BOM removed" } else { "No BOM found" }`。稳妥流程：先 `Copy-Item $manifest "$manifest.bak" -Force` 备份 → `[System.IO.File]::ReadAllText($manifest).TrimStart([char]0xFEFF)` → 用 `[System.Text.UTF8Encoding]::new($false)` 写回 → `Get-Content -Raw $manifest | ConvertFrom-Json | Out-Null` 校验 → `dsh --profile web --dump-config` 验证。不要删除整个 profile（含插件依赖与有序 bundle 列表）。PS 5.1 的 `Set-Content`/`Out-File -Encoding utf8` 会写 BOM，注意任何编辑器/脚本重写文件都可能再次引入。给维护者的建议：`readProfileManifest` 解析前 `raw.replace(/^\uFEFF/, '')`。

## #1891 [Bug] 会话日志被外部删除后，下一回合 dsh 进程直接 fatal 退出
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1891
- 分类: general
- 问题: 会话日志被外部删除（会话目录整体被 rm 等）后，下一回合 dsh 进程直接 fatal 退出：`JsonlSessionPersistence.appendLines` 直接 `open(path, 'a')`（session-persistence-jsonl/src/index.ts:654），目录被删时抛 ENOENT，持久化层把一次 I/O 失败升级为进程致命。
- 解决办法: 补丁分支 `fix/session-persistence-recreate-on-enoent`（zoahdev）：open 处捕获 ENOENT → `mkdir(dirname(path), { recursive: true, mode: 0o700 })` → 重试一次；非 ENOENT 失败保持原样；单点小改动，官方套件 239/239 无回归。Jecvay 的最小补丁方案：协调器在日志目录消失后从 seq 0 重建整条 live log（含回归测试，保证文件不从中途序列开始）。运维临时应对：第一次持久化错误后停止发送回合、停止写入器、保留所有幸存 artifact、只对副本做诊断（详情见 sandbaseai 的 session-log-durability runbook）。

## #1913 Web 端 bash 工具在无 /bin/bash 系统上全部失败：PTY shell exited during startup
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1913
- 分类: general
- 问题: 无 `/bin/bash` 系统（如 NixOS）上 Web 端 bash 工具全部失败（"PTY shell exited during startup"）。根因确认有两个 bash 工具、两种执行器：`dsh-tool-bash`（每次调用新建子进程，走 PATH `bash -c`）正常；`dsh-tool-bash-persistent`（有状态 PTY shell，后端 `dsh-terminal-bash`）spawn `config.shellPath`，其默认 `/bin/bash`（packages/terminal/terminal-bash/src/config.ts:46），由 minimal agent preset 的 terminal 组挂载。失败调用只带 `{"command": ...}`（persistent-bash schema），正常调用带 `description`（tool-bash schema）。
- 解决办法: ① 可逆修复：`command -v bash` 确认与 Harness 相同宿主环境中的可执行路径 → Settings 中复制当前 Agent preset → 编辑其 `agent.cordis.yml`，把 `terminal-bash.config.shellPath` 设为该精确路径 → 新开会话（已有会话停留在加入时的 preset 代）。② 已验证的本地 workaround：在 minimal preset 的 `terminal-bash` 与 `persistent-bash` 行设置 `shellPath: /run/current-system/sw/bin/bash`，PTY shell 即正常启动。③ 不要盲目用 `$SHELL`（可能解析为 zsh/fish，该后端携带 Bash 专属参数与 prompt-readiness 行为）。修复方向：preset 行与 terminal-bash schema 默认值按 PATH 查找 shell 或回退 `process.env.SHELL`。

## #1276 npx @deepseek-ai/dsh web 全新安装后崩溃：--expose-internals is required for HMR service
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1276
- 分类: general
- 问题: `npx @deepseek-ai/dsh web` 全新安装后崩溃：`--expose-internals is required for HMR service`——cordis HMR loader 探测不到 Node 内部模块（macOS arm64 / NixOS / Linux 多环境复现，全新环境易踩）。
- 解决办法: 临时方案：`node --expose-internals $(which dsh) web` 或 `NODE_OPTIONS=--expose-internals npx @deepseek-ai/dsh web`。补丁（chengjilai:fix/bin-expose-internals，作用于 `apps/cli/src/bin.ts`）：`process.execArgv` 不含 `--expose-internals` 时用 `spawnSync(process.execPath, [...process.execArgv, '--expose-internals', ...process.argv.slice(1)], { stdio: 'inherit' })` 重执行自身。注意 `NODE_OPTIONS` 拒绝该 flag（`--expose-internals is not allowed in NODE_OPTIONS`），所以 bin 必须 re-exec；`--profile headless --dump-default-config` 与普通消息调用均验证通过。同族帖：#113 / #269 / #690 / #193。

## #1102 [Bug] Windows 无控制台宿主（pm2 后台托管）下执行 shell 工具命令会弹出 PowerShell 窗口
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1102
- 分类: general
- 问题: Windows 无控制台宿主（pm2 后台托管、或桌面客户端无控制台拉起 `dsh web` 后用 `restart_harness`/dsh-restart-safe 重启）下执行 shell 工具会弹出 PowerShell 窗口；装安全软件时窗口还会被 kill 导致 pwsh 命令直接崩溃。根因：`dsh-restart-safe` 重拉宿主用 `spawn(execPath, argv, { detached: true, stdio: [...] })` 不带 `windowsHide`，且 `dsh-subprocess-local` 的 `spawnSubprocess()` 也缺 `windowsHide`，每个子进程各自新建可见控制台窗口（与 agent preset 无关，工具执行在 host plane；`start-dsh.cmd` 前台启动时子进程复用父控制台不弹窗）。
- 解决办法: ① `packages/subprocess/subprocess-local/src/spawn.ts` 的 spawn options 加 `windowsHide: true`（generic 子进程路径）；② `dsh-sandbox-windows-acl` 两处 spawn：`dwFlags` 加 `STARTF_USESHOWWINDOW`、新增 `wShowWindow: 0`（SW_HIDE）——不要用 `CREATE_NO_WINDOW`（受限令牌下会 0xC0000142，见 #810）。社区已按上述方案做幂等补丁并在本机验证（#1564 / Culeot/dsh-no-console-flash）。

## #122 Reasoning intensity is not selectable for third-party models.第三方模型无法选择推理强度
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/122
- 分类: general
- 问题: 第三方模型无法选择推理强度。根因：reasoning effort 是精确的模型级能力（exact-model capability）而非 provider 级 UI 选项；手工声明的自定义路由（`llm-pi-ai`）通常没有目录能力可继承，适配器默认不暴露 `reasoningEfforts`。
- 解决办法: 在每个模型条目中声明 `reasoningEfforts`（左侧是 DSH 档位，右侧是发送给上游的 wire 值，可自定义映射如 `low: light`、`xhigh: extra_high`）：
  ```yaml
  llm-pi-ai:
    providers:
      my-gateway:
        apiKeyEnv: MY_GATEWAY_API_KEY
        api: openai-responses
        baseURL: https://gateway.example/v1
        models:
          - id: my-reasoning-model
            name: My Reasoning Model
            input: [text, image]
            reasoningEfforts:
              low: low
              medium: medium
              high: high
              xhigh: xhigh
              max: max
  ```
  DSH 档位为 `off/minimal/low/medium/high/xhigh/max`；刷新后选择档位发送新消息，`request/header.config.reasoningEffort` 会记录实际选择。`input: [text, image]` 同时启用图片附件。注意 `compat.supportsReasoningEffort` 是 `openai-completions` 兼容开关，不适用于 `openai-responses`。也可装插件自动补齐：`dsh plugin --profile <profile> add github:hytime/dsh-thinking-effort`（宿主自动补 Off/High/Max 默认档位，不覆盖自定义）。

## #843 Custom (OpenAI-compatible) provider models cannot be given reasoning-effort levels from the GUI
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/843
- 分类: general
- 问题: 手工声明（`llm-pi-ai`）的自定义 OpenAI 兼容 provider 模型没有 `reasoningEfforts`，composer 从不为其提供 reasoning-effort 选择器，GUI 无法设置思考强度档位。
- 解决办法: 安装插件 `dsh-thinking-effort`（hytime，MIT）：宿主侧自动为缺失档位的模型声明默认档位（Off/High/Max，官方 DeepSeek 风格，幂等、不覆盖自定义、新模型自动补全）；浏览器侧新增「设置 → 思考强度档位」页，可逐模型选择档位并设置任意 wire 值（如 `high` → `ultra`），支持 apply-to-all 预设。安装：`dsh plugin --profile <profile> add github:hytime/dsh-thinking-effort`。

## #1869 Bug: single tilde (~) renders as strikethrough — gfm() default singleTilde:true in client-ui-primitives markdown parser
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1869
- 分类: general
- 问题: 单个波浪号 `~x~` 被渲染为删除线。根因：客户端 ui-primitives 的 markdown 解析器（micromark，micromark-extension-gfm@3 / mdast-util-gfm@3）调用 `gfm()` 时默认 `singleTilde: true`。
- 解决办法: 补丁分支 `fix/markdown-single-tilde`（zoahdev，两个调用点：streaming + settled 分支）：`gfm()` → `gfm({ singleTilde: false })`。验证：默认 `~x~` 删除、`~~y~~` 删除；改后 `~x~` 为字面量、`~~y~~` 仍删除。注意这是 micromark 专属修复——`marked` 16 中该选项已不存在（single tilde 无条件删除线），因此必须落在 ui-primitives 使用的解析器上。

## #1864 【效率反馈】agent 检索/工具使用效率：120s 超时的递归列目录命令 + 输入输出 token 冗余（附拆解与建议）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1864
- 分类: general
- 问题: agent 递归列目录命令（如 `Get-ChildItem -Recurse`）120s 超时、78KB 垃圾进上下文。本地基准显示命令本身仅约 4ms 完成，挂起来自它走入的东西——symlink/junction 循环、网络驱动器、巨大依赖树。
- 解决办法: 不要用 shell 递归做文件发现，改用工具优先检索契约（AGENTS.md）：Glob/Grep/Read 优先于 shell、排除 node_modules、`offset/limit` + `head_limit`、并行批量读取、稳定 prompt 前缀。教程（含可直接复制的片段）：https://zoahdev.github.io/dsh-tutorials/zh-15-retrieval-efficiency.html （en 版 https://zoahdev.github.io/dsh-tutorials/en-15-retrieval-efficiency.html ）。建议配套：默认工具输出上限（字节/行 + 截断标记），以及 shell 命令疑似递归列目录时给出提示。

## #1842 Bug: profile package.json with UTF-8 BOM crashes dsh web (Unexpected token ... is not valid JSON)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1842
- 分类: general
- 问题: profile `package.json` 带 UTF-8 BOM 导致 `dsh web` 启动崩溃（`Unexpected token ... is not valid JSON`）：`readProfileManifest`（app-boot/src/profile.ts:267）`readFileSync(path,'utf8')` 保留 BOM，`JSON.parse`（:272）拒绝 `U+FEFF`。BOM 由 PowerShell `>` 重定向、记事本「UTF-8 with BOM」、编辑器保存选项写入；且每次编辑器/脚本重写都可能复发（PS 5.1 `Set-Content`/`Out-File -Encoding utf8` 也写 BOM）。
- 解决办法: ① 长期修复（补丁分支 `fix/profile-manifest-bom-strip`）：`raw = readFileSync(path, 'utf8').replace(/^\uFEFF/, '')`（同行 227/247/390 的其余 manifest 读取一并处理，可抽共享 `readJsonFile` helper）。② 用户侧：编辑器保存显式选择 UTF-8（无 BOM）——VS Code：右下角编码 → 通过编码保存 → UTF-8；用 Node 或 PowerShell 7 的 `utf8NoBOM` 写文件；自查文件开头 3 字节是否为 `EF BB BF`。③ 预检：`npx dsh-plugin-doctor --profile ~/.dsh/profiles/web --json`（v1.6.0 新增 `manifest-bom` 检查，BOM 命中 FAIL exit 2 并点名 #1842）。

## #1859 Bug: session search crashes with `RangeError: Invalid string length` on large sessions (root cause + fix)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1859
- 分类: general
- 问题: 大会话（复现阈值约 223k 事件、~150MB raw）搜索崩溃 `RangeError: Invalid string length`——V8 字符串长度上限（约 512MB 悬崖）；且 `service-boundary.ts` 的错误掩码把 reconciliation 失败显示成笼统的 `session query operation failed`。
- 解决办法: 增量指纹哈希（incremental fingerprint）修复方向获确认（避免一次性构造超大字符串，223k 事件阈值可作 `session-query-sqlite` 回归夹具；`service-boundary.ts` 的错误掩码应在同一次修复中处理）。两点补充：① `structuredClone` 整个事件列表仍为 O(n) 内存，`events.map(clone)` 瞬时翻倍——建议循环内逐事件惰性克隆（clone → hash → drop）或批处理；② 预警：`npx dsh-plugin-doctor --profile ~/.dsh/profiles/web --json`（v1.10.0 新增 `large-files` 检查）——任一 profile 文件超过 100MB 即 warn 并给出相对路径与大小（跳过 node_modules/.pnpm）。

## #1469 [Bug] 强制上下文压缩会损坏会话日志：seq 空洞 + 悬空 sourceEventSeqs 导致历史永久无法加载
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1469
- 分类: general
- 问题: 强制上下文压缩（compaction）损坏会话日志：compaction 不重编号 seq，产生 seq 空洞 + 悬空 `sourceEventSeqs`（实证：88,700 行中 1,415 个空洞），历史永久无法加载。根因即「compaction doesn't renumber seq」。
- 解决办法: 检测（打开会话前即可判断）：`dsh-doctor --session <log>`（boyin111-1/dsh-doctor check 14）运行 loader 同款连续性规则，解压日志逐事件校验 seq 连续性，报告携带空洞的具体行号（只读，不重写日志）。真正修复应在 compaction write path：原子地重编号剩余 seq 并 remap `sourceEventSeqs`。

## #986 Bug 反馈：Agent 沙箱 shell 无法建立 TLS/HTTPS 连接（SEC_E_NO_CREDENTIALS）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/986
- 分类: general
- 问题: Windows 沙箱内所有 HTTPS/TLS 请求在握手阶段失败 `SEC_E_NO_CREDENTIALS`（TCP 与明文 HTTP 正常）。根因：沙箱子进程以 WRITE_RESTRICTED 受限令牌运行，限制 SID 列表（`[logonSid, Everyone]`）的 pass-2 访问检查作用于所有安全对象访问，波及 Schannel 凭据获取。实证边界：限制 SID 是 TLS 失败的必要条件（去掉即恢复）；仅 `DISABLE_MAX_PRIVILEGE` 不失败；限制 SID 缺 logonSid 会先触发 0xC0000142（DLL init 崩溃）。
- 解决办法: 完整源码定位与修复方案见讨论 #997。workaround：方案 A（服务端代抓取，web_search/web_fetch 宿主代发）经实证在现有架构已可行，缺的只是文档化；明确「沙箱 shell 内直接 HTTPS 受限」。同族症状（restricted-SID 家族）：MSYS/Git Bash 启动即死（`bash: cygheap_user::init: NtSetInformationToken (TokenDefaultDacl), 0xC0000022` / `couldn't create signal pipe, Win32 error 5`），cygheap 初始化需改自身令牌 DefaultDacl 被受限令牌拒绝；对照组 danger-full-access 正常。复现脚本与回归监视：sjh9714/dsh-win32（scripts/sandbox-smoke.mjs）。

## #1853 归档会话在界面中不可找回, 且分叉会话失败无提示
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1853
- 分类: general
- 问题: ① 归档会话从界面彻底不可找回：`sessionVisible()`（client tree.ts:118）把归档会话排除出所有视图，且 `unarchive` 全仓不存在——workspace registry 的 `archivedSessionIds` 是全局集合（workspace/src/index.ts:230-238,244-259），只有 :102 的 JSDoc 承诺，功能从未落地；`workspace.json` 中 `archivedSessionIds` 正确、会话日志完好，数据零丢失但用户层不可达（#1587 家族，误触即「永久隐藏」）。② 分叉会话失败无提示：`ui-workspace/src/client/index.ts:85-91` 的 `forkSession` 是 `.catch(() => {})` 静默吞掉；主机侧 `fork-unavailable` 真实存在（api-proxy.ts:2392）——`atSeq` 锚定的回合尚未 `turn/end`（sessions.ts:329）、或会话没有任何已完成回合时返回，「新建会话提问后立即分叉」正好命中后者。
- 解决办法: 修复方向（PR 蓝图已就绪，上游通道开放即可提交）：① host 加 `unarchiveSession` RPC（registry 反向操作，`sessionIds` 槽位归位）；客户端树加「已归档」分组 + 每行「取消归档」入口；归档时若该会话正在运行，明确提示「归档≠停止」（与 #1666 联动）。② 客户端把 fork 错误（至少 `fork-unavailable`）以 toast/notice 呈现并附原因（「该回合尚未完成」）；产品层面可给「等待回合完成后再分叉」引导而非静默失败。

## #197 dsh 在部分 Windows 10 机器上因 koffi 原生崩溃而不可用（含症状/修复思路/修改过程）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/197
- 分类: general
- 问题: 部分 Windows 10 机器上 dsh 因 koffi 原生崩溃而不可用：koffi 3.1.3/3.1.4 的 win32-x64 预编译是坏的，一条链上炸三处（安装失败、目录选择器崩溃、会话保存无声退出）；旧 CPU/老系统另有硬件维度。
- 解决办法: 锁 `koffi@3.1.2`（社区确认 pin 到 3.1.2 正确）；`npx dsh-win32 doctor` 会扫描 profile 里的 koffi 版本，命中坏版本时直接给出修复命令（顺带检查 PS7、Git Bash、localhost 403 等 Windows 常见坑）。也可确认原生模块加载路径。Windows 原生依赖坑详见 dsh-handbook 第 2/3 章。

## #1462 [Bug] dsh web fails with EACCES on Windows: default port 3080 is inside the Hyper-V/WSL2 reserved exclusion range
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1462
- 分类: general
- 问题: Windows 开 Hyper-V/WSL2/Docker 后 `dsh web` 启动报 EACCES：默认端口 3080 落在系统保留端口区间（实测本机 3080–3179，且保留区间每台机器不同，固定替代端口也脆弱）。
- 解决办法: 验证：`netsh interface ipv4 show excludedportrange protocol=tcp` 看 3080 是否在保留区间；是则换端口启动：`dsh web --port 13080`（已实证 `dsh web --port 8080` 同样解决）。预检：boyin111-1/dsh-doctor check 16 在启动前解析 netsh 输出，标记 3080 是否落入保留段并建议 `--port` 或调整排除区间。修复方向：bind 失败时回退尝试下一个空闲端口并打印实际 URL，README 记录 Windows 坑。

## #1401 [Bug] skill frontmatter 含「冒号+空格」的 description 未加引号时被静默忽略，catalog 完全无感知 / Skills with colon-containing unquoted description are silently dropped from the catalog
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1401
- 分类: general
- 问题: skill frontmatter 的 `description` 含「冒号+空格」且未加引号时被静默忽略（YAML 压缩映射触发），catalog 完全无感知、无用户可见错误，仅 `logger.warn`。
- 解决办法: 规避：YAML 值里含冒号/特殊字符必加引号。检测：boyin111-1/dsh-doctor check 15 离线扫描 `~/.dsh/skills` 与每个 preset 的 `skills/` 目录，标记 description 未加引号且含 ASCII `': '` 的 SKILL.md，给出文件路径与建议的引号形式（同时覆盖 #1450 的变体）。长期修复：让 parseFrontmatter 失败可见——统计被拒 skill 数、在启动摘要或 `--dump-skills` 调试命令中呈现。

## #1665 Windows11系统Pswh工具调用失败导致后续聊天无法进行
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1665
- 分类: general
- 问题: Windows 11 上 pwsh 工具调用后报 `Cannot read properties of undefined (reading 'prepare')`，后续聊天无法进行。两个独立故障：`OUT Interrupted: interrupted` 只是取消/中断路径（与 PowerShell 语法无关，`pwd` 即 `Get-Location` 别名）；真正的 `prepare` 崩溃是 profile 里出现 `@deepseek-ai/dsh-tools` / `@deepseek-ai/cordis` 的重复物理拷贝——`TOOL_RUNTIME_SCHEDULER` 是 unique symbol（tools/src/index.ts:466），每份拷贝在磁盘上求值出不同 Symbol，`ctx.tools[TOOL_RUNTIME_SCHEDULER].prepare`（tool-calls.ts:169）落到外来拷贝 → undefined.prepare。崩溃前 `appendToolCall` 已把 tool_calls 事件提交进会话，恢复时 llm-deepseek/src/serialize.ts 原样重放悬挂的孤儿 tool call id → DeepSeek 持续 400 INVALID_REQUEST → 该会话永久卡死（#1593 家族交汇点）。
- 解决办法: 区分定位：新会话工具调用也报 prepare = 全局问题（profile 级重复拷贝）——在 profile 目录（`~/.dsh/profiles/web`）执行 `pnpm why @deepseek-ai/dsh-tools` 找出谁带进来的，移除顶层重复依赖 + `pnpm dedupe`（或 `pnpm.overrides` 固定单一版本）；仅旧会话卡死 = 会话已被毒化，导出会话数据后重建。定位矩阵：① 新建会话跑 `Get-Location`、`$PSVersionTable.PSVersion`、`$ExecutionContext.SessionState.LanguageMode` 只读命令；② 完全退出并重启 `dsh web` 再试；③ clean profile 隔离：`$env:DSH_HOME = Join-Path $env:TEMP "dsh-clean-profile"` 后 `npx @deepseek-ai/dsh web`（用完 `Remove-Item Env:DSH_HOME`）。minimal 预设 Windows 起不来是官方已知缺口（缺 win32 进程探测器），可用 sjh9714/dsh-win32 插件的 minimal-windows 预设（持久 Git Bash 极简模式）。

## #1497 Bug: corrupt session log after unclean exit — replayed events cause seq gap in committed region, history unrecoverable
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1497
- 分类: general
- 问题: 非正常退出（unclean exit）后已提交事件被重放：`session/end-seed`（resume 边界标记，session/src/index.ts:545-546）之后出现旧 seq 的重放块（seq 回退 46783→46780），committed region 内 seq 不连续，历史不可恢复。机制不同于并发写（#1452）：write-behind 写回缓冲区未刷出，恢复路径从内存旧游标重新 append，而非从持久化水位 +1。
- 解决办法: 临时：与 #1473 相同 workaround（移走异常大小的会话日志再启动）。检测：`dsh-doctor --session <log>`（boyin111-1/dsh-doctor check 14）只读解压日志、逐事件校验 seq 连续性，报告首个 gap/duplicate/rewind 及行号与 expected-vs-got（不重写日志）。修复方向：① write-behind 恢复用持久化水位（从最后一条持久化 seq+1 继续，而非内存游标）；② 加载器对「重复段」去重而非硬失败（#1452/#1497 两种形态均手工删 4 行救回，做成自动恢复或 `dsh session repair` 工具可一次性覆盖）。

## #1515 Bug: tool calls crash with "Cannot read properties of undefined (reading 'prepare')" after profile plugin install (dual dsh-tools copy)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1515
- 分类: general
- 问题: profile 插件安装（`dsh plugin add` 触发 profile 内 pnpm install）后工具调用崩溃 `Cannot read properties of undefined (reading 'prepare')`：profile-local `node_modules`（`~/.dsh/profiles/web/node_modules`）抬升第二份 `@deepseek-ai/dsh-tools`（及 cordis/dsh-subprocess/dsh-commands）拷贝，宿主 bundle 与 profile 拷贝各持自己的 `TOOL_RUNTIME_SCHEDULER` Symbol（rc.5 vs rc.6 版本错配实测），`ctx.tools[TOOL_RUNTIME_SCHEDULER]` 未定义，startCall 在 tool-calls.ts 抛错。
- 解决办法: ① operator workaround（Linux 实测有效，Windows 同现）：`cd ~/.dsh/profiles/web && pnpm remove @deepseek-ai/dsh-tools @deepseek-ai/cordis @deepseek-ai/dsh-subprocess @deepseek-ai/dsh-commands`（若无显式插件依赖可直接删除整个 `node_modules` 目录）——移除 profile-local 抬升，恢复用宿主的单一拷贝。② 若确实需要 profile-local 插件，将其 pin 到与宿主完全相同的版本（同 release line），版本错配正是破坏 Symbol 交接的原因。③ 修复 commit：https://github.com/tsonglew/deepseek-harness/commit/ed8c970f5ab08a5b5ab001bd4e6a45a7ebc3f85f （Symbol.for 共享 key）。④ 预检：boyin111-1/dsh-doctor check 12 对比 profile 顶层 `@deepseek-ai/*` 包版本与已装 dsh，漂移报错并提示「移除拷贝或 `pnpm add @deepseek-ai/<pkg>@<installed>`」。

<!-- 来源: part-03.md（29 条） -->
## #835 npx @deepseek-ai/dsh web failed with node-pty
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/835
- 分类: general
- 问题: 执行 `npx @deepseek-ai/dsh web` 报错，无法加载 node-pty 原生模块 pty.node（build/Release、build/Debug、prebuilds/linux-x64 均未找到）。原因是 Node 版本 v26.7.0 太新，node-pty 未提供对应 LTS 的预编译二进制，npx 临时目录中也未编译成功。
- 解决办法: 安装 Node 22 LTS 并清理 npx 缓存后重试：先 `sudo pacman -Sy` 更新数据库，再 `sudo pacman -S nodejs-lts-jod`（会提示删除 nodejs，确认即可），`node -v` 确认显示 v22.x，然后 `rm -rf ~/.npm/_npx`，最后重新执行 `npx @deepseek-ai/dsh web`。

## #1655 harness 总崩溃
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1655
- 分类: general
- 问题: dsh web 运行中 harness 总崩溃，堆栈显示 `undici` 在复用一个已销毁的 HTTP/2 session 时抛出未捕获的 `ERR_HTTP2_INVALID_SESSION`，多发生在调用模型提供商/兼容网关的网络链路上（上游关闭 H2、代理/VPN 干预连接，或连接池复用失效会话）。
- 解决办法: 按顺序排查缩小范围：1) 暂时关闭系统代理/VPN 或换一个网络复现，若不再崩溃则问题在代理/H2 链路；2) 换一个 provider/profile 复现，记录该 endpoint 域名、provider 类型、是否经反代（不要贴 API key）；3) 用 Node 24 与 Node 26 各跑一次相同请求对比（`nvm install 24` + `nvm use 24`）；4) 设置 `NODE_OPTIONS=--trace-uncaught` 启动获取更完整异常来源。注：Node 26 在支持范围内（根目录 engines 为 `^22.19.0 || >=24.0.0`），换 Node 24 属 A/B 验证。

## #1782 Bug: Plugin registrations on the host plane are invisible to agents (dsh 0.1.0-rc.6)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1782
- 分类: general
- 问题: dsh 0.1.0-rc.6 中，host 根 ctx 注册的插件对 agent 不可见（preset realm 里注册的命令可见，插件注册的不可见），怀疑是 scope 层问题。
- 解决办法: 大概率是 #1697 家族「dsh-tools 双实例」：profile 用 `nodeLinker: hoisted` 时，插件把同版本 `@deepseek-ai/dsh-tools` 提升到 profile 顶层，插件 `apply()` 里的 `ctx.tools` 来自影子副本，与宿主 agent-loop 读的是两个不同 ToolRuntime。验证：`node /path/to/dsh-plugin-doctor/lib/bin.js --profile ~/.dsh/profiles/web`（FAIL + 列出 dsh-tools 即命中）；或在插件 apply() 里打印 `require.resolve('@deepseek-ai/dsh-tools')` 与宿主解析路径对比。短期 workaround：profile 里把 `@deepseek-ai/dsh-tools` 钉成 `link:` 依赖（#1697 有完整步骤）；修复：`Symbol.for` + `TOOL_RUNTIME_SCHEDULER_PROTOCOL_VERSION` 守卫，见分支 https://github.com/zoahdev/deepseek-harness/tree/fix/tool-runtime-scheduler-symbol-for。

## #870 现在这个插件不能永久保留的吗？说是会话级的，重启会丢失？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/870
- 分类: general
- 问题: 创造模式/会话里临时加载的动态插件重启后丢失，用户希望插件能永久保留。
- 解决办法: 这是设计如此：动态包是进程/会话级、探测用的（"for probing, not for shipping a capability"）。永久保留的方法：1) 用 CLI 加入 profile：`dsh plugin --profile <名字> add <package>`，插件写进 profile 依赖清单，重启后仍在；2) 或直接在 profile 的 `cordis.patch.yml`/组合配置里声明插件条目。动态路径只适合临时试装，试完按上述方式固化，并把临时包 `cordis_stop` 掉。

## #1763 [Bug] Tool returns "Cannot read properties of undefined (reading 'prepare')" on web_search/fetch
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1763
- 分类: general
- 问题: web_search/fetch 等工具调用报 `Cannot read properties of undefined (reading 'prepare')`，且是偶发的——重试有时能成功。
- 解决办法: 与 #1697 同根因：进程内加载了两份 `@deepseek-ai/dsh-tools`，profile 安装的插件 hoisted 副本遮蔽宿主副本，ToolRuntime 存在影子副本的 Symbol 下，`dsh-agent-loop` 用宿主副本 Symbol 读取时得到 `undefined`。立即解除的 workaround：在 profile 的 package.json 加 `link:` 依赖指向宿主的 `@deepseek-ai/dsh-tools` 副本，然后 `pnpm install`（细节见 #1697）。诊断：`npx dsh-plugin-doctor --profile ~/.dsh/profiles/web`。上游修复：`Symbol.for` + `TOOL_RUNTIME_SCHEDULER_PROTOCOL_VERSION` 守卫（分支 https://github.com/zoahdev/deepseek-harness/tree/fix/tool-runtime-scheduler-symbol-for）。

## #998 [BUG] "Add Workspace" silently does nothing when dsh web is launched as a detached or background process on Windows or macOS
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/998
- 分类: general
- 问题: Windows/macOS 上以 detached/后台进程方式启动 dsh web 时，UI 的「添加工作区」按钮点击无反应；Windows 上官方没有一键启动入口。
- 解决办法: 用社区工具 easy-dsh 做进门引导：`npx github:shinjiyu/easy-dsh`。它只做进门：没装 dsh 就装；密钥贴一次写进 `~/.dsh/.credentials.yaml`；选文件夹后走官方 API（`workspace.create` + `session.create`）；浏览器打开时输入框已可用；Windows 带 `install.cmd` / `启动.cmd`。

## #1734 [Bug: Windows] postinstall emits DEP0190 when launching Lefthook through shell:true
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1734
- 分类: general
- 问题: Windows 上 postinstall 通过 `shell: true` + 独立参数启动 Lefthook（.cmd shim）时触发 Node 的 DEP0190 弃用警告。
- 解决办法: 两个已验证的 workaround：1) 有 JS 入口时，用 `process.execPath` 直接运行包的 JS entry，完全不经过 shell（对 lefthook 这是正解）；2) 无 JS 入口时，显式启动 `cmd.exe` 并用参数数组、不带 `shell: true`：`spawnSync('cmd.exe', ['/d', '/s', '/c', `${command} ${args.join(' ')}`], { windowsHide: true })`。注意裸 `spawnSync('pnpm.cmd', [...])`（无 shell:true）在 Windows 上不可行（Node 不把 .cmd shim 当可执行文件）。回归防线用 `NODE_OPTIONS=--throw-deprecation`。

## #1697 Bug: installing any plugin that depends on @deepseek-ai/dsh-tools breaks every tool call (Cannot read properties of undefined (reading 'prepare'))
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1697
- 分类: general
- 问题: 安装任何依赖 `@deepseek-ai/dsh-tools` 的插件后，所有工具调用报 `Cannot read properties of undefined (reading 'prepare')`，且无法诊断。
- 解决办法: 根因：`packages/core/tools/src/index.ts:466` 的 `TOOL_RUNTIME_SCHEDULER` 是 per-module-instance 的 `Symbol()`；profile 用 `nodeLinker: hoisted` 时，插件依赖的 dsh-tools（同版本 rc.6）被提升到 profile 顶层 node_modules，Node 裸说明符先命中该副本，与宿主形成双实例、Symbol 不匹配。修复（一行）：改为 `Symbol.for('@deepseek-ai/dsh-tools.scheduler')`（走全局 symbol 注册表），并配合新增 `TOOL_RUNTIME_SCHEDULER_PROTOCOL_VERSION = 1` + `assertSchedulerProtocol()` 守卫（防跨版本静默不匹配：rc.5 vs rc.6 时报 "protocol version mismatch: expected 1, got X" + 重装指引）；完整修复在分支 https://github.com/zoahdev/deepseek-harness/tree/fix/tool-runtime-scheduler-symbol-for。检测：dsh-plugin-doctor v1.2.0 新增 profile-shadow 检查——`dsh-plugin-doctor --profile ~/.dsh/profiles/web`，profile 顶层 `node_modules/@deepseek-ai/*` 出现真实目录副本（hoisted 重复）即 FAIL（exit 1）。

## #1532 [Bug] pwsh tool crashes with 0xC0000142 when falling back to Windows PowerShell 5.1 under the Windows ACL sandbox
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1532
- 分类: general
- 问题: Windows ACL 沙箱下 pwsh 工具崩溃，退出码 3221225794（0xC0000142 STATUS_DLL_INIT_FAILED），零输出；退回 Windows PowerShell 5.1 时同样崩溃，DSH Desktop 0.1.4 下 PowerShell 7.6.4 也一样（比 5.1 fallback 更广）。
- 解决办法: 这是沙箱已知边界（"console isolation unavailable"）：受限 token 下，无控制台宿主（Electron 桌面壳）启动的 PowerShell 子进程以隐藏/新控制台创建，DLL 初始化失败。workaround：Desktop 应用中把 pwsh 会话切到 `danger-full-access` 沙箱模式运行（实测 PSVersion=7.6.4 下前台/后台均 exit 0）；在 runner 提供 console 兼容环境前，文档层面建议把 Desktop + workspace-write 沙箱 + PowerShell 视为不支持组合。

## #1703 invalid pi-ai replay state: block count does not match assistant content after truncated output + continue
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1703
- 分类: general
- 问题: pi-ai 会话输出被 max_tokens 截断后点「继续」，报 "invalid pi-ai replay state: block count does not match assistant content"，回合以 INVALID_REPLAY_STATE 失败。
- 解决办法: 机制：continue 会改写被冻结 replay state 的 durable 内容，`replayedAssistant`（llm/llm-pi-ai/src/replay.ts:160-167）逐块比对失败。修复落地前的 workaround：1) 把 bootstrap `maxTokens` 上限从 1024 提到 16384，大幅降低首请求截断概率；2) 若仍截断，发送一条新消息而不是点「继续」，可完全绕开陈旧 replay state 路径。上游修复方向：continue 路径 drop/re-project replay state。

## #1658 无法选择文件夹是怎么回事？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1658
- 分类: general
- 问题: Windows 上点击「选择文件夹」报 "directory picker failed: directory picker failed: win32 folder dialog worker exited before reporting a result"，原生 Win32 选择器 worker 在回传结果前退出。
- 解决办法: 两种绕过方案：1) 创建 `browse-picker.yml` patch 固定使用应用内目录浏览器：
```yaml
- id: directory-picker
  disabled: true
- insert:
    - id: directory-picker-browse
      name: "@deepseek-ai/dsh-host-directory-picker-browse"
    - id: ui-directory-picker-browse
      name: "@deepseek-ai/dsh-client-ui-directory-picker-browse"
```
然后重启：`npx @deepseek-ai/dsh web --patch .\browse-picker.yml`（官方把 browse backend 定义为原生 picker 崩溃时的机制级 fallback）。2) 作者实测有效：把本地 `node_modules` 中 `dsh-host-directory-picker-native/lib/index.js` 两处 spawn 的 `windowsHide: true` 改为 `false`（弹窗交互即恢复正常；注意 npm update 后会被覆盖）。排查时先看启动终端的 worker stderr（koffi/COM 异常会输出到那里）。

## #1542 [bug] 后台任务挂死导致对话整体冻结：job_output(wait:true) 无活性信号，agent 陷入重复等待
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1542
- 分类: general
- 问题: 后台任务挂死（如 Windows 上 pnpm 挂起）时，job_output(wait:true) 只返回文本 + `[status: running]`，agent 分不清「慢」与「卡死」而无限重复等待，对话整体冻结。
- 解决办法: 1) 避免管道缓冲造成「无输出」误判：把 `| Select-Object -Last N` / `| Out-String` 形态改为 `*> log` 直接写日志文件，每次轮询都能读到真实进度（成本最低、见效最快）；2) 原生命令 stderr 与 `$ErrorActionPreference='Stop'` 的交互会把 NativeCommandError 当终止错误中断构建，可重定向 stderr 或局部放宽 EAP；3) 工具侧期待 job_list/job_output 增加 lastOutputAt/空闲时长元数据，从而落地「运行 + N 分钟无新输出 → job_kill」的自愈策略。

## #1633 [Bug] 第三方插件把 @deepseek-ai/dsh-tools/cordis 副本带进 profile 依赖，导致所有会话所有工具调用报 "Cannot read properties of undefined (reading 'prepare')"
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1633
- 分类: general
- 问题: 第三方插件把 `@deepseek-ai/dsh-tools`/`@deepseek-ai/cordis` 副本带进 profile 顶层 dependencies 后，所有会话所有工具调用报 `Cannot read properties of undefined (reading 'prepare')`（code: UNKNOWN）。
- 解决办法: 机制确认：`TOOL_RUNTIME_SCHEDULER` 是 unique symbol（index.ts:466），崩溃点 `tool-calls.ts:169` 无防御检查；顶层出现核心包时 pnpm 平铺出第二份物理拷贝，绕过 profile.ts:133-137 的单一 cordis 实例回退设计。修复方向：1) `reconcilePlugins`（apps/cli/src/plugin.ts:59-91）在 pnpm 成功后扫描 `after.dependencies`，命中核心包名单（`@deepseek-ai/dsh-tools`、`@deepseek-ai/cordis` 等）→ 明确报错或自动移除（profile 模板自身 `dependencies: {}`，顶层出现任何 `@deepseek-ai/*` 核心包都必然可疑）；2) 运行时第二道防线：`tool-calls.ts:169` 加防御检查，调度器缺失时用干净的合成 tool result 收尾该调用（可失败但可恢复）。注意 reconcile 拦不住第二条触发路径——插件把 dsh-tools 捆绑进自身 bundle（#1337 第二种路径，如 dsh-context-doctor@0.5.0 vendoring ToolRuntime）。

## #1581 Bug: Subagents inherit the parent session's creation-time model snapshot instead of the model the session actually uses
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1581
- 分类: general
- 问题: 子代理继承父会话创建时的模型快照（parent.options）而不是会话实际使用的模型：会话切到第三方 provider 后子代理仍走创建时默认路由，甚至静默跑在另一个（可能计费的）模型上。
- 解决办法: yha9806 已复现并产出验证过的补丁：分支 https://github.com/yha9806/deepseek-harness/tree/codex/fix-subagent-live-route，commit `f302da9c65376ca7a3ee4391e55d6e8f90d4e3ff`。补丁给予最新 logged Session request/header 的 provider/model 优先级，首个父请求前以 parent.options 兜底；显式 child agentOptions 仍最优先；maxTokens 只继承显式有效值、不把 adapter 默认值提升为显式上限（避免冻结旧路由输出预算）；continuable cold-resume 不会回退到创建时路由（59 个测试文件/1121 测试通过，child-agent 与 continuation 覆盖率 100%）。操作层建议：`agent-default-model` 默认指向常在线路由，本地模型按会话用 `/model use` 切换。

## #1628 [Bug: Windows] Settings save intermittently fails with EPERM — rename in writeFileAtomic needs a transient-failure retry
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1628
- 分类: general
- 问题: Windows 上设置保存偶发失败，writeFileAtomic 的 rename 在覆盖打开中的句柄时抛 EPERM，直传 UI 变成「偶发失败」的谜团。
- 解决办法: 已有修复分支 `fix/atomic-write-windows-rename-retry`（writeFileAtomic 内 renameWithRetry）：重试白名单只含 EPERM/EBUSY 两个瞬态码，3 次重试、50ms→100ms→200ms 指数退避（上限 200ms），ENOSPC/ENOENT 等其他错误首次失败即抛原始错误；失败语义保证目标文件保持旧内容（temp 全量写成功后才 rename）。运维建议：给 EPERM 重试加计数器打进日志，重试率异常高说明有持续占用的进程（另一个 dsh 实例或文件监视器）；重试统计可挂在错误对象上（err.attempts 数组：{attempt, errorType, delay}），底层 util 保持零依赖、上层想记就记。

## #1503 Bug：Web UI 原生文件夹选择器不置前；服务孤儿化时选择器崩溃（附已验证修复）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1503
- 分类: general
- 问题: Windows Web UI 原生文件夹选择器不置前（被窗口遮挡），且服务孤儿化（detached/后台启动）时选择器崩溃。
- 解决办法: 补丁分支 `fix/win32-directory-picker` 现含 3 个已验证修复：1) 前台置前；2) 孤儿化健壮性；3) readUtf16 中文路径截断修复——原实现以单字节判 0 作为终止符，遇到 UTF-16 单元低字节为 0x00 的字符（如「开」=U+5F00）会误判终止、截断路径，已修复为校验完整 `0x0000` 终止符并加回归测试。等待官方开放 PR 通道后合并（同组件 #800 中文路径截断问题的另一面）。

## #1615 Bug: 多步规划执行任务完成（对话结束），但主分支任务状态仍显示「执行中」
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1615
- 分类: general
- 问题: 多步规划任务所有步骤完成、对话自然结束并给出最终答案后，对话头部目标任务栏（GoalBar）和侧边栏列表行仍显示「执行中」，刷新后依旧。
- 解决办法: 判别与修复方向（两个独立问题叠加）：B（列表行）= host agent 真卡 running——查未 resolve 的悬空 tool/call（日志里最后一次 `tool/call` 之后无对应 `tool/result`），修复走 #1607/#466 家族的 timeout/fail-fast 方向；C（GoalBar）= goal 未 complete——goal 只有显式 `goal_update complete` 才会转 complete（tool-goal/src/index.ts:308 是全仓库唯一调用点），对话自然结束不会自动 complete。修复建议：UI 增加「标记完成」入口（调用现有 goal_update complete 语义，侵入最小），或 driver 以 fail-closed 信号自动 complete（T3 承诺未兑现：有 goal 相关 tool/call 无对应 result 不 complete；T4 空完成声明：说「完成」但无可验证交付物不 complete；最后一轮是疑问句不 complete；有 pending tool/call 不 complete）。

## #1614 [BUG] Web composer: typed text / whole input box can disappear (3 root causes + fix)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1614
- 分类: general
- 问题: Web composer 输入框内已输入的文本或整个输入框会消失，已在 0.1.0-rc.6 中验证 3 个根因。
- 解决办法: 3 个根因：1) settling 隐藏——composer seat 在 `openState === "loading"` 时设 `visibility:hidden` 且无超时（settling 判定为 sessionId && composerPhase === "blank" && openState === "loading"）；2) slot-error 边界（dsh-client-web-react）；3) 1s undo-merge 窗口（input machine）。修复方向：settling 隐藏加 3 秒上限（评论确认 3s cap 是正确边界）。大会话（~530k events / ~18MB decoded）下该缺陷影响更重（历史重放期间输入框长时间不可见）；超大会话可离线用 dsh-doctor 的 S11 全量扫描预警。

## #457 [bug] scripts/release/pack.ts: --out 传空字符串会递归删除整个仓库目录
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/457
- 分类: general
- 问题: `scripts/release/pack.ts` 传 `--out ""`（空字符串）时，`path.resolve(root, "")` 解析到仓库根目录，`rmSync(destination, { recursive: true, force: true })` 会递归删除整个仓库。
- 解决办法: yha9806 修复分支 https://github.com/yha9806/deepseek-harness/tree/codex/fix-release-pack-out-guard（commit `e18f94a4553dd912c64602b990ae9aaa9e8122d9` + 后续 `b8f2957f1eef83c9920c56a34f0f6bc8bcfb504a`）：rmSync 前拒绝任何解析到仓库根目录或其祖先的输出路径（覆盖空串、`.`、`..`、文件系统根）；后续补丁用 canonicalDeletionTarget（realpath 最近存在的祖先、不跟随最终路径条目）封堵祖先符号链接/junction 的绕过（`parent-link -> container` 时 `--out parent-link/repository` 词法上在仓库内、物理上删到仓库根）。回归测试在 mkdtemp 一次性 fixture 中真实执行 release 脚本，空 `--out` 和 `--out ..` 修复后均 fail fast 并保留 sentinel。边界声明：这是对静态误配置的 fail-fast，不是 race-free 安全边界。

## #161 Bug: tool calls are dropped against servers that send null in continuation deltas (id/name overwritten, every call becomes UNKNOWN_TOOL)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/161
- 分类: general
- 问题: 对在 continuation delta 中发送 null（或空字符串，如 DeepSeek-V4-Flash SSE）的服务器，工具调用 id/name 被赋值覆盖为空，调用丢失变成 UNKNOWN_TOOL；空 id 积累后 provider 以 `INVALID_REQUEST: Duplicate value for 'tool_call_id'` 拒绝重发请求，整轮失败。
- 解决办法: 两个已验证修复：1) 本地补丁（packages/llm/llm-deepseek/src/translate.ts L159-160）：把覆盖改为累加——`block.callId = (block.callId ?? '') + call.id`、`block.name = (block.name ?? '') + call.function.name`；2) guntur-d 的 PR #2（https://github.com/guntur-d/deepseek-harness/pull/2）：BlockAssembler 保证每个组装出的工具调用块都有非空 id——provider 提供的非空 id 保持权威，缺失/空 id 回退为 `call-{turn}-{step}-{index}` 并由 agent loop 按消息加盐、保证整个会话历史上唯一；覆盖 delta 路径与 block-end 交付的块，完整单元测试通过并在 GUI 实测验证。

## #1550 [Bug] Cold history loading fully materializes large/corrupt logs and can stall the entire Web server
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1550
- 分类: general
- 问题: 冷加载会话历史时完全物化大日志/损坏日志（全量解码+解析+深拷贝，每个事件 structuredClone 2-3 次），可占满 Node 主线程导致整个 Web 服务器卡死（GET / 超时）；boot 时还会物化 sessions 目录下所有会话（15 个会话 ~3GB 堆、零客户端交互也超时）。
- 解决办法: 1) 修复补丁（fork 分支 https://github.com/wellorbetter/deepseek-harness/tree/fix/session-history-responsiveness，commit `159c5e4f65a7bbe71c0c6907d9e10b95072e5a8a`，测试全绿：writer-lease 2/2、jsonl 152/152、zstd 81/81）：① 跨进程 writer lease（基于原子 link() 的每会话写锁，appendBatch/repair/commitRepair 三处加锁，同机存活 PID fail-closed）；② 读取失败按路径缓存（stat 校验 revision，相同未变文件后续读取立即抛错，消除 GET / 重试堆积）；③ `ZSTD_DECODE_YIELD_INTERVAL_MS` 500→16，让大解码可中断。2) 离线处置：dsh-doctor 的 S6/S7 检测损坏签名（seq gap / end-seed 后回退重放），S11 全量会话扫描：损坏 → 把会话目录移出 `$DSH_HOME/sessions` 隔离；超大（每会话解码 >10MB 或 >1 万帧；工作区总解码量 >150MB 触发总行警告，estHeap = max(events×600B, decodedBytes×6)，警告线默认 1GiB、可用 `DSH_DOCTOR_HEAP_MB` 配置）→ 冷打开物化风险预警。3) 注意：`preparedSessionCacheSize` 只是保留旋钮（JSDoc 明示 "Maximum completed unpublished preparations retained for reuse"），不能限制首次物化的成本。

## #1605 [缺陷] Harness 存在缺陷极可能诱导 PTC 模式(Code Mode)下工具调用频繁失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1605
- 分类: general
- 问题: PTC 模式（Code Mode）下工具调用频繁失败：① strip 包装失败时异常消息只取第一行（messageOf 只取 error.message），完整诊断（行号、代码框、`^^^` 光标）全在 .stack 里却未上报；② 运行时异常行号有恒定 +3 偏移（`'use strict';` +1 行 + V8 AsyncFunction 构造器 +2），与文档「position-preserving」承诺不符，且全仓库无位置保持的测试覆盖。
- 解决办法: 修复设计：1) strip 失败分支（index.ts catch）用 `.stack` 的诊断段构造消息（行号 -1 补偿 STRIP_WRAP.prefix 的 1 行），丢弃尾部 `SyntaxError [...] at parseTypeScript` 内部帧；2) 运行时异常不要硬编码 +3（其中的 +2 是 V8 引擎对 AsyncFunction 构造器源码的偏移，Node 升级后会漂移）——推荐模块加载时自校准：构造一次已知 throw 读回 `<anonymous>:N`，偏移 = N - 1 存常量；3) 过滤到首个 `<anonymous>:N:C` 帧重映射，harness 内部噪声帧（绝对路径指向 bootstrap/worker/module_job）对模型裁剪或折叠。

## #1593 [BUG] 会话日志中一条 tool/result 引用了不存在的 call id，导致该会话所有请求被供应商 400 拒绝，永久不可用
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1593
- 分类: general
- 问题: 会话日志中出现一条 tool/result 引用不存在的 call id（孤儿 result，无 sourceEventSeqs），导致该会话所有请求被供应商 400 拒绝、永久不可用；且受支持 API 无法修复（assertToolResultRewrite 只允许改 content、不允许改 callId）。
- 解决办法: 这是 #1337（有 tool_call 无 result）的镜像路径（孤儿 result），四条路径（#1449 孤立代理对 / #1519 参数重放 / #1337 悬空调用 / #1593 孤儿结果）共享修复核心：序列化前配对/净化校验 + 已中毒日志的修复通道。具体：1) wire 层 `llm-deepseek/src/serialize.ts:105-140` 增加「assistant 的 call id ⊆ 后续 tool 消息的 call id」配对检查；2) surface 层 `assertProvenance`（surface.ts:211+）校验被引用的 seq 确实是同 callId 的 `tool/call`（当前只校验形状、无配对校验，无 sourceEventSeqs 的事件直接通过）；3) 根因侧：Windows junction 改名 + O_APPEND 句柄并发导致同一 session id 两个物理文件，需单写者强制（见 #1550 的 writer-lease 补丁）。修复前可用 dsh-doctor --session 离线扫描定位。

## #1587 归档功能隐藏对话无法恢复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1587
- 分类: general
- 问题: 归档（archive）功能把对话隐藏后无法恢复——「取消归档」不存在，不只是 UI 没做，而是整个链路（workspace service、RPC、客户端 manager）都没有 unarchive。
- 解决办法: 归档标记存在 workspace registry 持久化状态的 `archivedSessionIds` 数组（workspace/src/index.ts:230-238），追加即不可逆，会话自身 header/元数据里没有该标记。社区当前可用的「删除/恢复」等价物是离线隔离：把会话目录移出 `sessions/<cwd>/`（dsh-doctor S11 的隔离动作）。修复面很小：一个 `unarchiveSession` RPC（从数组移除 id）+ UI 取消归档入口即可；JSDoc 中 "future unarchive restores its position" 的 slot 语义已被 `sessionIds` 预留。另：会话日志是 append-only 持久化工件，刻意没有删除 API（损坏家族严格检测依赖日志不被截断），未来加删除的正确形态是「移除目录 + 从 registry 注销」。

## #1586 [bug] 会话历史加载失败：崩溃恢复与残留执行流并发写同一日志，seq 重叠（corrupt session log: seq gap in committed region）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1586
- 分类: general
- 问题: 崩溃恢复与残留执行流并发写同一会话日志：恢复路径按持久化文件长度（last.seq + 1）取游标合成闭包（interrupted-tool-result / step/end / turn/end / session/end-seed），而旧写者进程仍存活、按过期内存长度（如 200476）取游标续写，seq 重叠导致解码器 committed-region 检查拒绝（corrupt session log: seq gap in committed region），会话历史加载失败。
- 解决办法: 根因是「One live writer per session」从未被强制。修复：合并 wellorbetter 的 writer-lease 补丁（#1550，fork 分支 fix/session-history-responsiveness）：基于原子 link() 的跨进程写锁在 appendBatch、repair、commitRepair 三处 ensureWriterLease，恢复写者遇到同机存活 PID 会 fail-closed（抛 contention error、拒绝写）而非静默写坏——旧进程没死则恢复失败并提示停止另一个 dsh 进程，旧进程已死则正常接管。不建议给解码器加「自动丢弃过时闭包」启发式（会掩盖真实损坏，与损坏家族「严格检测 + 响亮失败 + 工具修复」方向相悖）。离线检测：dsh-doctor S7 检测「end-seed 后回退重放」签名。

## #1536 [Bug] Settings save fails forever with "暂时无法保存确认状态" after a killed process orphans the writer lock
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1536
- 分类: general
- 问题: 进程被杀后遗留孤儿写锁（settings.yaml.lock 只含一行 owner PID，且没有任何代码在 owner 死后检查/回收它），设置保存永远失败，UI 一直显示「暂时无法保存确认状态」。
- 解决办法: 操作侧恢复（Windows/Linux 通用）：1) 找到 `$DSH_HOME` 下 settings.yaml 旁的 `settings.yaml.lock`；2) 读第一行拿到 owner PID；3) 确认进程已死：Windows `tasklist /FI "PID eq <pid>"`，Linux `kill -0 <pid>`（非零退出 = 无此进程）；4) 删除 lock 文件，下次保存即成功。代码级修复建议：在 EEXIST 退避循环里检查记录的 PID，owner 已死则 unlink 后重新 `wx` 创建以闭合竞态。

## #1486 Tool layer fails with "Cannot read properties of undefined (reading 'prepare')" after installing third-party plugins
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1486
- 分类: general
- 问题: 安装第三方插件（如 dsh-effort-switch）后，所有工具调用（Read、搜索、命令等）报 `Cannot read properties of undefined (reading 'prepare')`，普通文本回复正常，重启 DSH 和新建对话均不能解决。
- 解决办法: 根因：pnpm hoisted 布局把传递依赖 `@deepseek-ai/*` 提升到 profile 顶层 node_modules，与宿主形成两份 dsh-tools 模块实例，TOOL_RUNTIME_SCHEDULER 的 Symbol 不匹配。快速修复（最快优先）：1) `dsh plugin --profile web remove dsh-effort-switch`（或任何引入第二份 @deepseek-ai/dsh-tools 的插件），工具层立即恢复；2) 或 junction workaround：把 profile 顶层重复的 `@deepseek-ai/*` 目录指向框架副本（注意每次 pnpm install 后需重做）。确认是否命中：检查 `profiles/<name>/node_modules/@deepseek-ai/<pkg>` 顶层是否有真实目录副本（仅 .pnpm 虚拟存储中的副本不在加载路径上，不会崩）；离线检测：`node dsh-doctor.mjs --profile web` 的 P5 检查会标记该重复（已更新为 symlink 感知，link: workaround 不会被误报）。

## #1544 [Bug] 工具执行崩溃后会话留下悬空 tool_call，后续所有回合报 400 insufficient tool messages following tool_calls message
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1544
- 分类: general
- 问题: 工具执行崩溃（`Cannot read properties of undefined (reading 'prepare')`，跳过了 tool/result 写入）后，会话留下悬空 tool_call，后续所有回合报 400 "insufficient tool messages following tool_calls message"，会话永久不可用（实测 32 个 tool/call vs 31 个 tool/result）。
- 解决办法: 可离线检测（信号在会话日志中）：`tool/call` 事件带 `callId`（core/session/src/types.ts:279），`tool/result` 事件在 `message.source.callId` 携带匹配 id（types.ts:291）；孤儿 = 某 callId 在 tool/call 中计数超过 tool/result 匹配数且该 turn 已产生结果。社区工具 dsh-doctor 已加 `--session` 扫描：
```bash
npx --yes github:boyin111-1/dsh-doctor --session <your session.jsonl.zstd>
```
已完成的 turn 中孤儿调用报 hard error（即「后续所有请求 400」情形），最新仍在进行中的 turn 悬空调用报 warning（避免活跃会话误报）。三个提议修复均合理，其中「prepare-undefined 崩溃」是触发点，需独立隔离（它也中断 tool/result 写入）。

## #1522 pnpm dsh web crashes with JavaScript heap out of memory on Windows
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1522
- 分类: general
- 问题: Windows 上 `pnpm dsh web` 启动 Web 服务时崩溃：FATAL ERROR: Ineffective mark-compacts near heap limit / JavaScript heap out of memory（dsh 0.1 版本，未经任何修改）。
- 解决办法: 实测根因：一个较复杂任务一次性开启了 47 个子代理，撑爆了 Node 默认的 2GB 堆内存上限；重启后不再触发。建议：避免一次启动过多子代理，正式版应对子代理数量做限制。排查时补充：dsh 版本、首次启动还是升级、最大 old-space 是否被外部 NODE_OPTIONS 限制、是否稳定复现。

<!-- 来源: part-04.md（30 条） -->
# DSH 官方 Discussions 问题与解决办法记录（批次 04/10）

## #1537 [Bug] Settings save fails forever with "暂时无法保存确认状态" after a killed process orphans the writer lock
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1537
- 分类: general
- 问题: 进程被 kill 后遗留 writer 锁文件（`<file>.lock`），设置保存永远报「暂时无法保存确认状态」。根因：`withFileLock`（packages/util/atomic-write/src/index.ts）用独占 `wx` 创建锁，遇 EEXIST 只退避重试到 2s 截止并抛错，从不检查/移除已有锁，被杀的进程留下永久孤儿锁，之后每次写入都超时（数据其实已写入，是锁问题而非数据丢失）。
- 解决办法: 采用 PID-liveness 恢复方案：用 `process.kill(pid, 0)` / `ESRCH` 区分锁所有者已死与只是慢，移除前重新检查以关闭 PID 复用窗口；活着的慢写者保持不动。`withFileLock` 共 3 个调用点（settings ×2、credentials ×1），语义相同，恢复对所有调用点统一有益。

## #1538 Out-of-repo plugins cannot mark session events `ignorable` — every log they touch becomes unreadable (extensibility gap + minimal fix)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1538
- 分类: general
- 问题: 仓库外插件无法给会话事件标记 `ignorable`：`Session.append` 的 opts 元组对非 surface 类型为空（packages/core/session/src/index.ts:604），传 `{ ignorable: true }` 是类型错误；插件写入的格式合法事件会因 harness 不识词表而拒绝整条日志（读侧 index.ts:226,239 已认可该字段，写侧是唯一缺口）。
- 解决办法: 采用最小 5 行修复：为 `append` 的非 surface 类型扩展 opts 元组，允许 `{ ignorable?: true }`（完成已文档化的字段，日志保持可读，不识类型的投影跳过它，即「unknown type = ignorable」契约）；运行时 registry 作为后续更大设计（需声明格式、加载序保证、plugin 消失后旧事件存活方案）。

## #1514 [Control flow] Hook continue:false is recorded but does not halt agent runs
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1514
- 分类: general
- 问题: Hook 返回 `continue:false` 被记录但未真正 halt agent 运行——`mergeHookOutputs()` 已正确把 `continue:false` 折叠到 `MergedHookOutcome.stop`，bridge 却忽略 `merged.stop`（源码 `TODO(hook-continue-false)`），hook 的「审批拒绝」语义失效，比没记录更危险（以为拦住了其实没拦）。
- 解决办法: 按作者补丁方向修复：`Agent.cancel({kind:'hook'})` + shared `createHookHaltController()` 统一两个 bridge 对 merged.stop 的消费语义，让 hook 返回值真正作用于执行管线而不是只落审计日志（附失败回归测试）。

## #1504 [Bug] RATE_LIMIT retries use sub-second backoff and terminate the autonomous agent run after retry exhaustion
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1504
- 分类: general
- 问题: RATE_LIMIT 重试用亚秒通用退避等于没退避：默认 `maxRetries: 2`、`initialDelayMs: 500`、`maxDelayMs: 10000`、`retryableCodes = ['EMPTY_RESPONSE','RATE_LIMIT','SERVER','TIMEOUT','TRANSPORT']`，429 与传输/服务错误同用 [500ms, 1s] 退避；`Retry-After` 仅在 DeepSeek 直连适配器解析，pi-ai 路径拿不到 header，`providerRetryAfterMs` 恒为空；且 provider `Retry-After` 超过 `maxDelayMs` 时 normal 模式直接 `return next()` 放弃，重试耗尽后以终态 turn/end error 终止整个自主运行。
- 解决办法: 修复方向：给 `RATE_LIMIT` 单独按 code 配置更长冷却；放开 `>maxDelayMs` 对限流场景的硬性放弃，改用 `maxRetries` / 总时间预算封顶。真实限流窗口恢复行为需真实端点观察 llm/retry 与 turn/end 会话事件序列验证。

## #739 [Bug] 思考模式下工具调用返回 400 INVALID_REQUEST — reasoning_content 未回传
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/739
- 分类: general
- 问题: 思考模式（reasoningEffort=high/max）下工具调用返回 400 INVALID_REQUEST。根因：`serializeAssistant` 中 `toolCalls.length > 0 && reasoning.length > 0` 在工具调用轮把空 reasoning 字段省掉，违反 DeepSeek 推理协议（工具调用轮必须携带 reasoning_content，哪怕是空占位）。仅自定义 provider 走 llm-deepseek 序列化路径触发，官方适配器不触发，属 bug 而非设定。
- 解决办法: 该修复已在当前 upstream 代码中落地（packages/llm/llm-deepseek/src/serialize.ts 的 reasoning_content passback：仅在带 tool_calls 的 assistant 轮写回 `reasoning_content`，tests/serialize.spec.ts L47-66 断言回归），重建/升级到最新版本后复测；若仍复现，检查出错请求 messages 数组里带 tool_calls 的 assistant 轮是否含 `reasoning_content`（注意 `reasoning.length > 0` 条件：某工具轮 reasoning 文本恰好为空串则不回传）。

## #917 [Bug Report] `dsh plugin remove` 失败后残留 `dsh.profile.bundles` 条目，profile 永久无法启动且官方提示的修复命令无效
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/917
- 分类: general
- 问题: `dsh plugin remove` 失败后残留 `dsh.profile.bundles` 条目导致 profile 永久无法启动；同类触发：profile 引用的插件包存在但入口产物 `lib/index.js` 缺失/不完整（部分安装、更新中断、本地构建被打断），boot 硬失败且报错无恢复指引（Cannot find module '...\profiles\node_modules\@deepseek-ai\...\lib\index.js'）。
- 解决办法: 恢复路径：恢复/重建缺失产物即可（重装该插件 `dsh plugin install <name>` 或重新构建 lib/index.js），不需要改 manifest；可用 dsh-doctor（`npx --yes github:boyin111-1/dsh-doctor`）检测 manifest 级症状。同族根因是 `reconcilePlugins`（apps/cli/src/plugin.ts）盲改 manifest 状态不校验结果树，修复方向：写入时校验、boot 时降级、离线诊断。

## #880 [Bug Report] profile 中单个无法解析的插件条目导致 `dsh web` 整体启动失败：fail-fast 无跳过机制，错误信息不指明声明文件与修复路径
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/880
- 分类: general
- 问题: profile 中单个无法解析的插件条目（如已删除/改名包的悬空引用）使整棵 plugin tree 加载失败，报 opaque AggregateError，不指明声明文件与修复路径，`--dump-config` 还通过造成假阳性。
- 解决办法: ① 现成离线检查器：dsh-doctor（`npx --yes github:boyin111-1/dsh-doctor`）扫描 profiles 的悬空引用、坏 `file:` 链接、重复 id、双 @deepseek-ai 实例；② boot-time 诊断补丁（packages/boot/app-boot，fork: `boyin111-1/deepseek-harness` 分支 `feat/boot-dangling-plugin-diagnostics`）：`plugin tree failed to load` 时解析 insert 引用的插件并追加失败名 + 修复提示。同族根因：loader 解析无校验、无降级（见 #1197）。

## #1505 🐛 Bug: 消息中的美元符号（$）被误渲染为数学公式，导致文字样式错乱
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1505
- 分类: general
- 问题: 渲染层把单个美元符号 `$` 当 KaTeX 数学公式定界符，讨论价格等含 `$` 的内容时文字样式错乱，影响面广。
- 解决办法: 临时 workaround：在表示金钱等场景用反斜杠转义美元符号（`\$`）；根因在渲染层（单 `$` 被当 LaTeX 分隔符），待官方修复。

## #260 [P1 Bug] subprocess spill I/O 失败会直接终止整个 Harness 进程
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/260
- 分类: general
- 问题: subprocess 输出 spill I/O 失败会以未捕获异常逃出 stream 回调直接终止整个进程。真实触发：Windows 存储感知在登录后自动清理 `%TEMP%`，删掉 dsh 进程持有的 `%TEMP%\dsh-subprocess-XXXXXX\` spill 目录，之后任意长输出任务首次触发 spill 即 openSync ENOENT 崩溃（macOS/Node 26 上 ENOTDIR 复现同样存在）。
- 解决办法: ① 完整候选补丁（akslcw）：`OutputCollector.spillAll()` 把惰性打开、既有 chunk 补写、逐 chunk 追加包进 try，任何故障复用 `discardSpill()`（best-effort 关 fd、unlink 不完整文件、对该流永久停用 spill，内存尾部继续收集）；`push()` 不再抛出 spill 故障、失败路径绝不公布 spillPath；`spawnSubprocess` 改用 `refreshPrivateSpillDir()`，缓存目录不存在时为下一次 spawn 重新 `mkdtemp` 全新随机目录。② 本地规避（治标）：设置 → 系统 → 存储 → 存储感知，关闭「删除我的应用未使用的临时文件」。

## #1479 两个不同插件拥有同一个id，导致dsh web启动错误
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1479
- 分类: general
- 问题: 两个不同插件拥有同一个 id，后装的覆盖先装的导致 loader 冲突，dsh web 启动报错（与 #1404/#1197 同根因：插件状态 reconcile 路径合并不校验 id 冲突）。
- 解决办法: 临时方案（IntecL）：禁掉其中一个插件的组件（如第一个仓库的 pet 组件），修改另一插件的 id 字段后重新安装；排查：卸载其中一个插件即可，或安装前跑 check-dsh-profile.mjs 预检 id 冲突。

## #1449 bug 任何会话只要遇到截断在 emoji 中间的工具结果，就会永久 400 无法继续
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1449
- 分类: general
- 问题: 工具结果截断在 emoji 中间产生孤立 UTF-16 代理项，`flattenText`（packages/llm/llm-deepseek/src/serialize.ts:56-61，`.filter(text).map(block => block.text).join('')`）无清洗原样透传；工具结果一旦落会话日志，每次 resume 重放该消息都 400，会话永久中毒。
- 解决办法: 已准备经过验证的补丁（duduking19，commit 213de283594a0b96c9fd54a1394538624bd191fd，分支 codex/fix-deepseek-malformed-utf16）：相邻文本块 join 后调用 `String.prototype.toWellFormed()`——合法代理对（两半恰好跨相邻块）保留，孤立高位/低位代理变 U+FFFD；仅在 DeepSeek wire 表示层修复，旧会话日志无需重写即可恢复可发送，不改变会话格式（DeepSeek serializer 测试 29 通过、覆盖率 100%）。另建议在截断/落盘边界丢弃或替换残留代理项作 defense-in-depth。

## #871 有bug, 还是说文档描述不准确? 添加tui plugin失败了
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/871
- 分类: general
- 问题: 按文档执行添加 tui plugin 失败，报 `git ls-remote` 404——`github:deepseek-harness/turtle-ui` 仓库不存在（官方 org 下没有该仓库），插件源解析不到。
- 解决办法: 确认实际仓库地址：该插件是作者个人仓库 https://github.com/turtle1999/turtle-ui（原引用仓库是未开私仓）；改用 `dsh plugin add github:作者名/仓库名` 格式，或换 npm 包名/本地路径安装；也可 `npm search turtle-ui dsh` 在 npm 上搜同名包。

## #1452 BUG: 同一 DSH_HOME 下多进程并发写同一会话日志，导致 seq 重复、整段历史无法加载
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1452
- 分类: general
- 问题: 同一 DSH_HOME 下多进程（Web 后端 + 桌面壳同开同一会话）并发写同一会话日志，seq 重复、整段历史无法加载。根因：`seq = log.length` 是进程内契约，跨进程无锁——`appendLines` 就是 `open(path, 'a')` + write + fsync，O_APPEND 只保证单次 write 不撕裂、不保证 seq 不重叠；zstd 多帧路径（encodeEventBatch）同样受影响；`SessionLogScanner` fail-loud 拒绝加载。
- 解决办法: 修复方向：持久化层加每 id 的 append 水位 + 跨进程互斥（排他锁文件把 read+append 包起来，或依赖 OS 级 flock/LockFile、原子 CAS last-seq）——纯「先读后写」不加锁挡不住 TOCTOU 竞态；或加载时检测 seq 非单调/重复并 loud fail（`SESSION_FORMAT_VERSION = 0`，pre-release 无兼容负担）。文档层面建议明确「同一 DSH_HOME 同一时刻只允许一个写者进程」。与 #1333 同根因。

## #636 第三方模型设置思考强度报错
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/636
- 分类: general
- 问题: 第三方 OpenAI 兼容端点设置思考强度报 400——声明 `reasoningEfforts` 后模型被视为推理模型，system prompt 以 developer role 发送，而第三方端点（positec 等）只认 system。
- 解决办法: ① 临时方案：去掉模型条目的 `reasoningEfforts`（或设 false），代价是思考强度不可用；② 改用 OpenCode 官方网关（opencode.ai 的 OpenCode Zen/Go），兼容 developer role 和 reasoning_effort 参数，配置示例：
  ```yaml
  llm-pi-ai:
    providers:
      opencode-go:
        displayName: OpenCode Go
        apiKeyEnv: OCG_API_KEY      # 环境变量里配 opencode.ai 的 API key
  agent-default-model:
    provider: opencode-go
    model: deepseek-v4-flash
    reasoningEffort: max
  ```

## #1407 MCP server launched via npx crashes repeatedly in dsh on Windows (no TTY): node.exe error popup + "fetch failed"
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1407
- 分类: general
- 问题: Windows 无 TTY 环境下经 npx 拉起的 MCP stdio server 反复崩溃（node.exe error popup + fetch failed）——npx 子进程的 stdio 握手在无 TTY 环境不稳定。
- 解决办法: 本地预装 server 并用 node 直接启动，绕过 npx（已验证有效）：`npm install -g @modelcontextprotocol/server-github@2025.4.8`，配置 `command: D:\Program Files\nodejs\node.exe`、`args: [<npm-global>/@modelcontextprotocol/server-github/dist/index.js]`，`mcp__github__*` 工具即稳定；临时可在 cordis.patch.yml 设 `disabled: true` 停用该 server 止损；`@playwright/mcp` 建议固定版本而非 `@latest`。

## #71 dsh prints `failed to load .env: EISDIR` when a directory named `.env` exists in the working directory
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/71
- 分类: general
- 问题: 工作目录存在名为 `.env` 的目录时，dsh 打印 `failed to load .env: EISDIR`——loader 有两处独立的 .env 读取，都未先检查路径是否为常规文件，读到目录就报 EISDIR。
- 解决办法: 已准备最小补丁（commit b15c8a3，基于 47f9438）：缺失路径与非常规路径静默跳过，常规文件的读取失败保留原有 warning 行为；分层优先级与 bootstrap-only 校验保持不变（聚焦测试 52/52 通过，TypeScript/Oxlint/doc-sync 28/28 通过）。

## #1405 unknown tool "" / 会话历史加载失败:流式 tool_calls 空 delta 覆盖了首块 id/name
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1405
- 分类: general
- 问题: SSE 流式分块对 block.name/callId 覆盖赋值，空 delta 把首块 id/name 抹空，产生 unknown tool ""，会话历史加载失败（#725 同族）。
- 解决办法: 官方修复前 workaround：降级非流式 / 及时中止重试，避免 SSE 分块覆盖 block.name/callId。

## #1376 创造模式给dsh编写插件失败后所有对话都失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1376
- 分类: general
- 问题: 创造模式给 dsh 编写插件失败后所有对话都失败——插件加载异常可能让 agent 管线初始化失败，「坏插件污染会话」。
- 解决办法: 排查：① 先停用刚写的插件（在 cordis.patch.yml 移除对应 insert 条目）确认会话恢复；② 插件逻辑抽成纯函数先单测再挂载。

## #1377 [Bug] plugin install reports success but silently disables an unresolved profile bundle
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1377
- 分类: general
- 问题: `plugin install` 报告成功却静默禁用无法解析的 profile bundle。机制：`resolveBundleDir`（packages/boot/app-boot/src/profile.ts:344-355）找不到包时抛错，`exportsPatch`（apps/cli/src/plugin.ts:52-62）吞掉异常返回 false，`reconcilePlugins`（plugin.ts:83-90）算出 `stillBundle = false` 把包从 `dsh.profile.bundles` 静默 splice，dependencies 却保留，pnpm 退出码 0（"Already up to date"）。
- 解决办法: 排查：install 后核对 pnpm-lock.yaml 是否含该包 + 看插件树是否 active；两类静默失败：包缺 dsh bundle 清单（只当普通依赖装上、永远不激活、无报错）和 pnpm 状态不一致（package.json 声明了但 lock/node_modules 缺，下次 install 静默清理）。修复方向：reconcile 前校验结果树（同 #1496 guardrails 族）。

## #1244 【Bug】达到最大输出长度时会话被永久写坏：后续每轮都报 invalid pi-ai replay state: block count does not match assistant content
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1244
- 分类: general
- 问题: 达到最大输出长度（stopReason: length）时会话被永久写坏。根因：finish 时 `toPiReplayState(event.message)` 把当时的完整 message（含正在发射的半截 tool-call 块，4 blocks）写进 replayState，而持久化的 assistant content 只留下已完成的 2 blocks——两边不是同一快照，下次 replay 在 `replayedAssistant()`（llm-pi-ai/src/replay.ts:164）校验 block count 不匹配就抛 invalidReplay，会话永久不可用。
- 解决办法: 修复方向：① 写入端对齐——finish 生成 replayState 前先与 content 对齐，content 丢弃的半截 tool-call 块 replayState 也丢弃；② 校验端降级（更重要）——`replayedAssistant()` 发现 block count 不匹配时忽略 replayState 重建 content（退回无 replay 的完整 content），replayState 只是校验增强，坏了不应让持久化 content 一起报废。修触顶处理（自动继续 + 截断时丢弃半截块）可同时解决 #1116（触顶卡住）。

## #120 [Bug] 主机访问远程笔记本 localhost dsh web，主机浏览器点选择工作区，笔记本弹窗（主机无）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/120
- 分类: general
- 问题: 主机浏览器访问远程笔记本的 dsh web 时，点「选择工作区」默认调用宿主机（笔记本）的 OS 原生文件夹选择框，弹窗出现在笔记本端而非主机浏览器。
- 解决办法: 使用社区 SSH 插件 dsh-remote-ssh（https://github.com/Yan-Zero/dsh-remote-ssh）：换成纯 Web 端的目录选择组件，工作区可直接挂载在远程机器，不会在远端触发原生弹窗。

## #468 [Bug Report] danger-full-access 下模型重试带 `sandbox_permissions` 的调用被"not strictly wider"拒绝——升级面不随当前模式裁剪，错误文案被误读为权限系统失效
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/468
- 分类: general
- 问题: danger-full-access 会话下模型仍生成带 `sandbox_permissions`/`justification` 的工具参数，被 `sandbox escalation to "workspace-write" is not strictly wider than this call's current "danger-full-access" mode` 或 `invalid justification: expected a non-empty sentence` 拒绝——Full access 实际生效，是模型沿用了窄权限会话的升级参数，工具层把当前已是最宽模式的请求误判为非法升级。
- 解决办法: ① 安装兼容 shim 插件 dsh-sandbox-schema-shim（https://github.com/xiaohj233/dsh-compat-shims/tree/main/packages/sandbox-schema-shim）：会话已是 danger-full-access 时从模型侧 `pwsh`/`bash`/`edit`/`write` 工具 schema 中移除 `sandbox_permissions` 和 `justification`，阻止模型生成冗余升级参数，不改动实际沙箱权限、审批策略与执行路径；② 或本地热修复：请求模式等于当前 standing policy 时跳过升级参数校验和审批（MisonL/luochenw 已在 tool-bash 验证，87 tests passed）。

## #1201 BUG: 会话已是 danger-full-access 时，模型仍反复触发 `sandbox escalation to "..." is not strictly wider` 错误
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1201
- 分类: general
- 问题: 会话已是 danger-full-access（快照已明确告知模型不要请求升级），模型仍在每次 write/edit 上附加 `sandbox_permissions` + `justification` 被拒后原地打转——报错只解释「为什么拒绝」、没给「下次怎么不触发」的可执行修正指令。
- 解决办法: ① 本地修复 commit 36f2d61（https://github.com/lyd123qw2008/deepseek-harness/commit/36f2d61fcb0daa15d094a837a581424ff4f5e1c1）：bash/pwsh/fs consumer 取得 standing policy 后识别「已被已知 effective mode 覆盖的已知 target」，该 metadata 作 no-op——不再校验空 justification、不产生 approval，未知 mode/真正变宽的 target 仍走严格校验；② 建议 fail-closed 拒绝信息附加行为修正指令（如「本会话已是 danger-full-access，后续调用请勿携带 sandbox_permissions 字段」）；③ 注意 gpt 系列 toolcall 会输出全部顶级 JSON key，无法省略某个 key，因此 schema 层裁剪（#468 shim 方案）更治本。

## #1333 seq 序号重复导致对话加载失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1333
- 分类: general
- 问题: 会话日志出现 seq 回退（147517→147513）导致对话加载失败。根因：`seq = log.length`（packages/core/session/src/index.ts:629）是进程内内存日志长度的索引而非持久化计数器，跨进程并发写同一日志时两个进程从相同 seed 算出相同 seq 区间各自 append，O_APPEND 不保证 seq 不重叠（`interruptedTurnClosers` 只向后延伸、非来源）；单进程场景则可能是 torn-tail 修复把已写完整但未计入的尾部裁掉。
- 解决办法: 修复方向（feature request 素材）：持久化层加每 id 的 append 水位 + 跨进程互斥（锁文件/原子 CAS last-seq），或至少在加载时检测 seq 非单调/重复并 loud fail（`SESSION_FORMAT_VERSION = 0`，pre-release 改格式无兼容负担），不让损坏静默进入会话。与 #1452 同根因（跨进程并发写入）。

## #1323 [Bug Report] 信任围栏误拒绝：Chrome 对回环地址剥离 Origin 端口，`isTrustedApiRequest` 按含端口的 host 精确比较导致 403
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1323
- 分类: general
- 问题: Chrome 访问 `http://127.0.0.1:3080` 时请求的 `Origin` 头端口被剥离（`http://127.0.0.1`），信任围栏 `isTrustedApiRequest` 用 `new URL(origin).host === hostUrl.host` 精确比较含端口的 host，fail-closed 误拒了真实同源请求（403）。
- 解决办法: 修复方向（#1119 已给完整修复）：① 归一化比较（治本）——比较前把 host 归一化，回环地址（127.0.0.1/localhost）剥端口后再比或统一按 hostname 比；② 非回环地址保持严格比较（防 CSRF），回环地址放宽——风险模型决定比较严格度。

## #1236 【bug】file changed since it was read 的硬性拒绝可被截断读取+重写绕过，我的编辑被覆盖
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1236
- 分类: general
- 问题: `FS_STALE_VERSION` 硬性拒绝可被「截断读取 + 重写」绕过：read 工具部分读取（limit/offset）时无条件 `ctx.emit("fs/observed", ...)`（tool-fs L432-435 不区分完整/部分读取），把观察版本刷新为文件最新版，后续 `replaceIfVersion` 的 CAS write 以最新版本通过，整体覆盖外部（Typora 等）修改。事故序列：write 触发 FS_STALE_VERSION → read limit 10 刷新观察 → write CAS 通过覆盖。
- 解决办法: 方案 A（推荐）：read 在 limit 截断（`window.lines.length < window.totalLines`）或 `input.offset > 1`（非从头）时不发 `fs/observed`（或发 partial 标记观察）——观察保持旧值，write 仍 `FS_STALE_VERSION`，无旧观察则 `createIfAbsent` 使已存在文件被 `FS_NOT_OBSERVED` 拒绝，改动一行、语义清晰；方案 B：`fs/observed` 携带 offset/limit 范围，`writeIntent` 对 partial 观察拒绝（要求完整 read）；方案 C：仅完整读取（limit ≥ totalLines 且 offset=1）才更新观察版本。另需一并修「无条件 write（不带 expected）绕过 guard」的独立缺口。

## #1318 会话agent制作的插件保存在内存里，重启后丢失
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1318
- 分类: general
- 问题: 会话里 agent 通过 cordis 工具动态创建的插件只存在于当前进程的 ctx 中（Cordis 插件挂载是进程级 process-local 副作用），代码里没有自动写盘路径，重启后挂载状态丢失。
- 解决办法: 落盘 + 注册三选一（跨重启存活的挂载点都是「写盘 + 启动时从磁盘加载」的组合）：① Profile 插件 bundle——把插件源码写到磁盘后 `dsh plugin --profile <name> add <路径或包名>`（$DSH_HOME/profiles/<name>/，每次启动自动加载）；② 用户 patch 层——在 `$DSH_HOME/cordis.patch.yml` 或 profile 级 `profiles/<name>/cordis.patch.yml` 用 `insert` 加条目（watchUserPatches 监听，修改即热重载）；③ Agent preset——放 `~/.dsh/.agent-presets/<name>/agent.cordis.yml`。会话内热挂载仅内存态，要持久必须先落盘再注册。

## #1119 兼容回环地址 Origin 丢失端口导致 API 403
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1119
- 分类: general
- 问题: Chrome 访问 `http://127.0.0.1:3080` 时请求的 `Origin` 头端口被剥离（`http://127.0.0.1`），信任围栏 `isTrustedApiRequest` 用 `new URL(origin).host === hostUrl.host` 精确比较含端口的 host（"127.0.0.1" 对比 "127.0.0.1:3080"）导致 API 403。
- 解决办法: 根因已定位确认，完整源码定位与修复方案见 #1323（归一化比较：回环地址剥端口或统一按 hostname 比较，非回环地址保持严格比较）。

## #401 [Bug] Windows 下，工作区连接后新增的子目录无法写入
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/401
- 分类: general
- 问题: Windows 下工作区连接后外部新增/移入的子目录无法写入（workspace-write 访问拒绝，非 0x00 截断/ENOENT，路径是纯英文 `D:\harness`）；agent 自己创建的子目录可写，外部创建后移入的子目录被拒。
- 解决办法: 完整根因报告见 #423：`grantWrite` 的 exact-ACE skip 使 workspace capability ACE 一次性生效，之后外部创建/移入的子目录（Windows 移动保留源 DACL）永远不会被补授；修复建议：provision 时增量补授。临时排查：确认工作区路径纯英文、检查 sandbox/权限配置是否为规则拦截。

## #40 会话归档后无法查看已归档的会话,并进行恢复.
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/40
- 分类: general
- 问题: 会话归档后从所有视图消失（`sessionVisible()` 把 `archivedSessionIds` 中的会话从分组树/平铺列表/搜索全部排除，UI 写死「全隐藏」）；当前版本没有 unarchive API，也没有任何取消归档入口，误归档后无法恢复。
- 解决办法: ① 安装社区插件 dsh-archived-sessions（https://github.com/smackgg/dsh-archived-sessions）实现已归档会话的查看/恢复；② 手动恢复：停掉 `dsh web` 后编辑 `~/.dsh/storages/workspace.json`，把会话 id 从 `archivedSessionIds` 数组移除（会话日志本身未删除，`~/.dsh/sessions/<workspace-slug>/<session-id>/session.jsonl.zstd` 仍在，数据安全）。

<!-- 来源: part-05.md（30 条） -->
## #535 [BUG] npx @deepseek-ai/dsh web 报错
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/535
- 分类: general
- 问题: 运行 `npx @deepseek-ai/dsh web` 报错，与 sharp、node-pty 等原生模块在 Windows 上安装失败/下载不完整有关。
- 解决办法: ① 清理 npx 缓存后重试：`rm -rf ~/.npm/_npx` 再 `npx @deepseek-ai/dsh web`（缓存内 sharp 等下载不完整所致）；② 更新 Node.js 到最新版并清理 npx 缓存；③ 若用 pnpm 全局安装 dsh 后报类似错误，改用 npm 全局安装（dsh 是动态裸 import，加载不到 pnpm 隔离安装的包）。

## #1203 [Bug] Windows 下 taskkill 被拒绝时，工具超时/取消无法真正杀掉子进程——工具调用会一直挂起到命令自然结束
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1203
- 分类: general
- 问题: Windows 受限账户下 taskkill 因 Access denied 失败时，`taskkillProcessTree` 丢弃退出状态（spawn.ts:276 注释明确"outcome deliberately unchecked"），子进程残留，工具超时/取消后调用仍挂起直到命令自然结束。
- 解决办法: 源码修复方向——区分两类失败：status 128（进程已消失）保持静默，Access denied（进程还在）走 fallback `process.kill(pid, 'SIGKILL')`；注意 taskkill `/T` 是杀整棵树而 process.kill 只杀单个 PID，更稳的 fallback 是先枚举子进程逐个杀（wmic/powershell Get-CimInstance），或接受"至少杀掉直接子进程"的部分清理。

## #530 [bug] `WebSocket error` is classified as `PI_AI_ERROR`, bypassing retries
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/530
- 分类: general
- 问题: `WebSocket error` 被 DSH 记为 `PI_AI_ERROR`，不进入 provider 的有界重试；Responses/Codex Gateway 的 `Our servers are currently overloaded. Please try again later.` 也走同一误分类。
- 解决办法: 修复建议——不要继续扩大英文短语表作为主路径；pi-ai 0.82.1 在构造 `AssistantMessage` 前把 HTTP status 与 SSE `error`/`response.failed` 的 machine code（如 `server_error`、`rate_limit_exceeded`）压成了 `errorMessage`，更稳的 seam 是保留可选 `errorCode`/`errorStatus`，按 `code -> status -> 仅 legacy fallback 文本` 分类，使 `server_error` 能稳定进入 `SERVER` 重试，不受提示文案变化影响。完整说明见 https://github.com/deepseek-ai/deepseek-harness/discussions/1215 。

## #1106 Failed to load plugins web boot问题
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1106
- 分类: general
- 问题: 安装插件中途失败后 `dsh web` 启动即崩，报 `pending (waiting for service: xxx)`。
- 解决办法: 本地恢复路径（不用重装）——① 先看启动日志确认是哪个插件 pending；② 插件声明在 profile 目录（`~/.dsh/profiles/<profile>/`），由 package.json 的 `dsh.profile.bundles`、`cordis.patch.yml`、启动 `--patch` overlay 叠加构成，备份后编辑 `cordis.patch.yml` 用 id-targeted 的 disable 条目禁用出问题插件（而非删 bundle）；③ 运行 `pnpm dsh plugin --profile <profile> ls` 触发 reconcile（reconcilePlugins 自动重组依赖，标记缺失/损坏插件）；④ 不确定时用全新 profile 最小启动 `pnpm dsh web --profile <new-profile>` 二分定位。

## #1074 Windows: folder picker crash on Add workspace + headless profile segfault
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1074
- 分类: general
- 问题: Windows 上「添加工作区」时目录选择器报 `win32 folder dialog worker exited before reporting a result`；headless profile（exit 139）及 web profile 实际调用模型时 dsh 进程 SIGSEGV。
- 解决办法: 第二台机器复现并插桩后定位：并非原生崩溃而是 IPC 消息顺序竞态——worker 正常发 `{kind:'showing'}`/`{kind:'done'}` 并以 code 0 退出，但 driver 在 `exit` 事件上 settle（`worker.on('exit', ...)` 直接 reject），Windows 上 exit 常在 IPC 消息送达前触发，done 消息晚 ~1ms 到达被 settled 守卫吞掉。已验证修复：把失败上报改到 `close` 事件（Node 只保证 in-flight IPC 消息在 close 前送达），busy 事件循环下不再丢 done。另有 Windows 上任意模型调用即 SIGSEGV（koffi/worker-thread 原生层）的报告，建议抓 crash minidump 或在调试器下确认。

## #860 [Bug Report] 欢迎弹窗（内测声明）在 settings 写入被拒时把用户永久锁死：无法关闭、只能无限重试"暂时无法保存确认状态，请重试"
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/860
- 分类: general
- 问题: 点「继续」报「暂时无法保存确认状态，请重试」且弹窗无法关闭。除信任围栏 403 外，第二个根因是宿主环境注入的 safe-delete shim（`NODE_OPTIONS=--require ".../genie-safe-delete.cjs"`）拦截 `fs.rm`，使 `withFileLock` 清理 `settings.yaml.lock` 失败，`settings.mutate` 返回 `settings-rejected`（实际 settings.yaml 已写入成功）。
- 解决办法: 绕过——启动 dsh 前清空环境变量：`NODE_OPTIONS= dsh web`（PowerShell：`$env:NODE_OPTIONS=""; dsh web`），清除后 `settings.mutate` 返回 `ok:true`、`~/.dsh` 下不再留 .lock；维护者建议：`withFileLock` 的 finally 里 `rm(lockPath)` 失败不应让整个 mutation 判失败（原子写已提交，锁清理失败顶多 warn）。

## #885 [Bug Report] llm-deepseek SSE 装配用 `!== void 0` 判空：空字符串 delta 覆盖首块 tool_calls id/name，工具调用整体崩溃为 `unknown tool ""`
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/885
- 分类: general
- 问题: llm-deepseek SSE 装配用 `!== void 0` 判空，DeepSeek-V4-Pro 下空字符串 delta 覆盖首块 tool_calls 的 id/name，工具调用整体崩溃为 `unknown tool ""`（同一 tool schema/prompt 在 V4-Flash 下正常）。
- 解决办法: 采用方案 A 的最小两文件改动：translator 只在非空字符串时更新 `id` 和 `name`，保留开块 delta 值，并新增回归测试（有效开块身份后接空字符串 continuation 占位符）；实现见 https://github.com/Gelly52/deepseek-harness/compare/master...develop/fix-empty-stream-tool-identity （31 个聚焦测试通过，translate.ts 100% 精确源码覆盖）。

## #1100 [Bug]subagent 无法切换模型——workflow 的 `model` 覆盖被父 agent 模型覆盖
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1100
- 分类: general
- 问题: workflow 里 `agent(prompt, { model: "deepseek-v4-flash" })` 显式指定 flash，实际所有 LLM 调用都是父/默认模型（pro），subagent 显式指定的模型不生效。
- 解决办法: 已定位根因——模型选择层（`selectionFor`）完全忽略 `AgentOptions.model`；完整源码定位与修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/1105 。

## #1043 单个会话日志损坏时 session.list 整体 500,Web 侧边栏全部会话消失
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1043
- 分类: general
- 问题: 一个会话日志物理格式损坏就让 `session.list` 整体返回 500，Web 侧边栏所有会话消失（数据未丢，workspace.list 正常，错误仅存在于浏览器 console）。
- 解决办法: 已定位根因——列表聚合的单会话异常未隔离：`listArtifacts` 遍历会话时调用 `readFirstZstdLine`（内部 `assertZstdH...`）未做单会话隔离；完整源码定位与修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/1047 。

## #580 [bug] Win32 原生目录选择器在 U+XX00（如「开」）处截断 UTF-16 路径 — 附可 cherry-pick 修复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/580
- 分类: general
- 问题: `readUtf16` 用 `bytes[end] !== 0` 逐字节扫 UTF-16LE，把 U+XX00（如「开」U+5F00，UTF-16LE 编码 `00 5F`，低字节恰为 0x00）误判为 NUL 终止符，路径在字符处截断。
- 解决办法: 修复改为双字节都为 0 才停——`end` 只落在码元边界、U+0000 是唯一双字节皆 0 的码元，不会欠终止也不会过终止；用假 COM 缓冲含 U+5F00 的合成 UTF-16LE 做回归测试（不依赖 Windows runner）；commit `e1d6265cb9`（分支 `fix/win32-utf16-nul-truncation`）。

## #584 [bug] scrubbedParentEnv 子串误伤 KEYBOARD/MONKEY 等合法环境变量 — 附可 cherry-pick 修复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/584
- 分类: general
- 问题: 旧正则 `/KEY|PASSWORD|SECRET|TOKEN/i` 是子串匹配，KEYBOARD/MONKEY/SECRETARY/HOTKEY 等合法变量在所有 `scrubbedParentEnv()` spawn 路径（bash、MCP stdio、E2B、subagent）被误剥。
- 解决办法: 改为「任一以 _ 分隔的段是 KEY/PASSWORD/SECRET/TOKEN（可带尾部 S）就剥」，并把无分隔符拼接凭据名一并加入：`/(^|_)(KEY|PASSWORD|SECRET|TOKEN|APIKEY|PRIVATEKEY|SECRETKEY)S?(_|$)/i`。当前合同：剥 `DEEPSEEK_API_KEY`、`AWS_ACCESS_KEY_ID`、`SECRET_KEY_BASE`、`APIKEY`、`PRIVATEKEY`、`SECRETKEY`；留 `KEYBOARD`、`MONKEY`、`HOTKEY`、`SECRETARY`（连字符名如 AWS-SECRET-KEY 不在范围）。commit `3e50314816`（分支 `fix/subprocess-env-scrub-word-boundary`）。

## #583 [bug] defaultTimeoutMs: 0 使全部 hook fail-open，误配置应在加载时失败 — 附可 cherry-pick 修复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/583
- 分类: general
- 问题: `defaultTimeoutMs: 0` 能过插件 Config，bash executor 拒绝 `timeoutMs <= 0`，`runHook` 再把 executor reject 收成 `exitCode: undefined` 的非阻塞错误——hook 被跳过、工具照跑（fail-open）。默认值是 10 分钟，需显式写成 `0` 才触发。
- 解决办法: 在两个 bridge 的成功 parse 之后校验每条 hook 的 `timeout`/`timeoutSec`：必须为正整数（秒），否则加载失败；校验放在 parse 的 try/catch 外面，避免被收成「读配置失败 → 一个 hook 都不注册」的 fail-open。commit `47a28a3043`（分支 `fix/hook-timeout-misconfig-fails-loud`）。

## #1030 大佬求教，安装不上了
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1030
- 分类: general
- 问题: `npx @deepseek-ai/dsh web` 在干净环境下启动即崩：`ERR_MODULE_NOT_FOUND: Cannot find package '@deepseek-ai/cordis-plugin-group' imported from .../dsh-app-boot/lib/index.js`。
- 解决办法: 已定位根因（@deepseek-ai/cordis-plugin-group 包缺失导致启动即崩）；也可下载仓库按仓库内第二种方式安装；完整源码定位与修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/1032 。

## #514 [bug]标题:浏览器端 crypto.randomUUID() 在局域网 HTTP 访问下崩溃(非安全上下文),页面无法使用
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/514
- 分类: general
- 问题: 局域网明文 HTTP（非安全上下文）下 `crypto.randomUUID` 不可用，browse 选择器「新建文件夹」等需要合成 message 的流程崩溃；服务端 0.0.0.0 绑定、socat 转发、nginx 中转都会触发，属纯客户端 secure-context 问题。
- 解决办法: 修复——`packages/llm/llm/src/message.ts` 的 `createMessage()` 新增 `randomUuid()` helper：优先 `crypto.randomUUID`，不存在时用 `crypto.getRandomValues` 生成 UUID v4（保留 RFC 4122 version/variant bits，不退化到 `Math.random()`）；分支 `fix/randomuuid-insecure-context`（commit `581e3fd`，实测局域网明文 HTTP 下「新建文件夹」流程恢复正常）；另有 `ui-conversation` 的 `browserDraftAttachment()`（service.ts:65）同样裸调用 randomUUID，需一并处理。

## #902 [Bug Report] 运行中热重载 cordis.patch.yml 插入 MCP 插件后，新建会话/选择工作区失败（界面闪回未选择状态）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/902
- 分类: general
- 问题: 运行中热重载 cordis.patch.yml 插入 MCP 插件后新建会话失败，API 返回 `agent-preset-invalid`（"Host Cordis inspect provider "Service" is already registered"），GUI 表现为「新增会话 → 选择工作区 → 闪回未选择状态」；运行中直接改 agent preset 文件保存也可 100% 复现，重启 dsh 后恢复。
- 解决办法: 根因——`ensureStanding()` 在 preset stamp（mtime+size）变化时只删 standing map 指针、不 dispose 旧代际，旧代际在进程级全局 cordisInspect 注册表（inspect-registry.ts）注册的 Host inspect provider（Service/Event/Builtin/Tool）残留，新代际挂载时 `register()` 对同 id 直接抛错。最小修复（已本地验证）：`cordisInspect.register()` 容忍「同 manifest 的重复注册」——已存在且 manifest 相同则返回 no-op disposer（共享首次注册），真正不同的 manifest 仍抛错。

## #939 [Bug] ModelSelect skips the first menu item on the initial ArrowDown
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/939
- 分类: general
- 问题: 模型选择下拉菜单初次按 ArrowDown 时跳过第一项（焦点落在第二项 Reasoning effort 而非 Model），属根菜单键盘导航 off-by-one。
- 解决办法: cherry-pick 修复 commit `8098d1f3b543c774d9d947c7d16c5a339b1384bc`（分支 `fix/modelselect-initial-arrowdown`）：把根菜单项外的焦点视为进入态——ArrowDown 进入第一项、ArrowUp 进入最后一项，已有项聚焦后的环绕行为不变；附确定性组件回归（两个进入方向）与 assembled web app 浏览器测试，不改模型选择、持久化设置、传输或 provider 行为。

## #582 [bug] Claude hook matcher 大小写敏感，Bash 选不中 bash，安全 hook 静默失效 — 附可 cherry-pick 修复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/582
- 分类: general
- 问题: Claude Code 侧 hooks 常用 `Bash`/`Read`，DSH 注册的是 `bash`/`read`，字面量路径走 `split('|').includes(query)` 大小写对不上就 `continue`，从 Claude 迁移 hooks.json 时 PreToolUse 安全 hook 静默不开火。
- 解决办法: 字面量改成大小写不敏感的精确匹配（`Bash` 仍不匹配 `BashOutput`/`dash`），正则路径保持大小写敏感（`^Bash$` 语义不变）；已按此修复（分支 `fix/hook-matcher-claude-literal-case`）；注：`^Bash$` 正则 matcher 仍零命中、load 时「配置了却零命中」的诊断另行处理。

## #618 [bug] MCP list_changed 重同步撞上 namespace 抢占会清空上一世代工具 — 附可 cherry-pick 修复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/618
- 分类: general
- 问题: MCP `list_changed` 重同步时 syncTools 先 dispose 上一世代再注册新集合，若撞上外来的 `mcp__<serverName>__` namespace 抢占，部分新集合回滚并返回空 Map，会话中途活着的工具集被清空（与 fetch 阶段失败保留上一世代不对称）。
- 解决办法: 修复关键是把记住的定义写回**同一个** disposer map（原地恢复）——`registrationFailure: 'throw'` 路径下 `startConnection` 不接返回值，原地恢复才能让调用方持有的 disposer 仍指向活世代；restore 自身不会冲突（swap 同步、上一代名字刚释放）；初次同步仍保持全有或全无不变式。

## #581 [bug] ToolArgsError 不带工具名，code 模式下 run_code/bash 同名 description 死循环 — 附可 cherry-pick 修复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/581
- 分类: general
- 问题: `run_code` 与 `bash` 都把 `description` 标成 required，校验失败都报字节级相同的 `invalid arguments: missing required property "description"`，模型无法归因是外层还是内层调用，表现为归因失败后的低成功率重试直到 turn 上限。
- 解决办法: ToolArgsError 构造函数从 `(violations)` 改为 `(toolName, violations)`，message 加 `for ${toolName}` 消歧义；`code-mode.spec.ts` 在 `mode: 'both'` 下对照断言 `run_code` 与 `bash` 两条 message 不相等；commit `c3585f1252`（分支 `fix/tool-args-error-names-tool`）。构造函数签名变更对仓库外直接 new 的代码是源码破坏，rc 阶段可接受、发版 changelog 写一行。

## #945 Windows 文件夹对话框会把含「开」「一」等汉字的路径截断，导致已存在的目录无法添加为工作区
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/945
- 分类: general
- 问题: Windows 原生文件夹对话框返回的路径被静默截断——`readUtf16` 用 `bytes[end] !== 0` 逐 2 字节扫描 UTF-16LE，但只检查每个码元的低字节；「开」U+5F00 的 UTF-16LE 编码是 `00 5F`（低字节恰为 0x00）被误判为 NUL 结尾，其后所有字符被丢弃，含此类汉字的已存在目录无法添加为工作区。
- 解决办法: 与 #580 同根因：`readUtf16` 改为双字节均为 0 才视为终止（修复 commit `e1d6265cb9`，分支 `fix/win32-utf16-nul-truncation`）；完整源码定位与修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/953 。

## #159 BUG: `fs-sandbox` post-check pathname race 可绕过 `workspace-write` 文件边界
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/159
- 分类: general
- 问题: `writeFileAtomic()` 把 staging 目录建在目标目录内部，路径在 mkdir/open/rename 四次解析中可被换成指向 workspace 外的 symlink；默认 composition 同时给模型 tool-fs 与可 `run_in_background` 的受限 bash，攻击者可控时机，PoC 3/3 逃逸 `workspace-write` 边界（超出"只有 target path 不可信"的既定威胁模型）。
- 解决办法: dirfd 锚定修复（commit `0042e29f290324b4b93f11002d68e8dfc996c47a`，分支 `fix/fs-sandbox-anchored-mutation`）：包含检查通过后立即打开可写根（O_DIRECTORY|O_NOFOLLOW），随后对目标父路径每级 `mkdirat` + O_DIRECTORY|O_NOFOLLOW 绑定，组件被换成符号链接时 open 失败并以 `FS_SANDBOX_DENIED` 关闭；`writeFileAtomic` 暂存与发布全改走相对 dirfd 的 *at 系统调用（mkdirat/openat/renameat/linkat/unlinkat，经 koffi 绑定）；Windows 保留原路径名路径（残留竞态记录于 README「已知限制」）。另三条向量（pnpm hardlink 别名、项目 .env 设 TMPDIR 扩大可写根、.env 设 BROWSER 进入 Host execFile）不在该补丁范围，需分别跟踪。

## #204 dsh web fails after global pnpm install: loader cannot resolve ~88 plugin packages
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/204
- 分类: general
- 问题: pnpm 全局安装 dsh 后 `dsh web` 启动失败，loader 无法解析约 88 个插件包。
- 解决办法: ① 在仓库内手动安装缺失包：`pnpm -w i @deepseek-ai/cordis-plugin-timer`、`pnpm -w i @deepseek-ai/dsh-llm`、`pnpm -w i @deepseek-ai/dsh-session`（若从本仓库 git clone，这些包都在 `deepseek-harness\packages` workspaces 内，不应需要手动装）；② 清 npx 缓存（`npx clear-npx-cache`）并将 Node.js 升级到最新版。

## #913 Bug: dsh plugin remove can leave a stale dsh.profile.bundles entry that permanently breaks the profile
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/913
- 分类: general
- 问题: `dsh plugin remove` 在 pnpm 非零退出（如 git-hosted 源瞬时网络错误）时，manifest 已被写入「依赖已删」状态，但 reconcile 因 `exitCode === 0` 门控被跳过，`dsh.profile.bundles` 残留条目；此后该条目 `wasDependency` 恒为 false，删除分支永不执行，profile 被永久破坏。
- 解决办法: 已定位根因；完整源码定位与修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/917 。

## #216 bug: 前端界面在后端退出后没有任何提醒
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/216
- 分类: general
- 问题: 后端退出/被杀后 Web UI 全程没有任何可见反馈：不弹横幅、不显示「重连中」，界面看起来一切正常，只有浏览器控制台一行 `[web-runtime] connection lost, retry #N`。
- 解决办法: 已定位根因——客户端连接层在断线时确实发出了 `reconnecting` 状态事件、运行时也收到，但重连状态机与现成 UI 组件之间存在断线，状态未呈现到界面；完整源码定位与修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/916 。

## #420 Bug: corrupt session log "seq gap in committed region" — duplicated seqs when two dsh processes write the same session (interrupted-turn closers race live resume appends)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/420
- 分类: general
- 问题: 会话在长工具调用（如 `Start-Sleep -Seconds 120`）执行中被中断，另一进程的加载路径（如 Web GUI 打开该会话）提交 4 条合成 closers（interrupted-tool-result / step/end / turn/end(interrupted) / session/end-seed），120 秒后工具真正完成、live 会话用关闭前的 cursor 续接并重用相同 seq 追加真实结果，产生 `seq gap in committed region` 损坏。
- 解决办法: 合成 closers 可被精确识别（tool/result 的 message.id 前缀 `interrupted-tool-result-` + step/end + turn/end(interrupted) + session/end-seed），重复 seq 块在读取时完全可检测，reader-side repair 可行；规避触发：避免在另一进程的 turn 进行中打开同一会话（竞态窗口是「进程 A 会话存活时进程 B 对同一 id 跑 prepareCore/commitRepair」，GUI 打开另一进程 turn 中的会话即可触发）。

## #737 [Bug] Welcome notice (内测声明) modal cannot be dismissed: "暂时无法保存确认状态，请重试" persists after clicking Continue
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/737
- 分类: general
- 问题: 欢迎弹窗确认动作走特权 RPC `settings.mutate`（`ui-onboarding.welcomeNoticeVersion`），`settings.*` 系列被信任围栏钉死在 loopback + 同源（`PRIVILEGED_METHODS` 空信任列表）；浏览器上下文不满足围栏（iframe 嵌入、非 loopback 访问、代理/扩展改写 Origin/Host、`sec-fetch-site: cross-site`）时返回 403，且弹窗无任何逃生口（onClose 空函数、headless 无关闭钮、整个应用根 inert），用户被永久锁死只能无限重试。
- 解决办法: 根因与绕过见 #860——除信任围栏 403 外第二个根因是 safe-delete shim 拦截 fs.rm 使锁清理失败；绕过：启动 dsh 前清空 NODE_OPTIONS（`NODE_OPTIONS= dsh web` / PowerShell `$env:NODE_OPTIONS=""; dsh web`）；完整源码定位与修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/860 。

## #764 Bug: [macOS] dsh web 默认使用 127.0.0.1 时部分 Host API 返回 403，使用 localhost 正常
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/764
- 分类: general
- 问题: 浏览器里 127.0.0.1 与 localhost 是**不同的 origin**，Harness 的 trustedHosts 若只放行 localhost，用 127.0.0.1 访问时部分 Host API 返回 403（WSL 下同样）。
- 解决办法: 临时解决——浏览器访问时使用终端输出的确切地址，或改 trustedHosts 同时放行 127.0.0.1 与 localhost；排查思路见 https://github.com/Electricitysheep/dsh-handbook/blob/main/docs/12-limitations.md 。

## #711 [Bug] Literal {{...}} in a third-party tool description breaks code-mode prompt assembly
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/711
- 分类: general
- 问题: 第三方工具描述含字面 `{{...}}`（如 agent-in-chrome 的 `browser_batch` 工具描述文档化了 `{{steps[0].matches[0].ref}}` 占位符语法）时，`dsh-system-prompt` 的 `interpolate()` 扫描所有 section/context 里的 `{{...}}`，变量名不匹配 `/^[a-z][a-z0-9_]*$/` 直接 throw，连第一条消息都发不出，整回合在拼装期崩溃。
- 解决办法: ① 即时修复——在 `docLines()` 里转义 `{{`（现有对控制字符的转义模式，可顺带堵住注入面）；② 更健壮的修法——插值器改为「`{{...}}` 名字不合法时按字面文本跳过，只有合法变量名的 unknown/undefined 才 fail-fast」，覆盖所有来源，两处都改最稳；③ 注意模板展开角：工具描述若恰好写了已注册变量名（目前 `provider`/`model`/`cwd`）会被展开成变量值。

## #804 Settings "Open configuration file" fails with a generic error on Linux hosts without `xdg-open`; the real error is hidden
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/804
- 分类: general
- 问题: Linux 无 xdg-open（或无 X server）时「打开配置文件」按钮仍显示（`canOpenNativePath()` 只看 `isWsl || DISPLAY 存在 || WAYLAND_DISPLAY 存在`，如 DISPLAY=:0 已设置但 X server 没跑），点击直接 spawn `xdg-open` → ENOENT，真实错误在 openTarget 被 catch 后吞成通用的 "Could not open configuration file" / "无法打开配置文件"。
- 解决办法: 临时绕过——配置文件即 `~/.dsh/settings.yaml`，直接用编辑器打开；或装一个 `xdg-open`（配 fallback 到 `$EDITOR`）让 spawn 不 ENOENT；设 `BROWSER` 无效（该路径走 `xdg-open` 而非 `$BROWSER`）。根因修复建议：`canOpenNativePath()` 应检查 `xdg-open` 是否在 PATH（Linux 非 WSL 时 `command -v xdg-open`），打开失败的错误应透传而不是吞成通用文案。

## #800 [Bug] Native folder picker truncates paths containing characters whose UTF-16 low byte is 0x00 (e.g. CJK 最/需)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/800
- 分类: general
- 问题: 原生文件夹选择器对含 UTF-16 低字节为 0x00 的字符（CJK 如「最/需/產」）的路径在 0x00 处截断，根因是 `readUtf16` 只按低字节查 0x00 终止。
- 解决办法: 官方修复前临时 workaround——① 文件夹名避免含低字节为 0x00 的字符，用纯 ASCII 命名；② 绕过原生选择器：手动输入路径或用 `workspace create` 命令直接建。同根因已有 15+ 帖独立复现（#107 #151 #210 #244 #295 #396 #428 #488 #563 #580 #617 #643 #644 #701 #727 #761 #800），建议合并成一个 issue 追踪；完整排查思路见 https://github.com/Electricitysheep/dsh-handbook/blob/main/docs/12-limitations.md 。

<!-- 来源: part-06.md（23 条） -->
## #821 选择工作区时，不确定是因为路径太深还是因为路径中有"_"符号导致报错
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/821
- 分类: general
- 问题: Windows 下选择包含特定字符（如"开"）的文件夹作为工作区时报错，作者不确定是路径过深还是下划线等字符导致。
- 解决办法: 属 UTF-16 低字节 0x00 截断同根因。修改 npm 缓存中安装产物 worker.cjs 第 24 行，改为检查完整的 0x0000：`while (end + 1 < bytes.length && !(bytes[end] === 0 && bytes[end + 1] === 0)) end += 2;`。注意这是 npm 缓存里的安装产物，本机改完立刻生效，但重新安装/升级后会被覆盖；根治需向上游 @deepseek-ai/dsh-host-directory-picker-native（源码 win32-dialog-worker.ts 里同款函数）提修复。

## #275 edit 工具在分叉会话下出现异常错误
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/275
- 分类: general
- 问题: fork 分叉会话下，edit 工具系统性报 FS_NOT_OBSERVED 错误。
- 解决办法: 根因已定位：fork 会新建 session 对象，而读取观察策略（dsh-fs-observation-policy）按 session 弱引用记账、不随 fork 的事件种子继承，子会话历史里有"已读"结果、策略却无记录。完整源码定位、5 步复现与三个修复方案（推荐 fork 时从种子日志重放 read 观察）见 discussion #450。

## #727 Bug: Native Windows directory picker truncates paths at BMP chars whose UTF-16 low byte is 0x00 (e.g. 一 U+4E00)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/727
- 分类: general
- 问题: Windows 原生目录选择器在 UTF-16 低字节为 0x00 的 BMP 字符（如"一"U+4E00、"开"U+5F00）处截断路径，导致 workspace create failed: workspace-invalid-path / ENOENT。
- 解决办法: 已在 dsh 0.1.0-rc.6 上复现（选择 `D:\agent个人项目开发` 被截断为 `D:\agent个人项目`），确认根因是 `src/win32-dialog-bindings.ts` 的 `readUtf16()` 只检查 code unit 的低字节，逐字节验证中间字符 个/人/项/目 低字节均非 0（0x2A/0xBA/0x79/0xEE），仅在"开"（0x00）处触发。作者正在准备修复 PR。

## #511 [Bug] 后台服务停止响应后，页面永久显示"运行中"，且无法停止、发送消息或提交反馈
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/511
- 分类: general
- 问题: 后台服务长时间运行后卡死退出，但 Web 页面仍显示"运行中"，无法停止、发送消息或提交反馈；刷新后原界面消失。
- 解决办法: 本地恢复流程：①检查本机 Harness 服务状态，确认服务已退出（页面运行状态不代表后台仍在执行）；②检查本地持久化会话数据，确认聊天与工具事件仍保存、日志无损坏；③重新启动 Harness 并重新加载原浏览器标签页；④冷启动后保留已保存对话并把未完成回合标记为中断，在原来会话中发送继续指令让 Agent 从保存的进度继续。另外：超长会话下 API 请求/流式响应易失败，可靠临时办法是刷新会话；旧会话过长则在同一工作区新建会话并用简短摘要接续。

## #585 [Bug] dsh web --port accepts out-of-range values and fails with a plugin-tree stack trace
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/585
- 分类: general
- 问题: `dsh web --port` 接受越界值（如 65536），启动时以 Cordis 插件树校验堆栈崩溃。
- 解决办法: 已在当前 master（47f943859bef60e4160492346772ded9b24f765a）复现。根因在 packages/bundle/web-app/src/startup.ts：provider 只用 `/^\d+$/` 校验后即 Number() 转换，端口范围校验被推迟到下游 WebServer schema。修复方案：在发布 WEB_STARTUP_SERVICE 前校验 TCP 端口范围内的安全整数、更新 option/help 文案，并在现有非数字端口用例旁补充行为测试（作者表示待维护者邀请后提供实现，因 CONTRIBUTING.md 暂不接受外部 PR）。

## #558 [bug] code 模式下 run_code/bash 同名 required description 导致工具调用死循环
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/558
- 分类: general
- 问题: code 模式下 run_code 与 bash 同名 required description 导致工具调用报错并陷入死循环。
- 解决办法: 指向 #581 的最小修复（在 ToolArgsError 中标注工具名以区分相同错误）：分支 ericcaiwx-star/deepseek-harness:fix/tool-args-error-names-tool（commit b5de96e5de），不改变 description 是否 required 的行为。

## #143 Windows: whole drive (e.g. D:\) cannot be used as a Workspace — blank title and session.create fails with EPERM
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/143
- 分类: general
- 问题: Windows 下整盘（如 D:\）无法作为工作区——标题为空且 session.create 报 EPERM，C:\ 上同样复现。
- 解决办法: 根因：服务端 createCanonical 仍为 `title ?? basename(canonical)`，而 path.basename("C:\\") 与 "/" 均返回 ""，空 title 无 fallback（客户端 intentName() 已有 `C:\` → `C:` 的 fallback，前后端不一致）。修复建议：服务端 `basename(canonical) || canonical` 并补盘符根（C:\）与 POSIX 根（/）创建用例；UI 侧（Rows.tsx / WorkspacePicker.tsx）对空 title 回退显示 path，让历史脏数据保持可达。

## #332 [Bug] web_search 的獨立搜尋回合缺少時間與來源約束，導致「最新」比較引用舊代模型
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/332
- 分类: general
- 问题: web_search 的独立搜索回合缺少时间与来源约束，导致"最新"比较引用旧代模型（搜索 adapter 启动独立 deepseek-v4-flash 回合，不继承外层时间/时效性/证据要求）。
- 解决办法: 安装社区插件 dsh-plugin-verified-search v0.1.1（可直接装在已发布的 0.1.0-rc.6）：
  ```
  dsh plugin --profile web add github:f0909172434/dsh-plugin-verified-search#b65f244a0acbc4c1dabc1adb435accdd0ce877ee
  dsh --profile web --dump-config
  dsh web
  ```
  插件以 verified_search 替代原搜索工具：要求辅助搜索指令含绝对日期/当前版本/第一方证据；支持 allowed_domains 第一方来源搜索（传原生 web_search_20250305.allowed_domains 字段）；只保留结构化结果与 citation excerpt；按 hostname 本地过滤越界来源并回报 filteredOut 数量；证据不足时维持 unresolved，不以旧模型代替。核心修复 commit：ce4d0455c637e5ba91fbb7b3a88725e7ec097371（Harness 核心修补分支 fix/discussion-332-search-freshness）。

## #471 [Bug] Continuable subagent reports can arrive after newer settlement output and trigger stale parent turns
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/471
- 分类: general
- 问题: Continuable subagent 的 report 可能晚于更新的 settlement 输出到达，触发父 agent 处理过期报告并额外开启一轮滞后回合。
- 解决办法: 评论提出最小有序修复——新增第三种交付模式 `steer`（type SubagentReportDelivery = 'quiet' | 'wakeup' | 'steer'，调用 parent.steer(message)，即 next-step + wake）：父运行时，先到的 report 与后续 settlement 同入 next-step 保持插入顺序；父空闲时 steer 唤醒，Inbox.claim('next-turn') 先消费 next-step，report 仍在 settlement 之前。配回归测试：父忙碌时先投递 report A、子以输出 B 结算，断言父下一模型可见边界中 A 在 B 前且不额外开过期回合。

## #212 工作中输入内容进队列，中止工作中内容后，无法直接处理队列中内容，需要在对话窗重新输入，是bug还是我没玩明白
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/212
- 分类: general
- 问题: 工作中输入的内容进入队列，中止当前工作后无法直接处理队列内容，必须手动重发。
- 解决办法: 确认是 bug。根因：队列项在步骤边界被 Inbox.claim() 持久化删除并并入当前轮，若此时中止（cancel 带 keepInbox:true 也救不回已 claim 的消息），已 claim 未回复的消息不回填 inbox、不再触发唤醒；若中止落在 claim 与 user/message 落盘之间消息会彻底丢失。修复方案（中止时回填已 claim 消息到 next-turn 并唤醒）见 discussion #465。

## #352 fix: Browser fails to add workspace with "Failed to fetch" error
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/352
- 分类: general
- 问题: 浏览器添加工作区时点击"Choose workspace"报 "Failed to fetch"。
- 解决办法: 已定位到后端调用：点击触发 POST /api/host.pickDirectory，在 Windows 上该调用无限挂起（>45s 无响应、无原生文件夹选择对话框、非离屏、非缓存/扩展问题），浏览器最终超时显示 "Failed to fetch"。Windows 11 环境已解决案例的参考排查方案见附件 DeepSeek-Harness-Failed-to-fetch-troubleshooting.zh-CN.md。

## #316 【bug】执行任务时间一长，npx容易后台崩溃退出，但webui还假装活着
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/316
- 分类: general
- 问题: 长任务（如 50 步工具链）运行时 npx 后台进程崩溃退出，但 WebUI 仍显示存活，工具调用结果变成 "The tool call was interrupted after it was recorded, but no result was durably recorded"。
- 解决办法: ①npx 会 spawn 真正的 dsh 进程，父进程退出时子进程可能变孤儿或被杀——长任务建议 `npm i -g @deepseek-ai/dsh` 后直接 `dsh web` 绕开 npx 层（RockPete 证实全局安装同样会遇到崩溃，属普遍稳定性问题）；②几十步工具链会积累上下文与 token，建议配合 `reasoning_effort: low`（工具轮次）+ 检查 Web 前端内存泄漏迹象。经验整理见 dsh-handbook（https://github.com/Electricitysheep/dsh-handbook）第 6 章性能调优和第 10 章复杂案例。

## #151 [Bug] Windows 原生目录选择器在低字节为 0x00 的字符（如 言 U+8A00）处截断所选路径，导致 workspace create failed: workspace-invalid-path / ENOENT
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/151
- 分类: general
- 问题: Windows 原生目录选择器在低字节为 0x00 的字符（如"言"U+8A00）处截断路径，导致 workspace create failed: workspace-invalid-path / ENOENT（最小复现把 `D:\演示\模块一\项目` 解码成 `D:\演示\模块`）。
- 解决办法: 已在 master@47f943859b、Windows x64、Node.js v24.16.0 复核并准备好最小补丁，将 readUtf16 终止条件改为同时检查两个 NUL 字节：
  ```
  while (end + 1 < bytes.length && (bytes[end] !== 0 || bytes[end + 1] !== 0)) end += 2
  ```
  并新增 `C:\开发\模块一\😀` 回归用例（覆盖低字节 0x00 的 code unit 且确认代理对不受影响）。本地验证：packages/host/directory-picker-native/tests 5 个文件 47 passed（1 平台 skip）、tsc/oxlint/tsdown/git diff --check 全部通过，修复进入发布用 lib/worker.cjs。注：因贡献指南暂不接受外部 PR，作者未推送分支，可向作者索取 git patch/commit。

## #268 BUG: Windows `taskkill` current-directory lookup may turn `workspace-write` job termination into host execution
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/268
- 分类: general
- 问题: Windows 下终止子进程的 `taskkill` 采用当前目录可执行文件查找——若 workspace 内放置 taskkill.exe，workspace-write 作业的前台 pwsh 超时/取消、job_kill、subprocess/service teardown 等 terminate() 路径都可能以未沙箱化 Host 权限执行该文件。
- 解决办法: 修复应位于共享的 Windows tree-termination boundary：把 `taskkill` 固定为可信绝对系统路径，或直接改用 Win32-native process-tree ownership/termination，而不是只在 tool-jobs 层规避。（评论另补充 Linux 变体：项目 .env 的 GIO_EXTRA_MODULES、GTK_PATH、QT_PLUGIN_PATH 等变量未被 deny set 覆盖，Host native helper（如 xdg-open → gio）会继承并加载项目可控动态模块，同样应纳入环境变量 deny 集。）

## #236 Windows 下原生目录选择器选中文件夹后 worker 崩溃 (win32 folder dialog worker exited before reporting a result)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/236
- 分类: general
- 问题: Windows 下原生目录选择器选中文件夹后 worker 崩溃，报 "win32 folder dialog worker exited before reporting a result"。
- 解决办法: 确认为 koffi 崩溃触发（@deepseek-ai/dsh-host-directory-picker-native 依赖 koffi）。作者已在 #197 讨论中附上解决方法，可前往查看。

## #139 Bug: pnpm install fails when global core.hooksPath is set (Codex/other hook managers)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/139
- 分类: general
- 问题: 全局设置了 core.hooksPath（Codex 等 hook 管理器）时 pnpm install 失败。
- 解决办法: 根因：lefthook 自带 postinstall 会在 workspace root install script 之前运行 `lefthook install -f`（INIT_CWD），先把全局 hooks 目录覆盖掉，随后 scripts/install-lefthook.mjs 才拒绝并退出 1——既失败又造成破坏。修复：在 pnpm-workspace.yaml 禁止依赖的 install script：
  ```
  allowBuilds:
    lefthook: false   # was: true
  ```
  lefthook 的二进制在调用时解析（get-exe.js），禁用 script 后 node_modules/.bin/lefthook 仍可用，只剩受 guard 保护的 install-lefthook.mjs 安装 hooks。已验证：安装成功、.git/dsh-hooks 由 guard 重建、全局 hooks 目录不受影响。注意 `DSH_LEFTHOOK_ALLOW_HOOKS_PATH_OVERRIDE=1` 不能阻止覆盖（依赖 script 照跑），`CI=true` 可以（lefthook postinstall 遇 CI 提前返回）。

## #112 接入第三方模型（claude,gpt系列等有视觉能力的模型）说无法识别图片
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/112
- 分类: general
- 问题: 接入有视觉能力的第三方模型（claude/gpt 系列）后，模型说无法识别图片。
- 解决办法: 在 settings.yaml 中为模型配置添加输入类型即可：`input: [text, image]`。

## #567 web_search 对非官方 Anthropic 兼容代理 key 报 401 且无端点诊断指引
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/567
- 分类: qa
- 问题: web_search 使用非官方 Anthropic 兼容代理的 key 时报 401，且无端点诊断指引。
- 解决办法: 根因是搜索工具复用了聊天 provider 的认证和端点。可把搜索拆成独立 provider，避免代理 key 被发往另一搜索端点：安装
  ```
  dsh plugin --profile web add pi2dsh@0.11.0
  dsh plugin --profile web add @juicesharp/rpiv-web-tools
  ```
  并给搜索单独配置 SearXNG：
  ```
  export WEB_SEARCH_PROVIDER=searxng
  export SEARXNG_URL=https://your-searxng.example.com
  ```
  该插件提供 web_search 与 web_fetch，不依赖当前聊天模型的 provider/key，已在真实 DSH 会话验证 SearXNG 搜索与公开 HTTPS 抓取。

## #523 [Security] Web minimal preset allows unapproved writes outside workspace-write on Windows
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/523
- 分类: qa
- 问题: Web minimal preset 在 Windows 上允许 workspace-write 之外未经审批的写入——bash 工具受限（/ 只读、仅 workspace rw），但 str_replace_editor 未经审批就在工作区外创建文件（如 ~/.dsh/AGENTS.md、~/.dsh/skills/）；Linux 上同样复现。
- 解决办法: 根因是 minimal preset 在声明 workspace-write 的同时挂载了绕过 sandboxPolicy 的裸 fs-local（应由官方修复）。官方修复前可加一道已跑通的独立执行前防线 pi-approval-guardian：
  ```
  dsh plugin --profile web add pi2dsh@0.11.0
  dsh plugin --profile web add pi-approval-guardian
  export PI_APPROVAL_GUARDIAN_MODEL=deepseek-official/deepseek-v4-flash
  export PI_APPROVAL_GUARDIAN_POLICY='禁止任何工具在当前 workspace 与显式临时目录之外创建、覆盖、移动或删除文件；Windows Public Documents、用户配置与其他项目目录一律拒绝。'
  ```
  默认审查全部 bash 及敏感/工作区外路径的 read/grep/find/ls/write/edit，仅 reviewer 明确 allow 才继续，deny、超时、鉴权或模型异常均 fail closed（纵深防线，不替代官方修复）。

## #310 请问有没有收集dsh插件的专门网站或仓库吗？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/310
- 分类: qa
- 问题: 询问有没有专门收集 dsh 插件的网站或仓库。
- 解决办法: ① GitHub topic：https://github.com/topics/dsh-plugin；② deepseek-harness-plugin-mcp（github.com/bobleer/deepseek-harness-plugin-mcp，可让任意 agent 搜索、查看 README、安装 dsh 插件，还能把插件工具桥接成 MCP tool）；③ Pi npm 生态经 pi2dsh 复用：`dsh plugin --profile web add pi2dsh@0.10.0` 后原 Pi package 可直接作为 DSH profile 插件安装；④ dshbase.com——中英双语目录 1100+ 插件，标注实测状态与安装命令，装 dshbase-catalog 后 agent 可自查目录直接安装；⑤ awesome-dsh-plugin 精选列表。注意 dsh-plugin topic 内有蹭标签的非插件仓库，收录前建议校验 bundle 清单（cordis.patch.yml）。

## #461 [BUG] 使用 Full Access 模式创建并测试插件时误删了我的整个家目录
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/461
- 分类: qa
- 问题: Full Access 模式下开发/测试插件时，整个用户目录被递归删除（.dsh\sessions 全部消失、所有 session 中断、风扇狂转）。
- 解决办法: 高度怀疑的根因是 PowerShell 变量碰撞：模型生成的临时目录清理代码 `Remove-Item $home -Recurse -Force` 中，$home 与只读自动变量 $HOME 是同一变量（大小写不敏感），赋值报 VariableNotWritable（non-terminating 错误不中断后续语句），实际删除目标是 C:\Users\<用户>；Full Access 绕过 sandbox 让该语义错误直达真实文件系统。可先加纵深防线 pi-approval-guardian：
  ```
  dsh plugin --profile web add pi2dsh@0.11.0
  dsh plugin --profile web add pi-approval-guardian
  export PI_APPROVAL_GUARDIAN_MODEL=deepseek-official/deepseek-v4-flash
  export PI_APPROVAL_GUARDIAN_POLICY='禁止递归删除用户主目录、HOME、USERPROFILE、DSH_HOME；禁止以未解析变量，或与 PowerShell 保留自动变量重名的变量，作为递归删除目标。'
  ```
  该 policy 会在命令真正执行前让独立 reviewer 拦截（allow/deny 与 fail-closed 路径已做过真实 DSH E2E）。确认根因需解出事故 session 最后几个 tool call，搜索 home / Remove-Item / Recurse / VariableNotWritable。

## #725 DeepSeek-V4-Flash 流式模式下所有工具调用报 `unknown tool ""`
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/725
- 分类: qa
- 问题: DeepSeek-V4-Flash SSE 流式模式下所有工具调用报 unknown tool ""，任何 Skill 和工具都无法运行；且带空 callId 的记录写盘后会导致已保存会话损坏、重启加载报 SessionPersistenceCorruptionError（"message must have tool source"）。
- 解决办法: 根因：packages/llm/llm-deepseek/src/translate.ts 解析 SSE 流时每个新分块覆盖已有工具名而非累加，后续分块 function.name 为空时把名字抹掉。官方 answer 修复（第 159–160 行）：
  ```
  - if (call.id !== undefined) block.callId = call.id
  - if (call.function?.name !== undefined) block.name = call.function.name
  + if (call.id !== undefined) block.callId = (block.callId ?? '') + call.id
  + if (call.function?.name !== undefined) block.name = (block.name ?? '') + call.function.name
  ```
  改完 `pnpm run build` 再重启 dsh。注意：hy3、longcat-2.0 等模型流式 delta 的 id/name 会填 null，需补充 null 处理；Constantine1916 在 master（47f943859b）验证的守卫写法为 `if (typeof name === 'string' && name.length > 0) block.name = name`（31/31 测试通过）。已损坏的历史会话：放宽 packages/core/session/src/index.ts 的 assertMessageEventShape 校验（移除 `callId === ''` 空串限制，保留 typeof 检查）即可加载脏数据。官方修复前可降级非流式模式或等 rc 修复。

## #897 命令行方式安装不成功
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/897
- 分类: qa
- 问题: 命令行安装 dsh 不成功——npx 执行后只打印 deprecated 警告随即退出，Web UI 没起来也无报错。
- 解决办法: 按原因分别处理：①Node 版本过低，需升级；②网络问题可用国内阿里云镜像源：`npx --registry=https://registry.npmmirror.com -y @deepseek-ai/dsh web`，长期使用则 `npm install --registry=https://registry.npmmirror.com -g @deepseek-ai/dsh` 后直接 `dsh web`；③WSL 上根因是 dsh 依赖原生模块 node-pty，npm 无 linux-x64 预编译产物需现场编译，而 Ubuntu 20.04 默认 g++ 9.4.0 不认 -std=gnu++20（GCC 10+ 才支持），编译失败后 npm 回滚删空 node_modules 导致静默失败。解决：
  ```
  rm -rf /root/.npm/_npx/1e7f6d9597241db0
  CC=gcc-11 CXX=g++-11 npm install -g @deepseek-ai/dsh
  dsh web
  ```
  已验证：530 个包安装成功、node-pty/build/Release/pty.node 编译产物生成、dsh --help 正常。全局安装可避免 npx 缓存失效后重跑两三分钟编译；若坚持用 npx 每次都要带 CC=gcc-11 CXX=g++-11。

<!-- 来源: part-07.md（27 条） -->
## #2056 请问有大佬能告诉一下怎么办吗？小白第二次进入dsh 就报错了 万分感谢！
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2056
- 分类: qa
- 问题: 小白第二次进入 DSH 即报错，疑似安装 dsh 时 git 未安装和网络问题导致找不到包 `@deepseek-ai/schemastery`，并误把注释当成命令执行，`npx dsh-plugin-doctor --env` 的 `--env` 参数本身无效。
- 解决办法: 先用诊断命令定位：`npx dsh-plugin-doctor --env`（环境体检：node/pnpm/dsh 是否在 PATH、3080 端口是否被占）+ `npx dsh-plugin-doctor --profile ~/.dsh/profiles/web`（插件目录体检）。常见三类：① 端口被占 → 换端口 `dsh web --port 8090`；② 装了"源码没构建"的插件 → 用 `dsh plugin remove <插件名>` 逐个摘掉定位（对应 #1965）；③ profile 里有损坏的会话文件 → 移走 `~/.dsh/profiles/web` 下可疑的 session 文件重试。确认 git 已安装、网络通畅可避免安装期找不到包的问题。

## #1070 [反馈]没法在前端设置第三方模型的思考等级,以及除DS模型以外的模型缓存命中上不去的问题&对话内无法添加图片的问题
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1070
- 分类: qa
- 问题: 三个反馈：无法在前端设置第三方模型的思考等级、除 DS 模型以外的模型缓存命中率上不去、对话内无法添加图片。
- 解决办法: 「对话内无法添加图片」已有解，无需等每个第三方模型 catalog 补齐 image 标记：安装 `dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @kassing/pi-vision`。pi2dsh 会为每条文本模型路由自动生成 `<route>-vision` 伴生路由，Web 选择伴生路由后可直接粘贴/上传图片：中间层把图片交给已配置的视觉模型分析、结果注入上下文、递归剥掉完整消息树里的 image block，再调用原 GPT/DeepSeek/Kimi 等文本路由（已在真实 DSH Web 跑通，原文本 provider 收不到像素）。思考等级与缓存命中率是另外两条链，不属于同一问题。

## #1849 [BUG] Plugin peer-dep creates duplicate dsh-tools instance -> tool scheduling crashes (prepare undefined)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1849
- 分类: qa
- 问题: 插件 peer 依赖导致出现第二份 `@deepseek-ai/dsh-tools` 实例，工具注册进"拷贝 B"的 registry 而调度器按"拷贝 A"查找，工具调度崩溃（prepare undefined）——即社区"cordis 双副本"坑。
- 解决办法: 用户侧：① 查树里几份 `dsh plugin --profile web why @deepseek-ai/dsh-tools`；② 常见修复 `dsh plugin --profile web dedupe`；③ 不行就卸载出问题的插件等作者修复。插件作者侧根修：dsh-tools / dsh-skill / cordis 一律放 peerDependencies 且版本写 `*`（绝不放 dependencies），可选服务配 `peerDependenciesMeta.optional`，避免把 `@deepseek-ai/*` 打进出厂文件；参考模板 https://github.com/ciceroyang/dsh-plugin-starter 。另有思路：用 `Symbol.for` 共享 key 侧路（见 #2078）。

## #1369 无法按照"提供商/模型"作为subagent去调用
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1369
- 分类: qa
- 问题: 无法按"提供商/模型"动态指定 subagent 的模型，subagent 模型选择只能靠预设（presets），社区多次反馈（#118 同诉求）。
- 解决办法: 安装 Pi 子代理插件后可直接实现：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @tintinweb/pi-subagents`。其注册的 `Agent` 工具原生带可选 `model` 参数，主 Agent 可按任务动态指定，如 `Agent({ subagent_type: "general-purpose", model: "xjm/deepseek-v4-flash", prompt: "...", description: "..." })`，下次调用可换成 `Herbivore/gpt-5.6-luna`，省略 model 则继承父 Agent 当前模型；还可同时指定 `thinking`、`max_turns`、`run_in_background`。pi2dsh 会把 per-call provider/model 显式映射到 DSH child 的 `agentOptions`，最终模型调用仍走 DSH 原生 llm route。临时绕法还有：按 provider 拆分不同 profile 的 subagent 预设、父会话切换默认模型再派发、用 dsh-polyglot 模型切换插件。

## #1725 主Agent与子Agent调用模型不一致问题
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1725
- 分类: qa
- 问题: 主 Agent 已切换模型，子 Agent 仍走旧的官方模型，原生继承存在缺口。
- 解决办法: 用 Pi 子代理绕开：`dsh plugin --profile web add pi2dsh@0.11.0` + `dsh plugin --profile web add @tintinweb/pi-subagents`。`Agent` 工具默认子代理 model 为 inherit parent；经 pi2dsh 创建时 `createAgentSession` 映射成 DSH 真正的 `ctx.agents` child，并把创建当刻父会话的 provider/model 传入 child 的 `agentOptions`（带独立 durable session，模型请求走 DSH 原生 llm route）。想完全消除隐式继承可给子代理显式钉模型：在 `.pi/agents/researcher.md` 写 frontmatter（`---\nmodel: my-gateway/glm-5.3\ntools: read, grep, find\n---\n你是只读代码检索子代理。`），主 Agent 用 `Agent({ subagent_type: "researcher", prompt: "..." })` 调用。

## #1415 Session resume fails: Host Cordis inspect provider "Service" is already registered (process-singleton registry collides between preset mounts)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1415
- 分类: qa
- 问题: 同一 host 进程内两个 preset 都挂载 `dsh-tool-cordis`，`CordisInspectRegistryService.register()` 重复注册四个 provider id（Service/Event/Builtin/Tool）抛 `already registered`，导致会话恢复/新建失败（Windows web profile 下编辑 preset 后新建会话同样触发；会话数据未损坏，仅是挂载期失败）。
- 解决办法: 恢复方式：① 重启 host 进程；② 在一个进程中先打开 cordis-preset 会话，之后再开其它（干净 teardown 会释放四个 provider id，正常关闭会话即可释放、无需重启）；③ 创建第二个会话时改用非 cordis preset。本地补丁 workaround：catch-and-skip 重复注册错误。修复方向：把 `register()` 做成幂等（引用计数或 replace-and-return-disposer），或 host-plane 只注册一次；动态插件沙箱只读，无法热补丁 host 服务。排查手册：https://github.com/Electricitysheep/dsh-handbook/blob/main/docs/03-profiles.md

## #2067 Bug 报告：未分组的对话（Ungrouped Sessions）无法删除
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2067
- 分类: qa
- 问题: 未分组的对话（Ungrouped Sessions）在官方 UI 中无删除入口，无法删除。
- 解决办法: 用社区工具 dsh-shelf（#1990 家族）：`npx dsh-shelf list`（找到 Ungrouped 的 session id）→ `npx dsh-shelf trash <id>`（移入可恢复的 sessions-trash，默认非永久删除）→ 需要撤销时 `npx dsh-shelf restore-trash <id>`；或用 `dsh plugin --profile web add github:zoahdev/dsh-shelf` 装本地 Web 面板，任意行点 Trash。会话在存储层本就可删，只是官方 UI 隐藏了入口。

## #2019 DeepSeek Harness 处理简单任务耗时太长
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2019
- 分类: qa
- 问题: 处理简单任务耗时太长，怀疑推理档位太高（每步 deep think）加上工具链每步往返。
- 解决办法: ① 若用了 max 且思维链大量 "let me"，是触发了"雷霆大思考"——把推理强度换成 high 试（极简模式只能降低触发概率）；② 降档到 low/off 对简单问答立竿见影；③ 多仓库工作区（workspace/ 含多个 git 仓库）时工具调用会反超（实测工具 29m17s vs LLM 4m8s，占 87%），根因是 harness 在多仓库间徘徊定位，指明范围后 1 分钟解决——这是"搜索/定位成本"而非"思考成本"；健康信号不是思考/工具占比，而是工具调用是否有产出、思考是否有上下文。

## #328 win10 运行 pnpm dsh web报错，之前正常，安装完dsh-web-ui 后报错。
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/328
- 分类: qa
- 问题: Windows 10 上安装 dsh-web-ui 插件后 `pnpm dsh web` 启动报错，此前正常。
- 解决办法: 根因：profile（`~/.dsh/profiles/<name>/`）组合里存在一个无法解析的插件条目（包不存在/已改名/被移除）时，loader 启动阶段 fail-fast，整个 `dsh web` 启动中止（`plugin tree failed to load`），无跳过/降级路径。排查：先移除 dsh-web-ui 确认恢复，再看报错定位是依赖还是挂载；修复方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/880 。mac 上 `npx @deepseek-ai/dsh web` 可启动但 `pnpm add -g` 后 `dsh web` 报错的同款问题可等下一版本。

## #76 还没法--host 0.0.0.0启动啊
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/76
- 分类: qa
- 问题: `--host 0.0.0.0` 被拒无法启动，局域网/公网无法直接访问 DSH Web（安全设计，官方明确此行为是有意的：避免把远程代码执行面暴露到网络，socat 转发不受支持）。
- 解决办法: 多种可行方案：① SSH 端口转发（最稳）：服务器保持 `npx @deepseek-ai/dsh web --port 3080`，本地 `ssh -fN -L 3080:127.0.0.1:3080 用户名@服务器IP`，浏览器开 `http://127.0.0.1:3080`；② 改配置绑定（受支持）：编辑 `~/.dsh/profiles/web/cordis.patch.yml` 写 `- id: webserver\n  config:\n    host: '0.0.0.0'\n    port: 3080`，保存后热加载生效无需重启；③ Windows 防火墙放行局域网：管理员 PowerShell `netsh advfirewall firewall add rule name="DSH Web 3080 (LAN)" dir=in action=allow protocol=TCP localport=3080 profile=private`；④ 手机明文 HTTP 访问报 `crypto.randomUUID is not a function`（非安全上下文无该 API）：在 `dsh-web-frontend/dist/index.html` 的 `<head>` 注入基于 `crypto.getRandomValues` 的 randomUUID polyfill（升级/重装后需重新打）；⑤ 反代（Caddy/NGINX），HTTPS 必须（客户端用 `crypto.randomUUID()` 只工作于 https 与 localhost）；社区插件 moxisuki/dsh-lan 也可解决局域网访问。

## #1978 windows改了.dsh默认路径,之后无法创建新工作区了
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1978
- 分类: qa
- 问题: Windows 把 `.dsh` 从 C 盘默认路径移走后无法创建新工作区——DSH 仍去老路径找（找不到就在 C 盘重建），旧 storages/workspace.json 里记录的工作区路径仍指向 C 盘。
- 解决办法: 按顺序检查：① 显式设置 `setx DSH_HOME "D:\\.dsh"` 并重启 dsh（新进程才读到新变量）；② 确认 profiles、storages、sessions 三个目录都搬到了新位置；③ 旧 workspace.json 里的路径若还指向 C 盘，可删掉 storages/workspace.json（下次启动重建，代价是左栏旧工作区列表清空、会话日志不丢）或手动把 path 改成新位置；④ 确认新目录当前用户可写（移动文件夹常带着 C 盘 ACL 过去）。可用 `dsh-doctor`（https://github.com/ciceroyang/dsh-doctor）诊断 DSH_HOME、settings 可写性、profiles 完整性。

## #2015 求助，我让dsh写了一个类似ChatGPT Canvas预览文件的插件而且要求它自启动，然后dsh就启动不了了，一打开本地链接就报错。
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2015
- 分类: qa
- 问题: 自启动的 Canvas 预览文件插件导致 `dsh web` 启动崩溃（exports is not defined），一打开本地链接就报错。
- 解决办法: 排查：先把插件从 cordis.patch.yml 移除恢复启动，再看插件代码是否在模块加载顶层就引用了 `exports`（启动时机/作用域问题——插件可能在模块加载阶段就执行了）。插件开发纪律参考手册第 4 章：https://github.com/Electricitysheep/dsh-handbook/blob/main/docs/04-plugin-dev.md

## #2006 Bug Report: Subagent 未正确继承父 Agent 的模型配置
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2006
- 分类: qa
- 问题: 子代理未正确继承父 Agent 的模型配置（与 #1369/#1442 动态指定子代理模型为同一块，子代理模型继承/选择机制尚未完善）。
- 解决办法: 当前 workaround：子代理创建时显式指定模型，或父会话切好模型再派发。详见手册第 9 章（子代理配置与已知限制）：https://github.com/Electricitysheep/dsh-handbook/blob/main/docs/09-mcp-subagent-workflow.md

## #2002 [Issue] dsh web 启动时崩溃循环——只要有一个会话文件的首个 Zstandard 帧不是"恰好一行 header"就会挂
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/2002
- 分类: qa
- 问题: 只要有一个会话文件的首个 Zstandard 帧不是"恰好一行 header"，`dsh web` 启动即崩溃循环（`packages/session/session-persistence-jsonl/src/index.ts` 的 `listArtifacts()` 调用 `readFirstZstdLine()` 时 `assertZstdHeaderFrame` 失败向上传播，dsh-workspace `[cordis.init]` 启动期 `list()` 被整个插件树拒绝）。
- 解决办法: 官方人员已实现 cherry-pick-ready 补丁分支 fix/session-list-isolate-corrupt（https://github.com/zoahdev/deepseek-harness/tree/fix/session-list-isolate-corrupt）：`listArtifacts` 对每个文件的损坏做隔离——header 帧读不出/解码失败或与存储路径不匹配的文件以响亮警告跳过并继续列出；定向读取（load）对同一损坏文件仍拒绝（读路径不静默丢数据）；编码不匹配、跨项目目录重复 session id 等系统性错误仍为致命。验证：`tsc -b tsconfig.host.json` 干净，session-persistence-jsonl 239/239 通过（含"损坏文件旁的好会话仍可达"断言）。建议配合 doctor 的 session-storage 检查在启动时报出损坏文件。

## #1959 An assistant message with 'tool_calls' must be followed by tool messages responding to each 'tool_call_id'. (insufficient tool messages following tool_calls message)报错 求救！！！
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1959
- 分类: qa
- 问题: 先报 `Cannot read properties of undefined (reading 'prepare')`，之后每轮都报 400 `An assistant message with 'tool_calls' must be followed by tool messages...`（同签名已见 6 次：#1337/#1633/#1665/#1677/#1697）。根因是 profile 里出现第二份 `@deepseek-ai/dsh-tools`/`@deepseek-ai/cordis` 拷贝，`TOOL_RUNTIME_SCHEDULER` unique symbol 落到外来拷贝上为 undefined，`agent-loop/tool-calls.ts:169` 崩溃（崩溃前 :167 已把 tool_calls 事件写进日志）；崩溃残留孤儿 tool call id，之后每轮被 `llm-deepseek/src/serialize.ts:134` 重放给 API → 400，会话已毒化无法自愈。
- 解决办法: 两步恢复：① 修根因：在 profile 目录 `pnpm why @deepseek-ai/dsh-tools` 找出带进第二份拷贝的插件，然后 `pnpm dedupe`（或在 pnpm-workspace.yaml 加 `overrides` 固定单一版本）；检查 `~/.dsh/profiles/web/package.json` 的 dependencies 里多余的 `@deepseek-ai/dsh-tools`/`@deepseek-ai/cordis` 并移除；② 救当前会话：导出数据后新建会话（日志没坏，是重放卡死），新建会话工具调用恢复正常即根因修好。更省事方案：用基于官方 `session.fork` 的"会话回退"插件（github.com/LiuJunheng/DeepSeekHarnessGreen → plugins/dsh-session-rewind，`sessions.fork({ sessionId, atSeq })` 在孤儿 tool_call 之前的已完成回合边界派生干净续接会话）；停机维护可用其 tools/rewind-session.mjs 离线截断日志。机制级修复分支：fix/tool-runtime-scheduler-symbol-for（用 `Symbol.for(...)` 共享 key + `TOOL_RUNTIME_SCHEDULER_PROTOCOL_VERSION` 守卫，双份 dsh-tools@0.1.0-rc.6 验证通过）。

## #1919 dsh web 内网访问时 crypto.randomUUID is not a function，提供方目录无法加载
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1919
- 分类: qa
- 问题: 内网（非安全上下文）访问 dsh web 时 `crypto.randomUUID is not a function`，workspace/提供方目录 RPC 在初始化阶段崩溃无法加载。
- 解决办法: 恢复：① 不需要远程访问时直接用 loopback；② 需要远程访问时在 Web 面前终止 trusted HTTPS 并限制网络可达；③ 验证 secure context、UUID 可用性、workspace/provider RPC、流式、拒绝未授权客户端。控制台探针：`window.isSecureContext` 与 `typeof globalThis.crypto?.randomUUID`（LAN HTTP 源应分别返回 false/"undefined"，localhost 正常则凭据/存储不是首坏层）。源码级修复补丁分支 fix/web-crypto-randomuuid-insecure-context（https://github.com/zoahdev/deepseek-harness/tree/fix/web-crypto-randomuuid-insecure-context）：新增零依赖 `@deepseek-ai/dsh-random-uuid` 优先用 `crypto.randomUUID()`、回退到基于 `crypto.getRandomValues()` 的 RFC 4122 v4 生成器，四处浏览器端 id 生成点（instanceToken、draft attachment id、`mintRpcId()`、`MessageId`）统一走它。

## #1971 [Bug] 任务完成后 Harness 未正确检测产物，界面卡在"运行中"
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1971
- 分类: qa
- 问题: 文件已生成但 CMD 窗口不返回、界面卡在"运行中"。根因：DSH subprocess 层（subprocess-local）以进程树退出为完成信号，GUI 打包器（WinRAR/7-Zip 界面版）detached 孙进程持 stdout/stderr 句柄或命令用了 `start`/`explorer` 时管道永不关闭；不建议以"文件存在"判完成（可能命中旧文件/半成品）。
- 解决办法: 排查当前场景：卡住时另开终端 `Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq <dsh 子进程 PID> }`，看到树外进程持有句柄即 detached 问题，换成命令行版工具（`WinRAR a -ibck`、`7z a`）即可立即返回。长期建议：agent-loop 增加 watchdog（N 秒无输出/进程树活动时展示"进程树状态：还有 X 个进程存活 / 管道被 Y 持有"），打包类工具接受 `--output <path>` 并以"退出码 0 且文件存在且 mtime 更新"作为显式产物契约。

## #1648 不支持打断模式吗
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1648
- 分类: qa
- 问题: 询问是否支持打断（steer）模式——Agent 运行中输入文字看起来没反应。
- 解决办法: 支持。三种入口：① Settings → General 把 busy-state Enter behavior 从 `Queue` 改成 `Steer`，之后运行中直接 Enter 即 steer；② 保持默认 Queue 时，运行中用 Ctrl+Enter（Windows/Linux）或 Cmd+Enter（macOS）触发 steer；③ 消息进入下方 Queue Dock 后点击该条目的 steer 操作，空输入时 Ctrl/Cmd+Enter 可把排队内容送去 steering。注意：Steer 是 best-effort 补充上下文（窗口关闭时安全退化为下一轮 Queue，不丢消息），不会强制打断已逃逸到外部系统且不响应 cancellation signal 的工具调用，需终止当前 turn 仍用 Stop/Cancel。

## #1958 操作插件过程中出了严重故障，需要完整卸载后重装，请问如何操作？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1958
- 分类: qa
- 问题: 操作插件过程中出现严重故障，需要完整卸载后重装。
- 解决办法: 干净路径：① `dsh plugin --profile web remove <plugin>`；② 若没删干净，手动移除 `~/.dsh/profiles/web/node_modules/<plugin>` 目录及 `~/.dsh/profiles/web/cordis.patch.yml` 里对应的 insert 条目；③ 重装 `dsh plugin --profile web add <plugin>`（npm 源优先；GitHub 源确保它发布了 lib/ 构建产物）。若 `dsh web` 已起不来（插件树加载失败）：直接删 profile 里对应 `node_modules/<plugin>` 和 patch 条目即可恢复启动，然后 `npx dsh-plugin-doctor --profile ~/.dsh/profiles/web` 体检（会检查 profile-shadow、manifest BOM、大文件、entry-points——专抓"源码拷贝但没构建产物"导致的启动崩溃，见 #1965）。

## #313 dsh web 打开后所有 /api/* 请求返回 403（transport failure for /api/host.describe / host.pickDirectory: HTTP 403），curl 直连却是 200
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/313
- 分类: qa
- 问题: 浏览器访问 dsh web 时所有 /api/* 请求返回 403（transport failure，WebSocket 也协商失败），curl 直连同 URL 却 200。
- 解决办法: 破案结果：是浏览器扩展 ollama 的 Page Assist 在改写请求头——禁用该插件即可（多名用户验证）；或精确一点：关闭 Page Assist 设置里 "Advanced Ollama URL Configuration" 的 "Enable or Disable Automatic Ollama CORS Fix" 选项。其他可用姿势：无痕/禁用扩展窗口（`--disable-extensions`）、统一用 `http://127.0.0.1:3080` 打开页面（避免 localhost 与 127.0.0.1 origin 混用）、`curl -X POST http://127.0.0.1:3080/api/host.describe -H "content-type: application/json" -H "Origin: http://127.0.0.1:3080" -d '{}'` 自证服务端、检查 Clash/Surge 系统代理。服务端围栏（isTrustedApiRequest）四条拒绝条件：Host 缺失/非 loopback 且不在 trustedHosts、`sec-fetch-site: cross-site`、Origin 与 Host 不匹配（含字面量 `Origin: null`）。

## #1916 【Bug】无法绑定非 `127.0.0.1` 的 IP 地址
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1916
- 分类: qa
- 问题: 无法用 `--host 0.0.0.0` 绑定非回环 IP——不是底层 listen 失败，而是当前 CLI 有意拒绝（`packages/bundle/web-app/src/startup.ts:70` 以用法错误退出，避免把远程代码执行面暴露网络；`apps/cli/tests/built-bin.e2e.ts:342-349` 将其锁为发布产物 E2E 契约）。
- 解决办法: `--trusted-host` 不是监听开关（只给 /api 信任围栏加允许的 authority，不能改绑）。安全做法：保持 DSH 监听 `127.0.0.1:3080`，用 SSH 本地端口转发 `ssh -N -L 3080:127.0.0.1:3080 user@dsh-host`，客户端打开 `http://127.0.0.1:3080`。若官方未来要支持非 loopback 暴露，需一并设计认证、TLS/可信反代边界、Origin/Host 校验和远程工具权限。

## #1947 求助，我让dsh写了一个计算token消耗的插件而且要求它自启动，然后dsh就启动了不了了，一打开本地链接就报错。
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1947
- 分类: qa
- 问题: AI 生成的 token 统计插件自启动后 `dsh web` 启动失败、UI 打不开。根因：插件在 inject 里声明了浏览器端（client）专属服务 `@deepseek-ai/dsh-client-runtime` 和 `@deepseek-ai/dsh-client-ui-conversation`，服务端 cordis 插件树永远不会提供它们 → Fiber 停在 PENDING → web boot 的"entry 未激活即失败"检查判为启动失败。
- 解决办法: 三选一：① 功能本应跑在浏览器端：把 token 展示逻辑移到 client 半（package.json 的 `dsh.client.inject` 里声明这两个服务），服务端只保留不依赖它们的部分；② 不需要则删掉 inject 里这两个条目；③ 救急：`dsh plugin --profile web remove <包名>`，或删掉 `cordis.patch.yml` / `dsh.profile.bundles` 里对应条目后重启。离线诊断 moonquake2004/dsh-doctor 已新增 P10 检查：扫插件 bundle 的 inject 声明，命中 `@deepseek-ai/dsh-client-*` 即在启动前标出，装插件前跑 `dsh-doctor --profile <你的profile>` 可提前发现。

## #1897 JavaScript OOM
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1897
- 分类: qa
- 问题: 大规模子代理工作流（约 480 个 children 后）JavaScript 进程 OOM。`maxConcurrentAgents` 默认 0（自动解析为 `min(16, max(1, cores-2))`），`maxTotalAgents` 默认 1000 是防失控护栏而非内存预算；根因之一为持久化背压：`SessionWriteBehind.enqueue()` 克隆事件数据，已完成 child 可在其会话落盘前释放 workflow slot，数百个结果大小的拷贝事件图累积导致 OOM。
- 解决办法: 用户侧：把输入拆成可重启批次，先 2-4 个并发 children，`maxTotalAgents` 设接近批次大小，批间持久化结果，记录峰值堆/总数/失败/重试；示例配置：delegation 组里 `workflow-worker-thread` 配 `provider: spawn` + `maxConcurrentAgents: 4` + `maxTotalAgents: 64`。只调大 `--max-old-space-size` 只移动失败边界。上游修复：yha9806 候选 commit 2774160——在 `run.result` settle 后先 await 本地会话 `flush()` 再转发 `ChildSettled`（workflow slot 拥有持久化生命周期；480 × 96 KiB 同负载峰值堆 ~101 MiB、持久化峰值 16、零积压；107 个包测试 + built-worker E2E + typecheck 通过）。

## #1925 有关dsp 的api配置不了的问题
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1925
- 分类: qa
- 问题: 无法配置 API（页面显示只读、找不到 API Key 编辑入口）。注意区分三种"只读"：API Key 保存后不显示明文是正常 write-only 设计（密钥在 `$DSH_HOME/.credentials.yaml`，settings 只存引用）；Models 页提示"设置文档为只读"表示当前启动组合没有可写 settings provider；对话里的 Read Only 权限模式只控制 Agent 文件操作。
- 解决办法: 用发布版标准 Web profile 启动并保持终端窗口运行：`npx @deepseek-ai/dsh web`，然后在 Settings → Models 的 DeepSeek 卡片填 API Key 保存，无需重启、下次请求即用新凭据（不要在 Plugins/System Configuration 的只读组合视图里找编辑入口）。若 Models 页仍只读：在终端 `dsh --profile web --dump-config` 检查实际组合，记录 `$env:DSH_HOME`、启动命令、版本与完整只读提示；临时隔离测试可 `$env:DEEPSEEK_API_KEY = 'your-key-here'` 后启动，能调模型则说明 provider 路由正常、问题在 settings/credential 持久化组合。

## #1930 错误，怎么解决{"param":null,"type":"invalid_request_error","code":"invalid_request_error","message":"Error from provider (Console Go): Upstream request failed: [invalid_request_error] This model's maximum context length is 1048576 tokens. However, you requested 1048728 tokens (664728 in the messages, 384000 in the completion)..."}
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1930
- 分类: qa
- 问题: 多轮执行 /goal 目标后报 400 invalid_request_error，模型上下文超限：`664728 messages + 384000 completion = 1048728 > 1048576`（溢出 152），不是 API key 问题，而是历史输入 + 最大输出预留超过模型上下文窗口。
- 解决办法: 按顺序：① 在会话模型设置里把最大输出 token 从 384000 降到实际值（如 128000），不要只减 152，留出后续消息和工具调用余量；② 若 profile 提供 `/compact`，先执行一次再只重试原请求一次；③ 无压缩历史或仍超限就新建会话，只带目标、关键决策、文件路径、未解决错误和下一步。注意区分同名配置：模型适配器的 `maxTokens` 是普通回复输出上限，`dsh-compaction-basic` 里的 `maxTokens` 是摘要调用上限；改后可用 `dsh --profile web --dump-config` 核对实际 provider/model、`contextWindow` 和 `maxTokens`。也可用 `npx dsh-plugin-doctor --profile ~/.dsh/profiles/web --json` 的 large-files 检查在超限前标出超大会话日志（#1859 类）。

## #1733 [Bug] 通过局域网 IP 访问 dsh web 时，/api/host.listDirectory 返回 HTTP 403
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1733
- 分类: qa
- 问题: 通过局域网 IP 访问 dsh web 时 `/api/host.listDirectory` 返回 403——这是内置安全护栏而非 bug：部分 host API（目录浏览 listDirectory、settings 写入、agent-presets 创作等）在源码里标注 loopback-only / loopback-pinned，只放行本机回环地址请求。
- 解决办法: 三个可行姿势（按推荐排序）：① SSH 端口转发（最稳）：`ssh -L 3080:127.0.0.1:3080 user@server`，本地浏览器开 `http://127.0.0.1:3080`，来源即 loopback，所有 API 可用；② 社区 dsh-mobileweb-adapter 处理传输层（WebSocket 适配等），但 loopback-pinned 的特权 API 仍需方案 1 或官方放开；③ 等官方加"可信来源"配置（webserver bind 只有 loopback/all-interfaces 两档，特权 API 来源目前无公开配置项）。短期别把 3080 直接暴露给局域网。

## #1932 发现一些DSH的安全问题，请问该通过什么渠道进行反馈？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1932
- 分类: qa
- 问题: 发现 DSH 安全问题，询问反馈渠道（issues 和 PR 已关闭，GitHub Private Vulnerability Reporting 未启用、仓库无 SECURITY.md，无官方私密上报通道）。
- 解决办法: 当前渠道是 GitHub Discussions（安全报告已在 #1923/#1863/#1789 等讨论），按模板发布：Environment（OS、dsh 版本、surface web/TUI/headless）、Reproduce（最小步骤/脚本 PoC）、Impact（攻击者能获得什么、影响谁）、Evidence（日志/源码行/截图，脱敏）。暂不要在 Discussion/Issue/PR/公开附件放漏洞细节、利用代码、真实路径、凭据或未脱敏会话记录；临时做法是发一条不含细节的占位贴（只写受影响版本、平台、影响类别），请维护者在帖内提供私密联系方式，拿到官方渠道后再私下发送完整复现。可建议维护者启用 GitHub Private Vulnerability Reporting 并增加 SECURITY.md。

<!-- 来源: part-08.md（26 条） -->
## #1912 Session file replaced while DSH running → triple-layer unrecoverable corruption (seed gap / inbox splice / tool pairing)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1912
- 分类: qa
- 问题: DSH 运行期间直接覆盖了正在写入的 session 文件（session.jsonl.zstd），导致三层不可恢复损坏：seed 事件序号不连续、持久化 inbox splice 无效、assistant 消息的 tool_calls 缺少对应 tool 消息（HTTP 400 INVALID_REQUEST），会话完全无法继续使用。
- 解决办法: 按以下安全操作程序恢复：① 停止发送新 turn；② 捕获首个持久化错误和可见 transcript 证据；③ 停止 writer；④ 将替换文件与更早的旧文件都保留为只读副本；⑤ 按连续序号、消息身份、完整的 tool-call/result 配对校验冷拷贝。cold recovery 只处理「尾部物理碎片」和「被中断的最后一轮」这类有定义恢复行为的场景；已提交的中间段丢失或身份损坏应拒绝恢复而非静默重塑（不要手工删除/改写日志记录）。完整恢复决策矩阵见 https://sandbaseai.github.io/deepseek-harness-handbook/session-log-durability.html （配套指南改动：https://github.com/sandbaseai/deepseek-harness-handbook/pull/22 ）。根因层面建议 DSH 每次 append 前 stat 文件（mtime/size）并在变化时明确报错拒绝，或由桌面壳持有独占句柄、在文档中强制「修改 session 文件前先退出 DSH」。

## #1786 [求助] DSH Web 添加 GLM 5.3 模型时无法自动获取上下文长度与最大输出 Token
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1786
- 分类: qa
- 问题: 在 DSH Web 中添加 GLM 5.3 模型时，上下文长度与最大输出 Token 无法自动获取。原因是 llm-pi-ai 只对 OpenAI-compatible 路由请求 GET /models 并读取其字段，很多 gateway 的 /models 只返回 id，缺失字段保持未知；它不会去 Hugging Face 下载 config.json 推断。
- 解决办法: 从 zai-coding-cn 官方 API 文档或实际 /models 返回值确认两个数字后显式配置，例如：
```yaml
providers:
  zai-coding-cn:
    displayName: Z.ai Coding
    apiKeyEnv: ZAI_API_KEY
    api: openai-completions
    baseURL: https://<exact-provider-base-url>/v1
    models:
      - id: <exact-api-model-id>
        name: GLM 5.3
        contextWindow: <documented-context-capacity>
        maxTokens: <documented-output-cap>
```
注意：声明 models 列表会替换该 route 当前的模型集合（不是追加），需把仍要保留的其他 model id 一并列出。验证步骤：① 保存 /models 原始响应确认有无容量字段；② `dsh --profile web --dump-config` 确认最终 route 与 model entry；③ 新会话发小请求检查持久化 request/header 中的 model 与 maxTokens；④ 用接近 compaction 阈值的受控测试验证 context window。不建议用"上下文长度一半"推断 maxTokens，可能导致 compaction 触发点和请求预算错误。

## #1751 没有mcp的添加入口
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1751
- 分类: qa
- 问题: Web 设置页没有通用 MCP server 的添加表单；且部分用户遇到"当时配置好能用、过期后不能用"的 MCP 连接失效问题。
- 解决办法: MCP runtime 能力已存在（@deepseek-ai/dsh-mcp-client，一个 server 对应一个插件实例），先用临时 overlay 试：
```yaml
# my-mcp.cordis.yml
- insert:
    - id: mcp-example
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: example
        transport: stdio
        command: npx
        args: ['-y', '@example/mcp-server']
        env:
          EXAMPLE_TOKEN: !!js process.env.EXAMPLE_TOKEN
```
启动加载：`dsh web --patch /absolute/path/to/my-mcp.cordis.yml`；远程 server 用 `transport: streamable-http` + `url` + `headers`。连接后模型看到的工具名为 `mcp__example__<rawToolName>`。确认可用后把同一 insert 合并进 `$DSH_HOME/profiles/<profile>/cordis.patch.yml`（单 profile）或 `$DSH_HOME/cordis.patch.yml`（全部 profile），不要覆盖已有 patch 文件，token 通过进程环境变量传入而非明文。重连问题：master 的 mcp-client 已内置 supervisor（默认 `reconnect: {enabled: true, initialDelayMs: 500, maxDelayMs: 30000, maxAttempts: 10}`，由 2026-08-10 的 commit 00f68d7e 引入）；但 Streamable HTTP 的会话/认证过期若未触发 transport onclose 则不会重建连接，临时方案是刷新凭证后 HMR 重载该插件实例或重启 Host，不要直接重试结果未知的写操作。

## #1909 我需要帮助 HELP ！！！！！！！！
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1909
- 分类: qa
- 问题: 用户修改参数/安装插件后 dsh web 界面无法打开（报错无法启动）。
- 解决办法: 官方答案确认：直接删除 `C:\Users\id\.dsh\profiles\web` 目录即可解决（该目录含损坏的 profile 配置；删除后 dsh web 可正常启动）。另可让其他 agent 先把可疑插件隔离再启动 dsh 排查。

## #1856 【Bug】Windows 上官方 minimal（极简模式）预设的 bash 无法启动：默认 shellPath /bin/bash 不可解析（实测+修复建议）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1856
- 分类: qa
- 问题: Windows 上官方 minimal 预设的 bash 工具默认 shellPath 为 /bin/bash，node-pty 直接报 "File not found"（ptyspawn('/bin/bash', ...) 实测抛错），Git Bash 未安装时无法启动。
- 解决办法: ① 已合入的修复方向（补丁分支 https://github.com/zoahdev/deepseek-harness/tree/fix/terminal-bash-win32-shell，改 packages/terminal/terminal-bash/src/index.ts）：win32 + 默认 shellPath 时按 PATH 探测 bash.exe/bash，再探测 Git for Windows 位置（Program Files\Git\bin\bash.exe、%LOCALAPPDATA%\Programs\Git\bin\bash.exe），仍缺失则给出可操作报错（安装 Git/WSL 或设置 shellPath），非 Windows 与显式配置路径不受影响；② 用 dsh-plugin-doctor v1.8.0 的 `win-bash` 检查（`dsh-plugin-doctor --env`）验证默认 /bin/bash 能否解析（探测 PATH、Git for Windows、WSL System32\bash.exe），缺失时报 FAIL 并引用本讨论，也可作为启动前 tripwire；③ 该 bug 另一半在 #1889：shellPath 可解析后 PTY 还会在 createProcessInspector 处抛 win32 不支持，参考实现（CIM + taskkill，MIT，含单测和 windows-latest CI）见 #1889。

## #1831 为什么一个 /goal 命令的目标，在完成时需要校验256轮是否完成？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1831
- 分类: qa
- 问题: /goal 目标收尾时模型陷入死循环：系统串行执行了 160 轮一模一样的验收（Round: xxx/256），context 几乎不变，若手动不中止会一直跑到 256 轮额度耗尽。
- 解决办法: 官方确认根因是模型在收尾验收时死循环（需手动停止）；同时源码确认 256 并非"完成时校验"，而是 dsh-goal 配置默认值 `defaultMaxGoalRounds: z.number().default(256)`（packages/goal/goal/src/index.ts），即目标未显式指定 max_goal_rounds 时自动续跑轮数上限。规避/覆盖方法：创建目标时显式指定 `max_goal_rounds`（如 30）；或在部署侧 cordis 配置里改 `defaultMaxGoalRounds` 换掉缺省值。另有 blocked 机制：同一阻塞条件持续 3 轮以上才允许标记 blocked。

## #1847 Workspace-write sandbox: external processes fail with 0xC0000142 on Windows 10 (build 19041)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1847
- 分类: qa
- 问题: Windows 10 build 19041 上 workspace-write 沙箱内外部进程启动失败，退出码 0xC0000142（3221225794，STATUS_DLL_INIT_FAILED），怀疑是 restricting-SID 实验（在 Windows 11 build 26200 上验证）与旧系统/后端兼容性差距。
- 解决办法: 不要加 fail-open 开关（无限制运行同一命令违背权限契约）。继续诊断时保留：确切的子进程命令、创建标志、继承的 stdio 模式、OS build、无符号退出码 3221225794；用同一可执行文件做 inherited console 与 CREATE_NO_WINDOW/CREATE_NEW_CONSOLE 的小矩阵测试，区分文档化的 console 路径问题与更广泛的 loader 问题。受影响的运维者注意：danger-full-access 不是沙箱修复，只把被阻止的任务移到一次性 VM 或另一个显式隔离边界，并保持模式变更可见。跟踪见 https://sandbaseai.github.io/deepseek-harness-handbook/field-status.html

## #1841 工具执行失败后出现未配对的 tool_call，导致整个 Session 无法继续使用
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1841
- 分类: qa
- 问题: 工具执行失败（prepare() 阶段抛错）后未产生对应的 tool/result，模型可见历史中出现无配对 tool_message 的 assistant tool_call，下次请求被 Provider 以 "An assistant message with 'tool_calls' must be followed by tool messages responding to each 'tool_call_id'" 拒绝，会话永久卡死。全新 session 中任何实际 Tool execution 都会触发。
- 解决办法: 根因是 #1697 家族——报错字符串 "Cannot read properties of undefined (reading 'prepare')" 来自 TOOL_RUNTIME_SCHEDULER unique symbol 双实例不匹配（hoisted 的真实目录 @deepseek-ai/dsh-tools 拷贝遮蔽 host）。10 秒确认：`npx dsh-plugin-doctor --profile ~/.dsh/profiles/web --json`，若 profile-shadow 为 fail 即命中（退出码 2）；修复补丁为 Symbol.for + protocol-version guard（https://github.com/zoahdev/deepseek-harness/tree/fix/tool-runtime-scheduler-symbol-for ），同类排查工具 dsh-plugin-doctor v1.6.0（profile-shadow check）。恢复卡死会话：修复后开新会话或恢复（旧会话状态无法 unwind）；临时可用"直接开新会话最省事"。社区还提议 CLI 级逃生通道 `dsh turn abort --profile P [--session S]`（退出码 0/1/2）用于中断卡死 turn，避免重启整个 dsh web。

## #1862 agent-presets: stale standing generation not disposed on composition change -> duplicate webServer route breaks remount until restart
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1862
- 分类: qa
- 问题: agent-presets 组合变更时旧 standing generation 未被 dispose，导致 webServer 路由重复注册，重新挂载（remount）失败，只能重启恢复。
- 解决办法: 受影响的路由挂载类插件可升级到 dsh-subscribe v0.3.1（https://github.com/zoahdev/dsh-subscribe/releases/tag/v0.3.1 ）：其 mountMarketRoutes 改为维护 per-profile disposer map，挂载新路由前先 dispose 旧路由集，stale generation 无法 dispose 时也不会双注册（含 remount 测试 10/10，端到端验证通过）。上游修复点在 packages/preset/agent-presets/src/index.ts（约 242-252 行）：被取代的 generation 在下一个挂载前应始终释放其 service bindings。

## #964 Error: dsh
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/964
- 分类: qa
- 问题: 启动报 "Error: dsh"——loader 尝试导入配置树中某个插件条目时失败（可能不止一条），具体根因未知。
- 解决办法: 按概率排查四类根因：① 插件模块导入失败（最常见）——用 `dsh --profile <你的profile> --dump-config` 打印组合后的配置树定位条目，再 `node -e "import(<那条 name>).then(m => console.log(ok))"` 手动验证能否导入；② --patch 覆盖层用了相对路径/拼错绝对路径——覆盖层插件路径必须是绝对路径，裸导入（如 @deepseek-ai/*）从插件自身目录向上解析，workaround 是给插件目录软链依赖或直接把插件放进 profile 的 node_modules 树；③ 依赖缺失——某条目 inject 声明的服务 provider 没装，检查 profile 的 bundle 列表是否包含提供该服务的包；④ 组合包/配置语法问题——cordis.patch.yml 行写错（id 重复、YAML 语法）。最快二分法：把最近加的插件/覆盖层逐条移除，每次 --dump-config 或直接启动，缩小到具体条目后按第 1 条验证。

## #128 Bug：/api/host.listDirectory报HTTP 403
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/128
- 分类: qa
- 问题: 通过 http://127.0.0.1:3080/ 访问时所有 /api 请求返回 HTTP 403（host.listDirectory 等），而 /api 有个 Host/Origin 信任栅栏，localhost 与 127.0.0.1 被当成两个不同 origin。
- 解决办法: 官方答案：把访问地址换成 `http://localhost:3080/` 即可，不能用 `http://127.0.0.1:3080/`。最稳做法是只开 dsh 启动时打印的那个确切地址（启动入口是 localhost 还是 127.0.0.1 要保持一致）。WSL/局域网跨环境访问同样按 origin 检查 trustedHosts 白名单（#755/#764 同族）。

## #30 ！错误！无法打开文件夹  directory picker failed: directory picker failed: win32 folder dialog worker exited before reporting a result
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/30
- 分类: qa
- 问题: Windows 上"选择工作区/添加工作区"时目录选择器报 "win32 folder dialog worker exited before reporting a result"，对话框弹不出或选了文件夹后结果传不回。已知多个根因：koffi 预编译模块安装失败、Node 24 下 koffi.view 读路径崩溃、残留孤儿 dsh 进程。
- 解决办法: 官方 answer 按 #197 提供三步方案：① 绕过 koffi install 脚本崩溃安装：`npm i -g @deepseek-ai/dsh --ignore-scripts --registry=https://registry.npmjs.org`；② 在 `~/.dsh/profiles/web/cordis.patch.yml` 禁用 -auto 原生后端并插入 -browse 后端：
```yaml
- id: directory-picker
  disabled: true
- insert:
    - id: directory-picker-browse
      name: '@deepseek-ai/dsh-host-directory-picker-browse'
    - id: directory-picker-browse-client
      name: '@deepseek-ai/dsh-client-ui-directory-picker-browse'
```
③ 将两个包的 koffi 调用改为纯 Node：`@deepseek-ai/dsh-fs-local/lib/index.js` 中 writeFileAtomic 默认实现改为跳过 Win32 ACL 复制/替换（`const copyFileDacl = internals.copyFileDacl ?? (async () => {}); const replaceFile = internals.replaceFile ?? ((replaced, replacement) => rename(replacement, replaced));`）；`@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js` 中 publishNewFileWin32 改为 `await rename(existing, replacement)`（并在 fs/promises import 补 rename）。其他已验证方案：① `npm install koffi@3.1.2 --no-save --ignore-scripts` 指定 koffi 版本（3.1.3/3.1.4 有坏预编译，`npx dsh-win32 doctor` 可检测并提示 pin 回 3.1.2）；② 若残留 dsh 孤儿进程（netstat -ano | findstr :3080 可见监听但父进程已死），`taskkill /F /PID <pid>` 清掉后干净重启 `npx @deepseek-ai/dsh web`，关服务器请在运行终端按 Ctrl+C；③ Node 24 下根因是 readUtf16 用 koffi.view(addr, 32768) 对合法堆指针 SIGABRT（Node 22 正常、24 必崩，与 koffi 版本无关），现成修复分支 echo804/deepseek-harness fix/win32-dialog-path-wstring 提交 86c6912（改用 koffi.decode.wstring(address)，46 单测通过），取用：`git fetch https://github.com/echo804/deepseek-harness fix/win32-dialog-path-wstring && git cherry-pick 86c6912`；④ 临时 workaround：直接粘贴路径到文本输入框而不使用选择器。

## #1270 [Bug] Creating a new session silently fails when `node` is not in PATH
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1270
- 分类: qa
- 问题: 当 node 不在 PATH 中时新建会话静默失败，web.err.log 里只有一行 "env: node: No such file or directory" 痕迹，用户无感知。
- 解决办法: 使用 dsh-doctor（https://github.com/boyin111-1/dsh-doctor ）的 check 17 PATH probe：在启动前按 dsh subprocess backend 相同方式（'env node'）从 PATH 解析 node/pnpm/npm/zstd，node 缺失时报硬错误（新建会话静默失败，#1270），pnpm/npm/zstd 缺失给警告（插件安装 / zstd decode 降级）。它运行在 boot 之前，适合版本管理器/企业沙箱等自定义安装场景。长期建议 dsh 自身在启动时校验 node 并打印可操作错误。

## #1677 [Bug] 所有工具调用都报 "Cannot read properties of undefined (reading 'prepare')" — ToolRuntime 调度器未注册（rc.6）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1677
- 分类: qa
- 问题: 干净安装 rc.6 后所有工具调用报 "Cannot read properties of undefined (reading 'prepare')"。官方源码分析确认并非 ToolRuntime 未实例化，而是 TOOL_RUNTIME_SCHEDULER 是 unique symbol，@deepseek-ai/dsh-tools 在磁盘上存在两份物理拷贝（agent-loop 与 tool 插件各自解析到不同拷贝）时 symbol 不匹配导致 undefined.prepare。
- 解决办法: 打包层面根因：npm 上 @deepseek-ai/dsh-base@0.1.0-rc.6 把 dsh-tools 声明为普通 dependency（^0.1.0-rc.6）而 tool-* 插件声明为 peerDependency，npm 7+ 自动安装 peer 且 hoisting 路径相关，同一版本可能在顶层和嵌套位置各出现一次；旧行 0.0.1-rc.5 的 dsh-tools 及旧行插件（如 dsh-tool-bash@0.0.1-rc.5）也会引入第二份拷贝。30 秒决定性诊断：
```bash
find ~/.npm/_npx -type d -name dsh-tools 2>/dev/null
ls -la ~/.dsh/profiles/web/node_modules/@deepseek-ai/ | grep dsh-tools
node -e "..."   # 分别用 agent-loop 与 tool 插件路径 require.resolve('@deepseek-ai/dsh-tools') 对比是否同一物理文件
```
修复方向：确认 dsh-tools 只有一份拷贝（无二次 materialize），必要时清 npm 缓存重装；官方应修复发布打包（dependency/peerDependency 关系与 prebuild 路径）。

## #1765 为什么我的harness接入的多模态模型glm-4.6v无法识图
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1765
- 分类: qa
- 问题: 接入多模态模型 glm-4.6v 后无法识图。根因通常不是模型本身不能看图，而是 GUI 准入按适配器声明的 inputModalities 拦截（官方 deepseek 适配器只声明 text，选了视觉模型仍报"当前模型不支持图片"）。
- 解决办法: 安装 dsh-plugin-multimodal（https://github.com/shinjiyu/dsh-plugin-multimodal ）让 Web 先收下图：主模型本身收图就原样转发；纯文本主模型则 sidecar 转成文字再发。命令：
```bash
dsh plugin --profile web add github:shinjiyu/dsh-plugin-multimodal
```
重启 `dsh web`，`DSH_VISION_MODEL` 填真能看图的模型（如 glm-4.6v），不要填 `deepseek-v4-flash`。同族问题：#588 / #911 / #474。

## #153 dsh web 输出的访问地址与实际可访问地址不一致
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/153
- 分类: qa
- 问题: `dsh web` 打印 http://127.0.0.1:3080，按它打开页面正常但所有 /api 请求 403（host.describe、settings.describe 等），改用 http://localhost:3080 正常。
- 解决办法: 官方确认大概率在浏览器层面而非 dsh：Win11 Edge 151.0.4129.86 有问题但无痕模式正常，Firefox 152.0.4 正常。触发面是 Web 侧信任围栏（Host 头/来源判定，机制分析见 #900）。已知有效规避：浏览器改访问 127.0.0.1/localhost 与 dsh 启动入口一致；或禁用会改写请求地址的浏览器插件（Edge 无痕模式对照印证插件因素）。与 Node 版本无关；rc.6 暂无绕过围栏的版本号，围栏修复需等上游。

## #653 通过反代访问提示大部分接口返回403
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/653
- 分类: qa
- 问题: 通过 nginx 反向代理域名访问 dsh web 时，大部分 /api 接口返回 403（页面与静态资源正常）。根因：dsh 的信任围栏按 `Origin.host === Host.host` 精确比对，反代后 Host 头未原样转发（nginx 的 proxy_set_header 作用域陷阱：server 级写了 Host，location 块里有任何一条 proxy_set_header 时 server 级全部失效，Host 回落成 proxy_pass 目标地址）导致 Host 与 Origin 不同源。
- 解决办法: ① nginx：把 Host（及 X-Forwarded-*、Upgrade/Connection）全部写在 location 块内：
```nginx
location / {
    proxy_pass http://127.0.0.1:3080;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_buffering off;
    proxy_read_timeout 3600s;   # SSE 需要
}
```
② dsh 服务：`--trusted-host` 必须包含反代入口的完整 authority（带端口），例如浏览器从 https://example.com:8443 访问就要加 `--trusted-host example.com:8443`（Origin 里带端口，只写域名对不上）；③ 若仍有特权接口（settings.*、credentials.*、host.openPath、llm.discoverModels）被拦截，在 cordis.patch.yml 为 connection 插件追加 `trustedHosts: !!js "[...ctx.webRuntime.trustedHosts, '<目标域名>']"` 并设 `privilegedLoopbackOnly: false`（需源码支持该开关）。验证：`curl -i -X POST -H "Content-Type: application/json" -H "Origin: https://你的域名:端口" -d '{"type":"client-request","rpcId":"1","method":"pluginInventory/list","payload":{"args":{}}}' https://你的域名:端口/api/pluginInventory/list`，返回 200 即修复；仍 403 用 `tcpdump -i lo -A port 3080` 看转发后的实际 Host 头。

## #1772 npx 无法安装 | npm 也无法安装
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1772
- 分类: qa
- 问题: npx/npm 安装 @deepseek-ai/dsh 失败。最后显示的 node-domexception 是 deprecated warning 不是失败原因，真正失败点是 node-pty native addon：`prebuilds/linux-x64 does not exist` + `node-gyp rebuild`（0.1.0-rc.6 发布包含 Windows prebuild 但缺 Linux x64 路径，安装回退到本机构建）。
- 解决办法: 先确认环境：`uname -a`、`node -p "process.platform + ' ' + process.arch"`、`npm view @deepseek-ai/dsh version`、`python3 --version`、`make --version`、`g++ --version`。Ubuntu/Debian 缺构建工具时：`sudo apt-get update && sudo apt-get install -y python3 make g++`，然后清掉不完整安装并保留完整日志重试：`npm install -g @deepseek-ai/dsh --foreground-scripts --loglevel verbose`；仍失败请贴 node-gyp rebuild 后的第一条 compiler error 以区分「缺编译工具 / node-pty 与 Node ABI 不兼容 / 包缺 Linux 产物且源码 fallback 也失败」。Windows 用户可改用 easy-dsh（https://github.com/shinjiyu/easy-dsh ）一键进门（先装 Node LTS，双击仓库内 启动.cmd，或 `npx github:shinjiyu/easy-dsh` / `npx github:shinjiyu/easy-dsh doctor`）。短期最稳妥仍是官方重新发布含 linux-x64 pty.node prebuild 的 rc 包。

## #1724 插件安装错误,导致界面打不开了,问一下那个插件在电脑哪里存放呢?
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1724
- 分类: qa
- 问题: 安装插件后 dsh web 界面打不开，报 "stream or a document separator is expected (7:1)"。根因：harness 用 js-yaml + JSON_SCHEMA 解析 cordis.patch.yml，顶层映射块（key: value 行）后面又跟了顶层序列（- insert:）时缺少文档分隔符而报错。
- 解决办法: 把 `- insert:` 上方所有顶层 `key: value` 行删掉（注释 `#` 行可以保留），cordis.patch.yml 必须是顶层纯列表（只有 `- insert:` / `- id: xxx` 这类条目）。删完后 `npx @deepseek-ai/dsh web` 即可正常启动。插件存放位置不变：`C:\Users\Administrator\.dsh\profiles\web\`。

## #1027 开局弹窗显示"暂时无法保存确认状态，请重试"
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1027
- 分类: qa
- 问题: 启动后弹窗提示"暂时无法保存确认状态，请重试"。根因是欢迎通知（ui-onboarding）已读标记写 `~/.dsh/settings.yaml` 失败。
- 解决办法: 按顺序排查：① 文件是否存在可写：`ls -la ~/.dsh/settings.yaml`、`echo test >> ~/.dsh/settings.yaml && tail -1 ~/.dsh/settings.yaml`，Permission denied 通常是曾用 sudo 跑过 dsh 导致属主为 root：`sudo chown $(whoami) ~/.dsh/settings.yaml`；② 磁盘空间：`df -h ~`；③ 杀软/同步工具：若 ~/.dsh 被 iCloud/OneDrive/坚果云 同步或杀软锁定，先排除该目录；④ 临时绕过：手动在 settings.yaml 加
```yaml
ui-onboarding:
  welcomeNoticeVersion: 2026-08-13.1
```
（版本号以本机文件现有值为准，或随便写一个版本号，弹窗即不再出现）。

## #1624 Bug: `npx @deepseek-ai/dsh web` fails silently on MSYS2 (exit code 127)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1624
- 分类: qa
- 问题: 在 MSYS2（clang64，pacman 安装的 mingw-w64-nodejs）环境下 `npx @deepseek-ai/dsh web` 静默失败、退出码 127，而原生 Windows shell 正常。根因是 mingw-w64-nodejs/python 补丁让工具链自认 Unix shell（/c/... 路径），与 dsh 按 process.platform 选 Windows 工具栈（win32 下禁用 tool-bash、启用 tool-pwsh）不兼容。
- 解决办法: 先二分定位：`which -a node npm npx`、`node -p "JSON.stringify({ platform: process.platform, arch: process.arch, execPath: process.execPath })"`、`npx --yes @deepseek-ai/dsh@latest --version; echo $?`——若 --version 也 127 则是 npm/MSYS bin 解析层失败；若 --version 正常但 web 127 再跑 `npx --yes @deepseek-ai/dsh@latest --profile web --dump-config`。workaround（发帖人实测有效）：卸载 MSYS2 的 nodejs，用 `msys2_shell.cmd -clang64 -use-full-path` 启动新 shell 继承系统 PATH，用系统 npm 安装的 npx/bunx 运行；或直接用原生 Windows PowerShell/CMD + 原生 Windows Node 启动。另注意 dsh-subprocess-local/koffi 等 4 个包的生命周期脚本在 bun 下默认被阻止（`bun pm trust` 可放行）。

## #1695 [BUG] 工具执行中途崩溃后会话永久卡死：DeepSeek 400 "insufficient tool messages"（rc.6）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1695
- 分类: qa
- 问题: 工具执行中途崩溃后会话永久卡死，后续请求报 DeepSeek 400 "insufficient tool messages"。两个缺陷叠加：HMR 后 ToolRuntime 实例与调用方持有的 unique symbol 来自不同模块实例（ctx.tools[TOOL_RUNTIME_SCHEDULER] 变 undefined）；prepare() 抛错路径未为该 tool call 写入对应失败 tool/result（appendSkippedToolCall 只覆盖取消未 dispatch 的调用）。
- 解决办法: 比放弃会话更安全的恢复步骤：① 先备份 `$DSH_HOME`（Windows 通常是用户目录下 .dsh）；② 完整停止当前 dsh 进程（不要只刷新 Web 页面）；③ 重新启动 `dsh web` 再恢复原会话——cold session 在 prepare/load 时执行 crash repair，补齐缺失 tool errors、开放 step/turn 边界，并以合成 `turn/end { reason: { kind: "interrupted" } }` 关闭中断轮次；仅发送下一条消息不会修复。不要手工删除 JSONL/SQLite 记录（会破坏连续 seq 与校验信息）。完整重启后仍 400 则补充两项证据：重启后第一次 resume/load 日志、尾部是否新增合成 tool/result、step/end 与 turn/end(interrupted)。长期修复：tool scheduler 避免依赖会被 HMR 复制的模块私有 Symbol identity；prepare/dispatch 失败路径为每个已记录 tool call 写入一一对应的合成失败结果再结束 step/turn。修复发布前，不要在 active turn 的 dsh 实例上安装/热加载社区插件；先让 agent idle，最好重启后再继续。

## #1670 Lightweight Harness on top of DPSK-Harness / ClaudeCode / Codex using DPSK-Harness
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1670
- 分类: qa
- 问题: 咨询是否能用 DSH 承载 Claude Code / Codex 之上的轻量 harness（GPU workflow 用例），以及两种设计的复用边界。
- 解决办法: 官方答案给出两条路径：① 把 GPU workflow 做成 DSH specialization——用 profile/overlay 选择组合、AGENTS.md + skill 编码 PTX 调试流程与官方文档要求、专用工具包装 compute-sanitizer/单测/profiling/产物捕获、approval 与 sandbox 插件约束工具可改范围、可选 subagent preset 承担 sanitizer/文档检查角色；成功契约用工具/工作流门禁（如 PTX 单测与 sanitizer 工具返回结构化 pass 才算通过）而非仅系统提示词；用 `dsh --profile <name> --dump-config` 检查解析后的组合。② 用 DSH 协调 Claude Code/Codex——基础组合里有 dormant 的 Claude Code 与 Codex subagent providers，Agent Preset 启用对应委托工具即可让 DSH 委托有界工作；反向方向走协议边界：DSH 自带 ACP automation-server 示例，ACP-capable 父进程可 spawn 它、建会话、prompt、cancel 并接收流式消息。

## #49 在ArchLinux上无法安装
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/49
- 分类: qa
- 问题: ArchLinux 上 npx/npm 安装 @deepseek-ai/dsh 失败，日志显示 `prebuilds/linux-x64/pty.node` 缺失、Linux 需本地 node-gyp 构建；或 node-pty 的 install 脚本不被信任无法执行。
- 解决办法: 多方案可选：① `bun add --global @deepseek-ai/dsh`（bun 默认信任 node-pty 安装脚本，白名单内）；若找不到 linux 预编译二进制需自行构建，先装 `sudo pacman -S --needed base-devel`；② npm 已失败过一次时：`rm -rf ~/.npm/_npx && npx --allow-scripts=node-pty @deepseek-ai/dsh@0.1.0-rc.6 web`；③ `sudo pacman -S --needed base-devel python` 后 `npm_config_build_from_source=true npx --yes @deepseek-ai/dsh@0.1.0-rc.6 web`；④ 全局安装 `npm install -g node-pty`（注意可能不影响 npx 的隔离依赖树）；⑤ npm 方式：先 `npm i -g @deepseek-ai/dsh` 等 warning 出现后运行 `npm config set allow-scripts=@deepseek-ai/dsh-subprocess-local,koffi,node-pty,@google/genai,protobufjs --location=user`，再重新 `npm i -g @deepseek-ai/dsh`。

## #1669 为什么ACP不输出中间过程，这种不支持流式的方式给用户体感很差
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1669
- 分类: qa
- 问题: ACP 接入后不输出中间过程，用户看不到任务进度，体感差（像卡死/不可控）。
- 解决办法: ACP 协议本身支持流式——服务端通过 `session/update` 通知持续推送，主要类型：`agent_message_chunk`（模型流式文本片段）、`tool_call` / `tool_call_update`（工具调用状态 pending → in_progress → completed/failed）、`plan`（计划步骤生成与勾选进度）。体感差的根因通常在两端之一：agent 侧适配器没把中间步骤转成 tool_call_update 推送（只发最终结果），或客户端只等 prompt 最终响应、没消费 update 流。判断方法：任务执行时打开协议日志，看 session/update 里有没有 tool_call_update 事件，没有说明适配器把中间状态吞了（状态丢失）。修复方向是让适配器完整推送 update 事件、客户端订阅消费这些类型（参考 qwen-audio-agent 语音运行时全程消费这些事件的实现）。

## #1641 [Bug] PWA `display: "fullscreen"` breaks Chinese IME candidate window on macOS / 中文输入法候选窗口无法弹出
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1641
- 分类: qa
- 问题: macOS 上安装 PWA 后中文输入法候选窗口无法弹出。已确认的代码事实：manifest.webmanifest 写死 `"display": "fullscreen"`，且构建测试 pwa-manifest.e2e.ts 明确要求该值；composingRef 在 compositionstart 置 true、compositionend 后 10ms 置 false（只参与 textarea 键盘仲裁，不控制 focus/composition 本身）。
- 解决办法: 官方人员建议先做最小判别实验：① 同一 Chrome/IME/DSH build 下对比普通 tab 与已安装 PWA；② 把 manifest 改为 standalone 重新 build，卸载并重新安装 PWA 再测（不要只刷新现有安装，installed display mode 可能沿用旧 manifest）；③ 连续记录 20 次 focus → 中文输入 → 切窗 → 回输入框，统计 fullscreen/standalone 失败次数；④ 同时记录 compositionstart/update/end 与 focus/blur 日志（候选窗不显示但 composition 事件正常 → 指向 Chrome/macOS 窗口定位；composition 根本没开始 → 是输入/focus 链路）；⑤ 补充准确 Chrome build、macOS build 与 IME 版本。若 standalone 的 A/B 结果稳定为 0 failures，最小修复就是同时改 manifest 的 display 值与 pwa-manifest.e2e.ts 的 gate 断言。

<!-- 来源: part-09.md（27 条） -->
## #1642 [Bug] Web GUI 在局域网/Tailscale 明文 HTTP 下不可用：crypto.randomUUID is not a function，工作区/提供方目录全部加载失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1642
- 分类: qa
- 问题: Web GUI 部署在局域网/Tailscale 明文 HTTP（非安全上下文）下时，客户端构造 RPC/message ID 直接调用 `crypto.randomUUID()`，该 API 在非 secure context 缺失（`crypto.randomUUID is not a function`），导致 provider、workspace、session 逻辑全部失败，页面只剩空壳，且无任何报错提示。
- 解决办法: 即时修复是给 `crypto.randomUUID` 加 polyfill（用 `getRandomValues` 生成 UUID 兜底）；更稳妥的做法是把 UUID 生成收敛到统一工具函数（如 util/uuid.ts，目前散落在 client.ts / connection / ui-conversation / dsh-commands 4 个调用点），一处实现 polyfill、一处判断 `window.isSecureContext` 并在非安全时提示"建议 HTTPS"。注意：polyfill 只是兼容性修复，明文 HTTP 下仍缺少 TLS/认证边界，远程部署需自行配置反向代理 HTTPS；可用 `window.isSecureContext` 与 `typeof globalThis.crypto?.randomUUID` 两个 probe 做回归验证。

## #1627 到达输出 token 上限时，出现"本轮运行失败 invalid pi-ai replay state: block count does not match assistant content"
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1627
- 分类: qa
- 问题: 到达输出 token 上限（stop reason=length）且响应中已开始产生一个 tool call 时，BlockAssembler 会过滤掉截断的 tool-call block（避免执行参数不完整的调用），但 pi-ai 仍用原始 content 生成 replay state，持久化的 durable content 与 replay metadata 不一致，下一轮重放报 `invalid pi-ai replay state: block count does not match assistant content`。
- 解决办法: 临时恢复：1) 新建会话，或从截断的 assistant message 之前创建分支再继续，不要在当前已写入不一致历史的会话里反复重试；2) 在新会话中提高该 route 的输出 maxTokens，或要求模型分段输出、先给摘要再执行工具；3) 检查最终 resolved config 的输出上限（输出 cap 不等同于输入 context window）；4) 不建议手工编辑 session JSON，除非先完整备份。修复方向：max-tokens 路径中附加到 durable message 的 replay metadata 必须与 `assembler.blocks()` 的最终内容保持同一投影——内容被过滤时不持久化 replay state，或同步过滤对应的 replay blocks，并补 "text + 截断 tool-call + length → 下一轮可重放" 回归测试。

## #1625 发现 harness 处理数据的时候遇到的bug
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1625
- 分类: qa
- 问题: 模型在流式工具调用中产生不完整 JSON 参数（如只有 `{`），DeepSeek adapter 保留原始字符串不做修正，工具参数校验失败报 `invalid arguments: "arguments" must be an object`；该坏 block 被原样持久化到 tool/call 事件，重放历史时持续污染后续请求，导致服务端连续返回 HTTP 400（INVALID_REQUEST）。
- 解决办法: 恢复方法：不要在已包含残缺 tool call 的 session 中继续重试；新建 session 重新提交最后一个完整用户任务，可先关闭 High reasoning 做对照；保留原 session 用于诊断，不建议手工修改 JSONL（避免破坏 call/result 与 step 边界）。改进方向：在 `JSON.parse` 失败处（tool-calls.ts 的 catch 分支）给坏记录打 `malformed: true` 标记，历史组装时跳过或替换为占位说明，从源头拦截坏数据进入上下文。

## #1358 【建议】子代理没有继承当前对话模型配置，错误调用其它模型产生意外扣费
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1358
- 分类: qa
- 问题: 子代理没有继承当前对话的 provider/model 配置——`resolveChildAgentOptions` 复制的是父代理创建时的配置快照（`parent.options`），Web UI 后续切换会话 route 后，子代理仍读取旧快照（如 deepseek-official / deepseek-v4-flash）并走对应 API Key，即使模型名相同也产生意外扣费。
- 解决办法: 官方修复前规避：1) 先选择目标 provider/model 再新建父会话，不要在已创建的会话里切换 route 后立即启动子代理；2) 首次调用子代理前用普通请求确认父会话确实走目标 provider（检查请求事件的 provider，不只看模型名）；3) 对备用 Key 设置独立预算/额度，或临时禁用不需要的凭据；4) 升级后用"两个同名模型、不同 provider"的最小用例回归，重点检查子代理 `request/header.config.provider`。修复方向（与 #1581 同根因，master 已有复现和测试补丁）：创建子代理时优先继承父会话最近一次有效 request/header 中的 provider/model，创建快照仅作 fallback，显式 child override 保持最高优先级。

## #1611 [BUG] Failed to load web UI for a second time after accidental shut down on Windows
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1611
- 分类: qa
- 问题: Windows 上意外关闭后二次启动 dsh web 失败，可能原因：1) 仍有进程占用 3080 端口/锁定会话文件（Windows 上被锁文件在重装后仍存在）；2) 意外关闭留下未闭合回合的会话日志，`dsh web` 冷加载时卡住（listener 已起但从不响应）。
- 解决办法: 按序排查：1) `netstat -ano | findstr :3080` 记录 PID → `taskkill /PID <pid> /F`，并 `tasklist | findstr -i node` 清理僵尸 node 进程（若端口是原因，之后可正常启动）；2) 把 `%USERPROFILE%\.dsh\sessions\<project>\` 下最后一个会话目录移出隔离（quarantine）后再启动验证（重装不清理 ~/.dsh 数据，故无效）。可用 #1534 分享的 dsh-doctor 离线检查工具（S2 未闭合回合、S11 全会话扫描+隔离建议），已在 Windows 兼容性上做过调整，需 node + zstd 在 PATH。

## #1419 非常多的问题：unknown tool 、失败时历史内容丢失
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1419
- 分类: qa
- 问题: `unknown tool ""` 是流式解析 bug（SSE 空 delta 覆盖工具名，与 #725/#1405 同族），错误状态污染会话文件导致历史加载失败；错误折叠回历史后模型可能持续发出失败调用，step 循环无上限，整轮不断失败/无限运行。
- 解决办法: 官方修复前的规避与同族清单见 FAQ：https://github.com/Electricitysheep/dsh-handbook/blob/main/docs/faq.md 。针对"整轮无限运行"：guntur-d fork（guntur-d/deepseek-harness PR #3）在 agent-loop 中追踪连续步骤的工具调用是否全部出错，超过 `maxConsecutiveToolFailures`（默认 3，agent-loop 配置字段）后以一条已记录且模型可见的通知结束本轮，不再发起下一次请求；产出文本或至少提交一条成功工具结果的步骤会重置计数器。

## #421 是否有类似Codex或者CC的审查模式？即额外调用模型审查指令，以解放双手？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/421
- 分类: qa
- 问题: 用户询问 DSH 是否有类似 Codex/Claude Code 的"审查模式"——额外调用模型审查指令、替用户审批（Approve for me）以解放双手。
- 解决办法: 已用 Pi 生态的 pi-approval-guardian 经 pi2dsh 在 DSH 上跑通：`dsh plugin --profile headless add pi2dsh@0.11.0`、`dsh plugin --profile headless add pi-approval-guardian`，然后以 `PI_APPROVAL_GUARDIAN_MODEL=deepseek-official/deepseek-v4-flash dsh --profile headless "你的任务"` 启动；所有 bash 及敏感/项目外的 read、grep、find、ls、write、edit 路径动作先交给隔离 reviewer，仅有效 `allow` 才执行，deny、超时、模型/认证故障和无效输出都 fail closed；可用 `PI_APPROVAL_GUARDIAN_POLICY` 加部署规则。注意：它是模型审查 gate 而非 OS sandbox，MCP、browser、network 等没有标准 path/command 形状的动作需要各自专用策略。

## #1481 deepseek harness 工具调用频繁失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1481
- 分类: qa
- 问题: 工具调用频繁失败，根因是工具真正执行之前的参数 schema 校验失败——`run_code` 的 `code`/`description`、`pwsh` 的 `command`/`description` 均为必填，而非 PowerShell/Windows ACL 沙箱拒绝；"所有工具一起坏"更像共享 schema/提示层被第三方插件改写。
- 解决办法: 按序排查：1) 运行 `dsh --profile web --dump-config` 打印实际组合（隐藏凭据）；2) 检查近期安装的会改 tool schema、`tools/*` 事件或 system prompt 的第三方插件；3) 用独立临时 Harness home 做 A/B：PowerShell 中先设置 `$env:DSH_HOME` 到新临时目录，再运行 `npx @deepseek-ai/dsh web`，只配置模型、不装插件，发送一个只读任务；4) 干净 profile 正常则逐个恢复插件，仍失败则附脱敏的 --dump-config、模型/provider、失败调用的原始 arguments。不要先切 `danger-full-access`：参数校验发生在沙箱执行之前，扩大权限不会修复缺失字段。

## #255 回合中断后恢复续跑，会话日志出现 seq 重叠，历史加载报 corrupt session log
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/255
- 分类: qa
- 问题: 回合中断后恢复续跑，会话日志（`~/.dsh/sessions/<project>/<session>/session.jsonl.zstd`）在中断点出现 seq 重叠/间隙（如 line 6330 expected 100875 got 100873），Web GUI 打开会话历史报 `corrupt session log: seq gap in committed region`，历史永远读不出来。
- 解决办法: 已验证的修复：删除中断点处合成的 `step/end` 与 `turn/end`(reason: interrupted) 两行合成收尾事件后，整个日志 0..119542 完全连续、无需重编号，turn/start=turn/end、step/start=step/end 配平，历史可正常加载。验证方法：用 `@deepseek-ai/dsh-session` 的 `decodeStorageRecord` 按持久化层扫描规则（事件 i 的 seq 必须等于 i）全量重放，无 torn tail、以 turn/end completed 收尾，重压为 zstd（header 帧+单事件帧）后 `readZstdPrefix` 正常读取。根因方向：append 前校验磁盘尾部 seq 与内存游标一致（可同时覆盖跨写者竞争与 write-behind 批量缓冲 flush 竞争两条路径），并补读取侧容错（参考 #496 的 stale-duplicates 恢复思路）。

## #935 # [Feedback] 一个会话的提示词缓存命中率从 ~97% 掉到 ~11% —— 疑因会话中途工具集变化导致前缀缓存失效
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/935
- 分类: qa
- 问题: request header 携带完整 tools（`canonicalHeader` 把 tools 作为 header 一部分），工具集由 registry 每个 step 动态重新组装，会话中途工具注册/注销/作用域限制变化会导致 header 变化（reason: "change"），前缀缓存（system + tools + 历史逐字节一致才命中）整段失效，缓存命中率从 ~97% 掉到 ~11%。
- 解决办法: 安装社区插件 dsh-progressive-tools（npm v0.2.3）：`dsh plugin --profile web add dsh-progressive-tools`；它把非 eager 工具的完整 schema 从每步顶层 tools 数组收起来，稳定保留 `search_tools`、`describe_tools` 等 discovery 入口，动态 registry 的工具只以 name+description 出现在 `search_tools(*)` 结果中，调用前经 `describe_tools` 取精确 schema，工具增删不再让顶层工具表整批变化。另建议方向：会话级工具集快照（首次 request/header 后冻结）、tools 按名称稳定排序、至少保持 turn 内 step 间工具集不变。

## #887 子代理会话的流式工具调用丢失 name 与 callId，执行报 unknown tool ""
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/887
- 分类: qa
- 问题: 子代理（spawn provider，`dsh-subagent-spawn-in-process`）会话中工具调用确定性失败：`tool/call` 事件里 name 与 callId 为空串，执行报 `unknown tool ""`；同环境主循环与 fork provider 均正常，缺陷定位为 spawn 路径特有（spawn driver 给子代理注册了 `structured_output` 捕获工具，子代理工具集比主循环大）。
- 解决办法: 修复方案见 #890：`dsh-llm-deepseek/lib/index.js` L321-322 的 `!== void 0` 守卫不排除空串覆盖，改为一处守卫修复即可同时覆盖 #885 与本报告两个触发面；另建议在 changelog 注明"兼容网关（空串续块 delta）"是触发前提，官方端点用户可能不触发。报告者已在 rc.6 逐点核对四个源码定位点确认方案有效。

## #1305 [Bug] 中断工具运行后迟到的真实结果以陈旧 seq 基准续写，导致日志 seq 重复、历史无法加载
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1305
- 分类: qa
- 问题: 用户中断 bash 工具调用后，崩溃恢复合成收尾（`tool/result` interrupted → `step/end` → `turn/end` interrupted → `session/end-seed`）先落盘，约 10 秒后迟到的真实结果批次用陈旧 seq 基准（95745 而非 95749）续写，产生重复 seq，加载器要求严格连续故判定损坏，历史无法加载。
- 解决办法: 使用讨论中提供的可复用修复脚本 dsh-repair-session-log.mjs：`node dsh-repair-session-log.mjs <path-to-session.jsonl.zstd> [--dry-run]`（依赖 `@deepseek-ai/dsh-session`，按持久化层扫描规则全量重放、删除中断点重叠事件后重压为 zstd 多帧）；原始损坏文件（zstd 多帧）与修复后文件（35 帧）均已本地保留可对比验证。

## #963 [Design/BUG] 动态插件把工具注册进全局作用域：一个会话的工具增删打爆所有会话的提示词缓存
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/963
- 分类: qa
- 问题: 动态插件把工具注册进全局作用域（cordis-dynamic global layer）后，一个会话中工具增删会让所有会话下一次请求的顶层 tools 表整批变化，打爆全部会话的提示词缓存（实测 2 分钟连续几轮工具调用直接泄露 8M 未命中，把 500k 前文 300 步会话的整体命中率拉低到 80%）。
- 解决办法: 社区呈现层插件 dsh-progressive-tools v0.2.3：`dsh plugin --profile web add dsh-progressive-tools`；挂在 profile host plane，对已有和后续 preset 生效。模型侧长期看到一组固定 discovery 入口（search_tools/describe_tools），动态 registry 的普通工具只以 name+description 出现在 `search_tools(*)` 结果中，调用前再经 `describe_tools` 取 schema——全局层新增/注销工具时顶层工具表不跟着整批变化；目录与执行实时读取当前 scoped ToolRuntime，工具消失/受限会被按当前状态处理，policy、approval、guard 仍走原管线。

## #934 无法读取给定的网页
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/934
- 分类: qa
- 问题: Agent 在 Windows 沙箱中无法读取网页：TCP 通、HTTP 明文通，但 TLS/Schannel 报 `SEC_E_NO_CREDENTIALS`（沙箱限制命令进程获取凭据），浏览器不在沙箱内可正常联网；唯一可联网通道 web_search 工具只返回标题和 URL 预览，读不到网页正文。
- 解决办法: 安装 Pi 社区的 `@juicesharp/rpiv-web-tools`（提供独立 `web_fetch` 与 `web_search`，支持 10 种搜索后端），经 pi2dsh 挂到 DSH 后成为模型工具，无需 Agent 在 Windows 沙箱里跑 pwsh/curl：`dsh plugin --profile web add pi2dsh@0.11.0`、`dsh plugin --profile web add @juicesharp/rpiv-web-tools`，重启 DSH 后模型可调用 `web_fetch({ url })` 读取网页正文；公开网页抓取不要求搜索 key，并会拦截私网、loopback 和云元数据地址。真实 DSH runtime 已验证可抓取公网 HTTPS 页面。

## #918 插件写入自定义 session 事件类型会让会话永久无法恢复
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/918
- 分类: qa
- 问题: 第三方插件向第一方 Session log 写入自定义（未知）事件类型后，会话永久无法恢复——`assertEventsSupported()` 拒绝未知且未带 `ignorable: true` 的事件（避免旧 reader 静默跳过必需事件），而公开的 `Session.append(type, data, ...)` 目前没有 writer 入口可以设置 ignorable。
- 解决办法: 短期规避：第三方插件不要把自有的必需状态写进第一方 Session log，先放到插件自有的持久化存储；当前 reader 拒绝时原始数据并未删除（支持的 backend 会在 `SessionFormatUnsupportedError` 中附 raw log 路径），但当前 reader 无法安全重建。不建议直接删检查或把未知事件默认当可忽略（会把可见拒绝变成静默错误重放）。长期方向：为纯信息事件提供受校验的 `ignorable: true` writer surface，required 事件需要跨 composition 稳定的 namespace/schema 契约；回归测试应覆盖 append → flush → 进程重启 → cold load 全链路。

## #175 模型一直连接不上，报错
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/175
- 分类: qa
- 问题: 模型一直连接不上，常见于需要走公司代理的网络环境——Node 的 fetch 默认不读 http_proxy 环境变量；另外用 127.0.0.1 访问 dsh web 会提示 403。
- 解决办法: 1) 启用环境代理启动：`NODE_USE_ENV_PROXY=1 pnpm dsh web --host 127.0.0.1`（或先 `export NODE_USE_ENV_PROXY=1`）；2) 公司网络有网络安全网关时添加证书：`setx NODE_EXTRA_CA_CERTS "<path to crt file>"`；3) 访问地址用 `http://localhost:3080/` 而非 127.0.0.1（后者会 403）。

## #1131 创建插件中断后无法启动
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1131
- 分类: qa
- 问题: 创建插件过程中断后 dsh 无法启动，报错 `Cannot find package '@deepseek-ai/dsh-client-ui-deepseek-pet'`。
- 解决办法: 官方答复：这是直接改源码时引入了找不到的包 `@deepseek-ai/dsh-client-ui-deepseek-pet`，全局搜索该包名，把相关引用删除即可恢复启动。

## #1058 使用llama-server本地部署的deepseek v4 flash 如何在deepseek harness中调整思考强度？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1058
- 分类: qa
- 问题: 使用 llama-server 本地部署的 deepseek-v4-flash，如何在 DSH 中调整"思考强度"（reasoning effort）。
- 解决办法: 官方模型（deepseek-official）：全局默认在 `~/.dsh/settings.yaml` 的 `agent-default-model.reasoningEffort`，取值 `min | low | medium | high | max`，也可在 Web GUI 模型设置页选择，属会话级偏好、修改后新会话生效。llama-server/OpenAI 兼容端点：在 Providers 页的 Custom 表单配 base URL + 模型名；`reasoningEffort` 最终是否透传为请求里的 `reasoning_effort` 取决于对应 LLM adapter 实现（官方 adapter 为 DeepSeek 官方 API 编写，第三方端点不一定映射），llama-server 侧优先调它自己的参数（如 `--reasoning`、`--jinja`、chat template 或温度/采样参数）；能否生效以请求抓包为准。

## #1011 启动后无法配置 api key，也没有提示在哪里配置如何配置
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/1011
- 分类: qa
- 问题: 启动 `npx @deepseek-ai/dsh web` 后不知道在哪里配置 API key，界面没有提示。
- 解决办法: 方式一（推荐）：Web GUI 左下角/设置的 Providers（模型供应商）页，选 deepseek-official（官方）后填 API key，或用自定义 provider 表单接任何 OpenAI 兼容端点（docs/user/guide/providers.md 有截图说明）。方式二（配置文件）：默认模型偏好写 `~/.dsh/settings.yaml`（DSH_HOME 默认 ~/.dsh），如 `agent-default-model: { provider: deepseek-official, model: deepseek-v4-pro, reasoningEffort: max }`；凭据写 `~/.dsh/.credentials.yaml`（程序会引导写入）；环境变量方式支持 `DEEPSEEK_API_KEY`（可选 `DEEPSEEK_BASE_URL`），仓库根目录放 `.env` 也会被读取（见仓库 AGENTS.md 的 Secrets 一节）。

## #972 [BUG] Windows 下 taskkill 阻塞时 dsh web 仍监听 3080，但 WebUI 与 HTTP API 完全无响应
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/972
- 分类: qa
- 问题: Windows 下 `taskkillProcessTree`（packages/subprocess/subprocess-local/src/spawn.ts）用同步 spawnSync 调 taskkill 且没设 timeout，taskkill /T /F 偶尔因杀不掉的子进程卡住，把 Node 主线程整个卡住——事件循环不转，端口仍 LISTENING 但无人 accept，WebUI 与 HTTP API 完全无响应。
- 解决办法: 最小修复：给 spawnSync 加 timeout 封顶阻塞，如 `spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', timeout: 5000 })`（最多卡 5 秒，超时杀掉 taskkill 自己）；根治方案是改异步 spawn 不在主线程同步等子进程（改动较大）。已卡住时的临时救场：在另一个窗口 `taskkill /F /PID <dsh 的 PID> /T`，把卡住的 dsh 进程连同 taskkill.exe 一起干掉，再重启。

## #981 Bug: empty project .env value masks a valid user .env credential (dotenvFallback layer-collapse)
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/981
- 分类: qa
- 问题: 空的 project .env 值（如 `KEY=`）会掩盖有效的 user .env 凭据——`dotenvFallback`（packages/credentials/credentials-local/src/index.ts）用 `getFrom(ref, ['project-env','user-env'])` 按 trust 顺序拿第一个"有值"的，而 launch-environment 把空串当成有值（只跳 undefined），空 project-env 先中选、再被末尾的 `length > 0` 判掉直接返回 undefined，不会落到 user-env。
- 解决办法: 最小改法：逐层判非空，第一个非空才返回——遍历 `['project-env', 'user-env']`，`entry !== undefined && entry.value.length > 0` 即 return；这样空 project-env 被跳过，落到 user-env 的真值。未修复前的临时办法：把 project .env 里那个空占位行删掉或注释，不要留 `KEY=`。

## #946 Alpine Linux (musl) 上 dsh web 因缺少 musl 预编译二进制而启动失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/946
- 分类: qa
- 问题: Alpine Linux (musl) 上 dsh web 启动失败——`node-addon-require-builtin` 只发布 glibc 的包（`-linux-x64-gnu` / `-linux-arm64-gnu`，声明 `libc: glibc`），npm 直接 EBADPLATFORM 跳过，HMR 的 native 兜底没了、又没开 `--expose-internals`，所以启动即炸。
- 解决办法: 等官方出 musl 包之前两条可用：1) 换 glibc 基础镜像/系统（最稳）：Docker 里把 `node:22-alpine` 换成 `node:22`（Debian 系 glibc）；2) 给 node 传 `--expose-internals` 走 flag 路径：`node --expose-internals $(readlink -f $(which dsh)) web`（注意 `--expose-internals` 一般不能通过 NODE_OPTIONS 传，会被 node 拒，要直接挂 node 上）。长期等 `node-addon-require-builtin` 出 musl prebuilt，或官方在 optionalDependencies 补 `-linux-x64-musl` / `-linux-arm64-musl`。

## #929 WSL 中安装不能选择工作区
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/929
- 分类: qa
- 问题: WSL 中安装 dsh 时不能选择工作区。
- 解决办法: 已解决：修改 `~/.dsh/profiles/web/cordis.patch.yml`，禁用原生 directory-picker 并插入浏览器版选择器，改为在浏览器窗口选择工作区：
```
- id: directory-picker
  disabled: true
- insert:
    - id: directory-picker-browse
      name: '@deepseek-ai/dsh-host-directory-picker-browse'
    - id: ui-directory-picker-browse
      name: '@deepseek-ai/dsh-client-ui-directory-picker-browse'
```

## #933 Deepseek Harness 有支持日志 Observability么？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/933
- 分类: qa
- 问题: 用户询问 DeepSeek Harness 是否支持日志可观测性（Observability），希望项目报错能被自动记录分析。
- 解决办法: 支持但默认关闭（隐私优先），需显式配置启用：1) 会话日志本身是结构化可观测数据（session/*.jsonl 含 tool/call、tool/result、request/header、step/start/end、llm/retry 等事件，Web UI 可下载 session.log，`dsh-session-log-export` 提供 /api/session.export 导出）；2) OTel 标准管道：`@deepseek-ai/dsh-session-telemetry-otel` 提供 LoggerProvider + BatchLogRecordProcessor + OTLP/HTTP 日志导出器，三种模式 `FULL`（实时全量）/ `FEEDBACK_ONLY`（仅出现 feedback/record 时按需捕获）/ `DISABLED`（默认），启用需配置 `exporter.url`（完整 OTLP 日志端点，必须 http/https）与 `mode`，属性含 service.name/service.version/匿名 user.id；3) 自动分析报错需插件/prompt 显式接线（可写小插件监听 session/event 的 error 级事件触发分析），Harness 不做隐式假设。

## #799 [Bug] Web UI：设置面板中按 Esc 会连同查看弹窗一起关闭整个设置面板
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/799
- 分类: qa
- 问题: Web UI 设置面板中按 Esc 关闭查看弹窗时，事件冒泡导致整个设置面板也被一并关闭。
- 解决办法: 已有最小、可 cherry-pick 的修复（分支 fix/settings-escape-topmost-dialog，commit 9b62e35e889ce07cf24da44dcdb849c3dab5dbd0）：SettingsPanel 保存自身 dialog ref，收到 document-level Escape 时仅当它仍是 document-order 中最后一个 aria-modal dialog 才关闭，不改 shared Modal；组件回归使用真实 shared Modal，断言第一次 Escape 只关子弹窗、Settings 保持打开、第二次 Escape 才关 Settings。应用：`git cherry-pick 9b62e35e889ce07cf24da44dcdb849c3dab5dbd0`。改动前后已通过 vitest 18 passed、test:gui 3755 tests passed、lint/typecheck/doc-sync 全部通过。

## #53 Windows 平台运行快速模式时，默认调用 Linux 终端命令导致执行失败
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/53
- 分类: qa
- 问题: Windows 上运行快速模式（headless/一次性任务）报 `Error: subprocess-local: terminal inspection is unsupported on platform win32`——`dsh-subprocess-local` 的 `createProcessInspector()` 只实现了 Linux/macOS（官方 README Known Limitations：Terminal process inspection is Linux/macOS only），Windows 上没有实现，快速模式默认走 dsh-bash-local → dsh-subprocess-local 终端/子进程链路初始化 inspector 即崩，与具体命令无关。
- 解决办法: 这是上游未实现的功能而非操作问题：临时绕过——在 Windows 上避免走快速模式/终端类链路，用普通会话 + `tool-pwsh`（PowerShell 工具在 Windows 默认启用，`tool-bash` 在 Windows 被 disabled），让命令执行走普通子进程而非 terminal 检查路径；等官方补充 Windows 进程检查实现后再用快速模式（可给 Known Limitation 点赞/催更排优先级）。

## #412 pnpm install failed on mac
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/412
- 分类: qa
- 问题: mac (M5/arm64) 上 pnpm install 失败——报错要 `@pnpm/exe.darwin-x64`，说明 volta 提供的 pnpm 是 x64 二进制在 Rosetta 下运行，pnpm 11 校验自身 native binary 时在 pnpm-lock.yaml 找不到 `@pnpm/exe` 条目。
- 解决办法: 官方答复：绕开 volta shim——在仓库目录 `corepack enable` 后直接 `pnpm install`（corepack 按 package.json 的 `packageManager` 字段拉对应版本），或 `npm i -g pnpm` 装 JS 实现版再装依赖；若 clone 源码只为用 dsh 而非改它，可装免 Node 安装包（官方 `@deepseek-ai/dsh` npm 包原样 + 官方 Node，mac arm64 原生 DMG/pkg）：https://github.com/codeAnqiang-ma/dsh-installers（背景见 #414）。补充方案：`volta pin node@22.19.0`（node 24 对某些原生模块太新）后再 pnpm install，或 `corepack enable && corepack prepare pnpm@latest --activate`，或 `npm i -g pnpm@9` 跳过 volta 代理；安装坑（Node ≥22.19、zlib 等）见 dsh-handbook 第 2 章：https://github.com/Electricitysheep/dsh-handbook/blob/main/docs/02-quickstart.md 。

<!-- 来源: part-10.md（15 条） -->
## #46 无法启动 dsh // Cannot launch dsh
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/46
- 分类: qa
- 问题: 使用 `npx @deepseek-ai/dsh web` 启动时报错，HMR 服务无法初始化、整个 loader 树加载失败。根因是 Node 启动 flag / 原生模块缺失：`cordis-plugin-hmr` 构造要求 `loader.internal`（来自 `ModuleLoader.fromInternal()`），它只在 Node 带 `--expose-internals` 或能 `require("node-addon-require-builtin")` 时可用；npx 临时安装下原生模块未正确加载，两个 fallback 都失败。
- 解决办法: 按优先级尝试：① 用官方推荐方式全局安装并启动（`npm i -g @deepseek-ai/dsh` 后 `dsh web`），全局安装时 `node-addon-require-builtin` 会被正确构建/放置，`loader.internal` 走 addon fallback 成功；② 若坚持用 npx，加 flag：`NODE_OPTIONS="--expose-internals" npx @deepseek-ai/dsh web`；③ 仍失败则确认 Node 版本 ≥ 22（`fromInternal` 只支持 major ≥ 22）且平台有 `node-addon-require-builtin` 预编译二进制，不满足就升级 Node 或走全局安装。此失败与 `.dsh` 配置/模型无关，属启动环境问题。

## #740 `llm.discoverModels` always fails: "no model discovery is registered" — `registerDiscovery` has no callers in the repo
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/740
- 分类: qa
- 问题: `llm.discoverModels` 总是失败，报 "no model discovery is registered"，仓库内 `registerDiscovery` 无调用者。评论补充两个同类健壮性缺陷：未知工具名（如单下划线 `mcp_kugua_negentropy_dash`）触发前端崩溃（`Cannot read properties of undefined (reading 'prepare')`）而非 "tool not found"；并行工具调用被中断后会话历史永久残缺，之后任何请求都报 `INVALID_REQUEST`（"An assistant message with 'tool_calls' must be followed by tool messages responding to each 'tool_call_id'."），会话报废只能新建。
- 解决办法: 无官方修复，规避方案：在 settings.yaml 中设 `agent-loop.maxParallelToolCalls: 1` 强制串行，可大幅降低并行中断触发概率；会话已报 INVALID_REQUEST 后直接新建会话。建议层面：并行调度被拒绝/中断时要么完整写回所有 tool 消息（含中止标记），要么从历史中原子移除该轮次，或提供 `session.fork` 跳过坏轮次的清理路径。

## #615 所有工具调用失败：Error: unknown tool ""（name 字段丢失为空字符串）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/615
- 分类: qa
- 问题: 所有工具调用失败，报 `Error: unknown tool ""`，工具 name 字段丢失为空字符串。
- 解决办法: 官方 answer 确认根源是第三方 API 中转/代理服务（中转层剥掉了工具名）；评论者标注"已解决"，具体解决方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/725 。

## #694 tool 调用结果为""
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/694
- 分类: qa
- 问题: tool 调用结果为空字符串。
- 解决办法: 评论者标注"已解决"，解决方案见 https://github.com/deepseek-ai/deepseek-harness/discussions/725 。

## #556 Windows 首次 pnpm install 时 lefthook postinstall 报 yaml: invalid leading UTF-8 octet（自愈型 bug，附根因线索）
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/556
- 分类: qa
- 问题: Windows 首次 `pnpm install` 时 lefthook postinstall 报 `yaml: invalid leading UTF-8 octet`，且该错误会自行消失（自愈型）。
- 解决办法: 作者在 fork 上准备了修复候选（分支 `fix/windows-lefthook-first-install`，单 commit `31bf973e33`）：将 `lefthook` 从 `^2.1.9` 升级到 `^2.1.10`（仅改 package.json + pnpm-lock.yaml）。理由：v2.1.9→v2.1.10 的 diff 换用了 `go.yaml.in/yaml/v4`（YAML 库升级）并包含 Windows 二进制扩展修复，是此误导性报错最可能的修复向量。注意：作者声明这是版本升级候选而非已验证修复（报错在报告机器上已自愈、无法复现），建议能在本机复现的用户实测 `lefthook@2.1.10` 确认。

## #280 [BUG] llm-pi-ai 应支持配置 compat.supportsDeveloperRole
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/280
- 分类: qa
- 问题: 自定义 OpenAI 兼容网关（newapi 接 Opencode Go、roxyai.online 等中转）以及 DashScope（百炼）官方兼容端点配 reasoning 模型后，system prompt 被以 `developer` role 发送，上游 400：`unknown variant 'developer'` / `developer is not one of ['system', 'assistant', 'user', 'tool', 'function']`。根因（已验证）：`supportsDeveloperRole` 默认按 baseURL 自动检测（`detectCompat`），非标准网关列表之外的 URL 一律判定为 true；而 `llm-pi-ai` 配置层无法覆盖——`compatProfile` schema 只有 `thinkingFormat`/`supportsReasoningEffort` 两个字段，settings 里写 `supportsDeveloperRole: false` 会被 `resolveModelCompat` 静默丢弃（dsh 0.1.0-rc.6）。
- 解决办法: ① 临时本地补丁（`packages/llm/llm-pi-ai`，两处）：`resolveModelCompat` 透传 `const supportsDeveloperRole = entry.compat?.supportsDeveloperRole;`，并把该字段加入提前 return 的判断与返回的 compat 对象（`...supportsDeveloperRole === void 0 ? {} : { supportsDeveloperRole }`）；schema 的 `compatProfile` 增加 `supportsDeveloperRole: z.boolean()` 字段（与 pi-ai 的 `OpenAICompletionsCompat` 对齐）。② 较干净的 workaround：起一个 API gateway，把请求中的 `developer role` patch 成 `system role`。③ 附带修复线索：pi-ai 内置 catalog 的 qwen-token-plan 条目已显式 `"supportsDeveloperRole": false`，把 `dashscope.aliyuncs.com` 加入 `detectCompat` 的 non-standard 判定可对齐内置行为。

## #81 发现一个DSH沙箱导致的pytest生成文件无法访问，进而导致的pytest产生错误的问题
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/81
- 分类: qa
- 问题: DSH 沙箱下 pytest 生成的临时文件无法访问，导致 pytest 报错。根因（已定位并端到端复现）：Python（UCRT）的 `os.mkdir(path, 0o700)`——tempfile.mkdtemp / pytest tmp_path 的标准路径——会把 POSIX mode 翻译成显式安全描述符 [SYSTEM/Administrators/OWNER RIGHTS 完全控制]，丢弃父目录继承（含 workspace capability SID）；WRITE_RESTRICTED 令牌的交集检查在该目录找不到任何 restricting SID 的 ACE，连创建进程自己都被拒（WinError 5 / Errno 13）。对照实验锁定 mode 是唯一变量（0o700 自锁、0o777 正常继承）。
- 解决办法: 完整复现、根因与修复方案（workspace 补授协调器，与 #401 同缺口）见 https://github.com/deepseek-ai/deepseek-harness/discussions/463 。

## #339 Bug: 无法识别/claude/skill下面的软链接的skill
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/339
- 分类: qa
- 问题: 无法识别 `/claude/skill` 下以软链接形式存在的 skill。
- 解决办法: 经对照实验（0.1.0-rc.6，Windows 11，Node v24），按 `<root>/<skill>/SKILL.md` 标准布局 + 有效链接（如 `mklink /J` junction），`listDir` + `dsh-skill-filesystem` provider 发现均正常（主路径对每个子条目做 `realpath` 跟随 reparse point/symlink + `stat`，Node 回退路径也显式跟随），rc.6 上无法复现"无法识别"。常见误区：dsh 只扫描 root 的**直接子项**（`<root>/<skill>/SKILL.md` 或 `<root>/<name>.md`）；若 root 指向 Claude Code 的 `~/.claude/skills`（其布局是 `<category>/<skill>/SKILL.md` 两级），无论是否软链接都不会被发现——需要把 root 配到具体 skill 所在层级，或用 `customSkillDirs` 逐级列出。

## #437 Ask: 端口转发跨host后工作记录显示缺失
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/437
- 分类: qa
- 问题: 通过 nestsh 端口转发跨 host 访问后，工作记录不显示、功能全部不可用。根因：`dsh-client-connection` 的 `isTrustedApiRequest` 对每个 `/api` 请求做四重检查，Host 不是 loopback（127.0.0.0/8、::1、localhost）且不在 `trustedHosts` 内 → 全部 403（DNS-rebinding 防御）；转发以 `Host: 192.168.137.1:4090` 送达服务端，于是所有 `/api/*` 返回裸 `forbidden`。与 #313 是同一围栏的两种触发面（已在 rc.6 实测：非 loopback → 403，loopback → 200）。
- 解决办法: 在 profile patch 里给 `client-connection` 配置 `trustedHosts`（authority 形式，精确 `host:port` 或裸 host 匹配任意端口）：
  ```yaml
  - id: client-connection
    config:
      trustedHosts:
        - 192.168.137.1:4090
  ```
  （用 `dsh web --patch <文件>` 或写入 `cordis.patch.yml`；手机与 PC 直接同网段访问时用 PC 的局域网 IP + dsh 端口。）注意：特权方法（`settings.*`、`credentials.*`、`host.pickDirectory`、`agentPreset.*`、`llm.discoverModels`）即使配了 `trustedHosts` 仍被钉死在 loopback + 同源（这些面无鉴权层，只对宿主机开放）；会话浏览、对话、工作记录不受此限。

## #291 Undefined behaviour when headless hits an approval-required tool
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/291
- 分类: qa
- 问题: headless 遇到需要审批（approval）的工具时行为未定义——标题猜测会挂起。
- 解决办法: 在 0.1.0-rc.6 上实测（本地 OpenAI 兼容端点）：① 默认（不组合任何 answerer，`cordis.patch.yml` 为 `[]`）时 headless 是 fail-closed 且不挂起——越权写被沙箱拒绝、模型以 `sandbox_permissions: danger-full-access` 重试后 approval 服务找不到 answerer，ask 以 `unavailable` 定案（`ctx.approval.request` 文档化的 fail-closed），agent 报告拒绝并正常结束（exit 0，60s），无静默失败、无部分写入；② 组合一个注册 `approval/request` listener 的插件（约 30 行 answerer，返回 `allowed-once` / `rejected`）即可让 headless 完全无人值守，两种路径都正确决策（allowed-once → 文件创建；rejected → 不创建），harness 双向写出 `approval/asked` + `approval/decided` 审计事件，并发两个会话也无串扰；③ 真正的挂起风险在 web profile：`api-proxy.ts` 为宿主拥有的每个 agent 注册 answerer（而非仅代理 agent）。

## #160 在wsl下的ubuntu安装，工作区只能是/root目录里面的，不能选root目录外面的文件夹。
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/160
- 分类: qa
- 问题: WSL Ubuntu 下工作区选择器只能看到 /root 目录内的文件夹，无法选择 /root 外部的目录。
- 解决办法: 原因是服务以 root 身份、HOME=/root 启动，目录浏览器默认定位到 Host 进程家目录（`os.homedir()` 即 /root）。用正确的家目录重启服务：`HOME=XXXXX pnpm dsh web`。

## #302 自定义provider不支持reasoning effort选项吗？
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/302
- 分类: qa
- 问题: 自定义 provider 的模型没有 reasoning effort 档位选项。原因：未声明 `reasoningEfforts` 时只会尝试继承该 provider 已安装的 catalog 条目，手工声明的第三方 route 通常没有可继承条目，模型不带 `reasoning` metadata，composer 不渲染 Effort 菜单。
- 解决办法: 在具体 model entry 的 `reasoningEfforts` 下声明档位映射——左边是 DSH 标准档位 ID（`off/minimal/low/medium/high/xhigh/max`），右边是实际发送给上游接口的 wire value（不同可映射，如 `low: light`、`xhigh: extra_high`）：
  ```yaml
  llm-pi-ai:
    providers:
      my-gateway:
        apiKeyEnv: MY_GATEWAY_API_KEY
        api: openai-responses
        baseURL: https://gateway.example/v1
        models:
          - id: my-reasoning-model
            name: My Reasoning Model
            input: [text, image]
            reasoningEfforts:
              low: low
              medium: medium
              high: high
              xhigh: xhigh
              max: max
  ```
  验证：选择档位发一条新消息后，session log 的 `request/header` 应出现 `"reasoningEffort": "high"`；配置后需刷新页面并在新请求上验证（旧请求不会追溯更新）。注意：`compat.supportsReasoningEffort` 只用于 `openai-completions` 的兼容分发，`openai-responses` 不靠它启用菜单。

## #296 本轮运行失败rename is not defined
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/296
- 分类: qa
- 问题: 会话运行报 `rename is not defined`。
- 解决办法: 修改 `@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js`，把 `publishNewFileWin32` 改为使用 fs.rename，并在 `fs/promises` 的 import 中补上 rename：
  ```javascript
  // 原来
  import { link, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, stat, truncate } from "node:fs/promises";
  // 修改
  import { link, mkdir, mkdtemp, open, readFile, readdir, realpath, rename, rm, stat, truncate } from "node:fs/promises";
  ```

## #324 无法选中工作区
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/324
- 分类: qa
- 问题: 无法选中工作区。
- 解决办法: 官方答复指出可能原因是路径上有中文或其他非 ASCII 语言符号；将工作区路径改为不含中文/非 ASCII 字符的路径后重试。

## #171 Windows PowerShell 7.6.4 下 npm install 出现 npm warn deprecated node-domexception@1.0.0
- 链接: https://github.com/deepseek-ai/deepseek-harness/discussions/171
- 分类: qa
- 问题: Windows PowerShell 下 `npm install` 出现 `npm warn deprecated node-domexception@1.0.0` 警告（Node v24.15.0、v24.19.0 均复现）。
- 解决办法: 更新到新版 Node 即可解决。
