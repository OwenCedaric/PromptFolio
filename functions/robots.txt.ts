export const onRequestGet = async (context: any) => {
    const url = new URL(context.request.url);
    const baseUrl = `${url.protocol}//${url.host}`;

    const robots = `# Search Engine Optimization (SEO) & AI Generative Engine Optimization (GEO)
User-agent: *
Allow: /
Allow: /llms.txt
Allow: /.well-known/llms.txt

# Explicitly allow AI Search Engines & Retrieval Crawlers (GEO)
User-agent: GPTBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-Web
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: Amazonbot
Allow: /

User-agent: Bytespider
Allow: /

User-agent: cohere-ai
Allow: /

User-agent: meta-externalagent
Allow: /

User-agent: facebookexternalhit
Allow: /

# Sitemaps
Sitemap: ${baseUrl}/sitemap.xml
Sitemap: ${baseUrl}/sitemap-prompts.xml
Sitemap: ${baseUrl}/sitemap-categories.xml
Sitemap: ${baseUrl}/sitemap-topics.xml
Sitemap: ${baseUrl}/sitemap-authors.xml
Sitemap: ${baseUrl}/sitemap-tags.xml
Sitemap: ${baseUrl}/sitemap-library.xml
Sitemap: ${baseUrl}/sitemap-topic-directory.xml
`;

    return new Response(robots, {
        headers: { 
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=86400"
        },
    });
};
