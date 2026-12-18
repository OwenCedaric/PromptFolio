import { PagesContext, jsonResponse } from '../../../server/cf';
import { handleAiPost } from '../../../server/ai';

export const onRequestPost = (context: PagesContext) =>
  handleAiPost(context, async (generate, body) => {
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!content) return jsonResponse({ error: 'Content is required' }, 400);

    const text = await generate({
      prompt: `Summarize the purpose of the following prompt in one concise paragraph suitable for a gallery description:\n\n${content}`,
    });
    return jsonResponse({ text });
  });
