import { PagesContext, jsonResponse } from '../../../server/cf';
import { handleAiPost } from '../../../server/ai';

export const onRequestPost = (context: PagesContext) =>
  handleAiPost(context, async (generate, body) => {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!title && !description) return jsonResponse({ error: 'Title or description is required' }, 400);

    const text = await generate({
      prompt: `Generate a list of 5 relevant tags for a prompt with the Title: "${title}" and Description: "${description}". Return the tags as a JSON array of strings.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'ARRAY',
        items: { type: 'STRING' },
      },
    });
    return new Response(text || '[]', {
      headers: { 'Content-Type': 'application/json' },
    });
  });
