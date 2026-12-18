import { PagesContext, jsonResponse } from '../../../server/cf';
import { handleAiPost } from '../../../server/ai';

export const onRequestPost = (context: PagesContext) =>
  handleAiPost(context, async (generate, body) => {
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) return jsonResponse({ error: 'Prompt is required' }, 400);

    const text = await generate({
      prompt,
      systemInstruction:
        'You are an expert Prompt Engineer. Your goal is to take a rough prompt and refine it into a high-quality, detailed system instruction or prompt for an LLM. Ensure clarity, context, and specific constraints. Return ONLY the refined prompt text.',
      temperature: 0.7,
    });
    return jsonResponse({ text });
  });
