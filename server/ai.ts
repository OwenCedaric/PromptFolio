import { GoogleGenAI } from '@google/genai';
import { PagesContext, jsonResponse, parseJsonBody, requireAuth } from './cf';

export async function handleAiPost(
  context: PagesContext,
  run: (ai: GoogleGenAI, model: string, body: Record<string, unknown>) => Promise<Response>
): Promise<Response> {
  const authError = requireAuth(context);
  if (authError) return authError;
  const apiKey = context.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.startsWith('${')) return jsonResponse({ error: 'AI service not configured' }, 503);
  const body = await parseJsonBody(context.request);
  if (!body) return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  try {
    const ai = new GoogleGenAI({ apiKey });
    const cfg = context.env.GEMINI_MODEL;
    return await run(ai, cfg && !cfg.startsWith('${') ? cfg : 'gemini-3-flash-preview', body);
  } catch (err) {
    console.error('AI handler error:', err);
    return jsonResponse({ error: 'AI request failed' }, 502);
  }
}
