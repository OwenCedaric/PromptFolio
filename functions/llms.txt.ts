interface Env {
  DB: any;
  SITE_URL?: string;
}

export const onRequestGet = async (context: any) => {
  const url = new URL(context.request.url);
  const baseUrl = context.env.SITE_URL || `${url.protocol}//${url.host}`;

  let totalCount = 0;
  let topicList: string[] = [];
  let categoryList: string[] = [];

  try {
    if (context.env.DB) {
      const countRes = await context.env.DB.prepare(
        "SELECT COUNT(*) as count FROM prompts WHERE status != 'PRIVATE'"
      ).first();
      totalCount = (countRes?.count as number) || 0;

      const topicsRes = await context.env.DB.prepare(
        "SELECT DISTINCT topic FROM prompts WHERE status != 'PRIVATE' AND topic IS NOT NULL AND topic != '' LIMIT 20"
      ).all();
      topicList = (topicsRes?.results || []).map((r: any) => r.topic);

      const catsRes = await context.env.DB.prepare(
        "SELECT DISTINCT category FROM prompts WHERE status != 'PRIVATE' AND category IS NOT NULL LIMIT 10"
      ).all();
      categoryList = (catsRes?.results || []).map((r: any) => r.category);
    }
  } catch (e) {
    console.warn("Could not query DB for llms.txt stats:", e);
  }

  const topicSection = topicList.length > 0
    ? `\n### Featured Topics\n` + topicList.map(t => `- [${t}](${baseUrl}/?topic=${encodeURIComponent(t)})`).join('\n')
    : '';

  const categorySection = categoryList.length > 0
    ? `\n### Available Categories\n` + categoryList.map(c => `- [${c}](${baseUrl}/?category=${encodeURIComponent(c)})`).join('\n')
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
- Public Prompts API: \`GET ${baseUrl}/api/prompts\` (JSON array of public prompts with versions, tags, and metadata)
- Sitemap: \`GET ${baseUrl}/sitemap.xml\`
- Robots Directives: \`GET ${baseUrl}/robots.txt\`
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
};
