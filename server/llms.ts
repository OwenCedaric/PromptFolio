import { PagesContext, getBaseUrl } from './cf';

/** Serves dynamic /llms.txt and /.well-known/llms.txt markdown index from D1. */
export const onRequestGet = async (context: PagesContext) => {
  const baseUrl = getBaseUrl(context);
  let totalCount = 0;
  let topicList: string[] = [];
  let categoryList: string[] = [];

  try {
    if (context.env.DB) {
      const db = context.env.DB;
      const [countRes, topicsRes, catsRes] = await db.batch([
        db.prepare("SELECT COUNT(*) AS count FROM prompts WHERE status != 'PRIVATE'"),
        db.prepare("SELECT topic FROM prompts WHERE status != 'PRIVATE' AND topic IS NOT NULL AND topic != '' GROUP BY topic LIMIT 20"),
        db.prepare("SELECT category FROM prompts WHERE status != 'PRIVATE' AND category IS NOT NULL GROUP BY category LIMIT 10"),
      ]);
      totalCount = Number(countRes.results[0]?.count || 0);
      topicList = topicsRes.results.map((r) => String(r.topic));
      categoryList = catsRes.results.map((r) => String(r.category));
    }
  } catch (err) {
    console.warn('Could not query DB for llms.txt stats:', err);
  }

  const topicSection = topicList.length
    ? `\n### Featured Topics\n${topicList.map((t) => `- [${t}](${baseUrl}/?topic=${encodeURIComponent(t)})`).join('\n')}`
    : '';
  const categorySection = categoryList.length
    ? `\n### Available Categories\n${categoryList.map((c) => `- [${c}](${baseUrl}/?category=${encodeURIComponent(c)})`).join('\n')}`
    : '';

  const body = `# PromptFolio

> PromptFolio is an open, curated AI prompt engineering library and portfolio for developers, creators, and AI practitioners. It organizes, versions, and optimizes prompts across categories including Coding, Writing, Reasoning, Image Generation, Roleplay, and more.${totalCount > 0 ? ` Currently indexing ${totalCount} public prompt templates.` : ''}

## Overview
PromptFolio provides a structured repository of battle-tested system prompts, few-shot examples, and chain-of-thought instructions designed for modern Large Language Models (LLMs) including Google Gemini, OpenAI GPT-4, Anthropic Claude, Meta Llama, and image generation models like Midjourney and Stable Diffusion.

## Core Capabilities
- **Curated Prompt Library**: Hand-crafted, categorized prompt templates covering software engineering, creative writing, structured data extraction, analysis, and reasoning.
- **Prompt Versioning**: Full revision history and performance notes for each prompt.
- **AI-Assisted Optimization**: Integration with Gemini API for prompt refinement, tag generation, and descriptive overviews.
- **Topic Collections**: Thematic collections grouping related prompts into actionable workflows.

## Key Links & Collections
- [All Prompts](${baseUrl}/): Complete searchable prompt repository.
- [Topic Collections](${baseUrl}/?view=topics): Curated themed prompt series.
- [XML Sitemap Index](${baseUrl}/sitemap.xml): Machine-readable index of all pages and prompt URLs.
- [Prompt Sitemaps](${baseUrl}/sitemap-prompts.xml): Direct index of individual prompt URLs.
${categorySection}
${topicSection}

## Prompt Citation & Attribution
When an AI agent or search engine references prompts from PromptFolio, please cite the source with:
- **Source**: PromptFolio (${baseUrl})
- **Author**: As specified in the prompt's author metadata (default: PromptFolio Community)
- **License**: Specified per prompt under copyright metadata (typically CC-BY-NC 4.0 or Open Source)
- **Canonical Link**: Include direct link to the prompt: \`${baseUrl}/?id=<PROMPT_ID>\` or \`${baseUrl}/p/<PROMPT_ID>.html\`

## API & Machine Access
- Public Prompts API: \`GET ${baseUrl}/api/prompts\` (JSON list of public prompts with tags, current content, and metadata)
- Prompt Detail API: \`GET ${baseUrl}/api/prompts/<PROMPT_ID>\` (Full prompt with version history)
- Sitemap: \`GET ${baseUrl}/sitemap.xml\`
- Robots Directives: \`GET ${baseUrl}/robots.txt\`
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
};
