# dsh-docs-knowledge

DeepSeek Harness 官方文档知识库插件：把 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) 的官方文档（docs/ 目录）总结为内置中文知识库，提供三个模型可调用工具，让 agent 在写插件、查扩展点、查配置项时无需联网翻文档。

## 功能

| 工具 | 用途 |
| --- | --- |
| `ds_docs_index` | 列出知识库全部章节（id + 标题 + 一句话定位） |
| `ds_docs_search` | 关键词全文检索，返回 Top-K 章节的一页纸总结与关键点 |
| `ds_docs_read` | 按 id 阅读某一章节的完整总结（含术语表与可操作清单） |

## 知识库内容

覆盖 DSH 官方 docs/ 全部文档的中文总结（**33 个条目，2026-09-02 基于官方 master `4e84901e`（dsh-v0.1.2-alpha.4）同步**）：

- 根文档 18 篇（architecture、cordis-primer、rescope、**capability-seams**、tool-execution-pipeline、agent-lifecycle、defensive-patterns、glossary、web-styling、graph-atlas、**module-graph**、api-gateway、event-producer-consumer、**persistence-catalog**、testing、development、config-catalog、tool-catalog）
- 子目录 7 组（cordis-api 核心 API、cordis-tutorial 七章路线、cookbook 扩展烹饪书、**i18n 双语机制**、subsystems 52 子系统索引（含 **agent-team** Agent Teams 页、0.1.2 新增 conversation/slots/todo/web-client/webhook）、user 用户指南与第一个插件、postmortem 四篇事故复盘）
- **agent-team**：rc.8 新增的 Agent Teams 实验协调域（隐式 Lead、命名持久成员、持久邮箱、共享任务板，默认禁用）
- **upstream-rc7**：官方 master 在 `dsh@0.1.0-rc.7` 前后的关键变更（图片附件、replay、设置、持久 Bash、SDK 模型可见面）
- **upstream-rc8**：官方 master 在 `dsh@0.1.0-rc.8` 的关键变更（Agent Teams、SQLite v2、多模态、可安装子代理、持久 PowerShell、文件/会话引用、pi-ai compat）
- **upstream-0.1.1**：官方 master 在 `dsh@0.1.1-rc.2`（含 rc.1）的关键变更（授权/凭据记录、统一图片管线、Files API 图片上传、会话投影 host/client 分离、沙箱 PID namespace、Web 多行提问等）
- **upstream-0.1.2**：官方 master 在 `dsh@0.1.2-alpha.1` 的关键变更（APIProxy 移除与 @Remote 网关统一、Code Mode 更名 PTC mode、子代理模型选择、DeepSeek 官方适配器 wire 扩展、Webhook 子系统、会话视图工程拆分、Python SDK Windows x64、WebFetch 公网默认启用等）
- **upstream-0.1.2-alpha.2**：官方 master 在 `dsh@0.1.2-alpha.2` 的关键变更（ctx.remote 统一失败词汇、插件清单按 agent preset 分组、SessionEvent ignorable 保留、Web 连接恢复控制、Turn 统计 pill、util/deque 线性 drain、Windows 原子替换重试等）
- **upstream-0.1.2-alpha.4**：官方 master 在 `dsh@0.1.2-alpha.4`（含中间 alpha.3）的关键变更（**Session.events 移除**→snapshotEvents/seq/eventAt 读取 API、JSONL-only 会话持久化（SQLite 会话库 compatibility cut）、SessionSeq/SessionLogOffset 品牌、PTC 无通用 workflow 工具、base Web 抓取默认开启、回合产出文件行、设置页插件卡 keyed slot 等）
- **issues-solutions**：官方 Discussions 问题与解决办法索引（265 条记录，见 `docs/issues-solutions.md`）

知识库源文件：`src/knowledge.ts`（由 docs 总结生成）。重建方式：`npx -y -p typescript tsc -p tsconfig.build.json`。

## 安装

```sh
dsh plugin --profile web add link:/path/to/dsh-docs-knowledge
dsh web   # 重启生效
```

## 安装前置：依赖解析陷阱（重要）

本插件按 link: 方式安装时（dsh plugin add link:...），**插件文件位于 profile 目录树之外**，Node ESM 从插件自身目录向上解析 import，profile 顶层 hoisted 的依赖对它不可见；且 profile 的 pnpm-workspace.yaml 默认 autoInstallPeers: false，peer 依赖不会自动安装。

因此**首次构建后必须在插件目录自装一次依赖**：

```sh
cd dsh-docs-knowledge
pnpm install
pnpm run build   # tsc 构建 lib/
```

装完后插件目录出现 node_modules（含 @deepseek-ai/dsh-tools 与 schemastery），再执行 dsh plugin add link: 并重启。

## 配置

无需配置。插件无状态、只读，知识库编译进产物。

## issues 问题与解决办法记录

官方仓库 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) 禁止创建 issue（`Issue creation is restricted`），用户问题反馈集中在 **Discussions**（共 2095 条：General 980 / Q&A 244 / Ideas 440 / Show Your Plugins 428 等）。

`docs/issues-solutions.md` 收录 **265 条**「有明确问题描述 + 可操作解决办法」的记录（2026-08-15 抓取）。官方 master 的同步基线、变更摘要与证据链接见 [`UPSTREAM.md`](UPSTREAM.md) 和 `upstream-0.1.2-alpha.4`/`upstream-0.1.2-alpha.2`/`upstream-0.1.1`/`upstream-rc8`/`upstream-rc7` 条目，覆盖：

- 工具崩溃族（`@deepseek-ai/dsh-tools` 双副本 Symbol 分裂 → prepare undefined，约 15 条）
- 会话日志损坏与恢复（约 12 条）
- Windows 专项（koffi 目录选择器崩溃、沙箱 TLS、spill 目录清理，约 30 条）
- 端口占用与启动失败（约 15 条）
- 图片上传/识图（pi2dsh 伴生路由）、子代理模型指定（pi-subagents）
- 信任围栏 403、插件安装依赖陷阱、第三方模型配置、成本与缓存等

知识库中对应索引条目：`ds_docs_read` id=`issues-solutions`。重新抓取：修改 `.tmp-discussions/` 下的抓取/筛选脚本后按流程重跑。

## Model Experience

### Request surface and condition

#### What the model sees

三个工具通过 `ctx.tools` 注册，其 name / description / parameters 自动进入系统提示的工具目录。`ds_docs_read` 与 `ds_docs_search` 的返回内容（render 输出）直接进入模型上下文。

#### Token effect

条件性：工具仅在模型显式调用时产生 token；description 约 60~120 token 常驻工具目录。知识库正文（约 15k 中文字）不注入系统提示，仅按需经工具返回。

#### KV Cache effect

工具目录随注册保持前缀稳定；插件不修改系统提示前缀，不影响已有前缀复用。知识库数据变化（升级插件）不会导致 KV Cache 失效——工具 schema 与描述不变时前缀一致。

## Known Limitations and Deferred Work

- **静态知识库** — 文档总结随插件版本发布；DSH 官方文档更新后需重新生成 `src/knowledge.ts` 并重装插件。Deferred：按需拉取远程文档（需要网络与版本钉扎）。
- **检索是字面匹配** — `ds_docs_search` 用大小写不敏感的子串命中打分，无语义向量检索。Deferred：嵌入向量检索。
- **中文为主** — 总结以中文撰写，英文查询命中率依赖关键词表。Deferred：双语关键词补全。

## License

MIT
