import { PagesContext, jsonResponse, parseJsonBody, requireAuth } from './cf';

export interface GenerateOptions {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  responseMimeType?: string;
  responseSchema?: Record<string, unknown>;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
}

/** Authenticates AI POST requests and passes a lightweight Gemini REST caller to the handler. */
export async function handleAiPost(
  context: PagesContext,
  run: (
    generate: (opts: GenerateOptions) => Promise<string>,
    body: Record<string, unknown>
  ) => Promise<Response>
): Promise<Response> {
  const authError = requireAuth(context);
  if (authError) return authError;
  const apiKey = context.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.startsWith('${')) {
    return jsonResponse({ error: 'AI service not configured' }, 503);
  }
  const body = await parseJsonBody(context.request);
  if (!body) return jsonResponse({ error: 'Invalid JSON request body' }, 400);

  const cfg = context.env.GEMINI_MODEL;
  const model = cfg && !cfg.startsWith('${') ? cfg : 'gemini-3-flash-preview';

  const generate = async (opts: GenerateOptions): Promise<string> => {
    const generationConfig: Record<string, unknown> = {};
    if (opts.temperature !== undefined) generationConfig.temperature = opts.temperature;
    if (opts.responseMimeType) generationConfig.responseMimeType = opts.responseMimeType;
    if (opts.responseSchema) generationConfig.responseSchema = opts.responseSchema;

    const payload: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    };
    if (opts.systemInstruction) {
      payload.systemInstruction = { parts: [{ text: opts.systemInstruction }] };
    }
    if (Object.keys(generationConfig).length > 0) {
      payload.generationConfig = generationConfig;
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as GeminiResponse;
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    return parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('');
  };

  try {
    return await run(generate, body);
  } catch (err) {
    console.error('AI handler error:', err);
    return jsonResponse({ error: 'AI request failed' }, 502);
  }
}
