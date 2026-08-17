import { defineTool } from '@deepseek-ai/dsh-tools'
import { KNOWLEDGE, getKnowledge, searchKnowledge } from './knowledge.js'

/** 最小宿主接口：运行时由 DSH 按 inject 声明注入，这里只声明用到的部分 */
interface DocsHostContext {
  tools: {
    register(def: ReturnType<typeof defineTool>): void
  }
}

export const name = 'docs-knowledge'

export const inject = ['tools']

export function apply(ctx: DocsHostContext) {
  // 注册三个模型工具：全文搜索 / 主题阅读 / 目录索引
  ctx.tools.register(defineTool({
    name: 'ds_docs_search',
    description: 'Search the built-in DeepSeek Harness (DSH) documentation knowledge base: official docs summaries (27 sections) plus 265 recorded issues-with-solutions from the official Discussions. Use this BEFORE and DURING any DSH-related work: writing/installing/fixing plugins, extension points, config keys, CLI commands, or troubleshooting DSH errors, failures, crashes and problems (session loss or corruption, tool crashes like "prepare undefined", port conflicts, sandbox/403 issues, Windows problems, image upload, subagent model selection, etc.). Supports natural-language queries in Chinese or English; returns ranked matching sections with summary and key points. Call ds_docs_read for full detail after a hit.',
    parameters: {
      query: { type: 'string', required: true, description: 'Search query in Chinese or English, e.g. "如何注册一个工具", "register a tool", "extension point", "配置模型". Natural questions work too.' },
      limit: { type: 'number', description: 'Max results, default 5' },
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          matches: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                summary: { type: 'string' },
                points: { type: 'array', items: { type: 'string' } },
              },
              additionalProperties: false,
            },
            required: true,
          },
        },
        additionalProperties: false,
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.matches.length === 0
          ? 'No matching documentation sections. Try shorter keywords (e.g. "工具" or "tool"), or use ds_docs_index to list available topics.'
          : value.matches.map((m) => '## ' + m.title + ' (id: ' + m.id + ')\n' + m.summary).join('\n\n'),
      }],
    },
    async execute(args) {
      const limit = Math.min(Math.max(args.limit ?? 5, 1), 10)
      const matches = searchKnowledge(args.query, limit).map((r) => {
        const entry = getKnowledge(r.id)!
        return { id: entry.id, title: entry.title, summary: entry.summary, points: entry.points }
      })
      return { matches }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'ds_docs_read',
    description: 'Read one full section of the built-in DeepSeek Harness documentation knowledge base by id. Call this after ds_docs_search to load the complete detail of a matched section.',
    parameters: {
      id: { type: 'string', required: true, description: 'Section id from ds_docs_search results or ds_docs_index' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args) {
      const entry = getKnowledge(args.id)
      if (!entry) {
        return 'Unknown section id: ' + args.id + '. Available: ' + KNOWLEDGE.map((e) => e.id).join(', ')
      }
      return '# ' + entry.title + '\n\n> ' + entry.pitch + '\n\n## 一页纸总结\n\n' + entry.summary
        + '\n\n## 关键点\n\n' + entry.points.map((p, i) => (i + 1) + '. ' + p).join('\n')
        + '\n\n## 全文\n\n' + entry.content
    },
  }))

  ctx.tools.register(defineTool({
    name: 'ds_docs_index',
    description: 'List all sections of the built-in DeepSeek Harness documentation knowledge base with id, title and one-line pitch. Call this first when you do not know which section to read.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        properties: {
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', required: true },
                title: { type: 'string', required: true },
                pitch: { type: 'string' },
              },
              additionalProperties: false,
            },
            required: true,
          },
        },
        additionalProperties: false,
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.sections.map((s) => '- ' + s.id + ': ' + s.title + ' — ' + s.pitch).join('\n'),
      }],
    },
    async execute() {
      return { sections: KNOWLEDGE.map((e) => ({ id: e.id, title: e.title, pitch: e.pitch })) }
    },
  }))
}
