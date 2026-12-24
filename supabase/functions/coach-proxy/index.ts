import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

const ALLOWED_ORIGINS = new Set([
  'https://zashun.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

const GEMINI_CASCADE = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
];

const ALLOWED_GEMINI_MODELS = new Set(GEMINI_CASCADE);

const ALLOWED_GROQ_VOICES = new Set([
  'hannah',
  'autumn',
  'diana',
  'daniel',
  'austin',
  'troy',
]);

const ALLOWED_GEMINI_VOICES = new Set([
  'Aoede',
  'Kore',
  'Leda',
  'Puck',
  'Charon',
]);

function corsHeaders(req: Request): HeadersInit {
  const origin = req.headers.get('origin') ?? '';
  const allowed = ALLOWED_ORIGINS.has(origin)
    ? origin
    : 'https://zashun.github.io';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Expose-Headers': 'Retry-After, X-Fallback-Model',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  req: Request,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

function isRetryableStatus(status: number): boolean {
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

interface GeminiPayload {
  system_instruction?: { parts?: Array<{ text?: string }> };
  contents?: Array<{
    role?: string;
    parts?: Array<{ text?: string }>;
  }>;
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
  };
}

/**
 * Fallback to Groq Llama 3.3 70B when all Google Gemini models hit 429/503.
 * Returns a Gemini-compatible response envelope so the frontend works seamlessly.
 */
async function fallbackChatWithGroq(
  groqKey: string,
  payload: GeminiPayload,
): Promise<{ ok: boolean; status: number; bodyText: string }> {
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> =
    [];

  const sysText = payload.system_instruction?.parts
    ?.map((p) => p.text ?? '')
    .join('\n')
    .trim();

  const wantsJson =
    payload.generationConfig?.responseMimeType === 'application/json';

  if (sysText) {
    messages.push({
      role: 'system',
      content: wantsJson ? `${sysText}\n\nRespond strictly with valid JSON.` : sysText,
    });
  } else if (wantsJson) {
    messages.push({
      role: 'system',
      content: 'Respond strictly with valid JSON.',
    });
  }

  for (const item of payload.contents ?? []) {
    const content = (item.parts ?? []).map((p) => p.text ?? '').join('\n').trim();
    if (!content) continue;
    messages.push({
      role: item.role === 'model' ? 'assistant' : 'user',
      content,
    });
  }

  const groqBody: Record<string, unknown> = {
    model: 'llama-3.3-70b-versatile',
    messages,
    temperature: payload.generationConfig?.temperature ?? 0.7,
    max_tokens: wantsJson
      ? 1024
      : (payload.generationConfig?.maxOutputTokens ?? 240),
  };

  if (wantsJson) {
    groqBody.response_format = { type: 'json_object' };
  }

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(groqBody),
  });

  if (!resp.ok) {
    return { ok: false, status: resp.status, bodyText: await resp.text() };
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const replyText = data.choices?.[0]?.message?.content?.trim() ?? '';

  const wrapped = JSON.stringify({
    candidates: [
      {
        content: {
          parts: [{ text: replyText }],
        },
      },
    ],
  });

  return { ok: true, status: 200, bodyText: wrapped };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }

  if (req.method === 'GET') {
    return jsonResponse({ ok: true, service: 'english-coach-proxy', v: 2 }, 200, req);
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, req);
  }

  const origin = req.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse({ error: 'Origin not allowed' }, 403, req);
  }

  const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
  const groqKey = Deno.env.get('GROQ_API_KEY') ?? '';
  const contentType = req.headers.get('content-type') ?? '';

  // Multipart form upload -> Groq Whisper STT
  if (contentType.includes('multipart/form-data')) {
    if (!groqKey) {
      return jsonResponse({ error: 'GROQ_API_KEY missing on server' }, 500, req);
    }
    const incoming = await req.formData();
    const file = incoming.get('file');
    if (!(file instanceof File)) {
      return jsonResponse({ error: 'Missing audio file' }, 400, req);
    }

    const forward = new FormData();
    forward.append('file', file);
    forward.append('model', 'whisper-large-v3-turbo');
    forward.append('language', 'en');
    forward.append('response_format', 'json');
    forward.append('temperature', '0');

    const upstream = await fetch(
      'https://api.groq.com/openai/v1/audio/transcriptions',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: forward,
      },
    );

    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        ...corsHeaders(req),
        'Content-Type':
          upstream.headers.get('content-type') ?? 'application/json',
      },
    });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, req);
  }

  const action = body.action;

  if (action === 'gemini') {
    if (!geminiKey && !groqKey) {
      return jsonResponse({ error: 'API keys missing on server' }, 500, req);
    }

    const primaryModel =
      typeof body.model === 'string' && ALLOWED_GEMINI_MODELS.has(body.model)
        ? body.model
        : 'gemini-2.5-flash';

    const modelsToTry = geminiKey
      ? [primaryModel, ...GEMINI_CASCADE.filter((m) => m !== primaryModel)]
      : [];

    const payload = (body.payload ?? {}) as GeminiPayload;
    let lastStatus = 503;
    let lastText = '{"error":{"message":"Upstream unavailable"}}';

    for (const candidateModel of modelsToTry) {
      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          candidateModel,
        )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );

      const text = await upstream.text();
      if (upstream.ok) {
        return new Response(text, {
          status: 200,
          headers: {
            ...corsHeaders(req),
            'Content-Type': 'application/json',
            'X-Fallback-Model': candidateModel,
          },
        });
      }

      lastStatus = upstream.status;
      lastText = text;
      if (!isRetryableStatus(upstream.status)) {
        break;
      }
    }

    // Third-tier fallback: Groq Llama 3.3 70B when Google Gemini is temporarily exhausted
    if (groqKey && isRetryableStatus(lastStatus)) {
      const groqRes = await fallbackChatWithGroq(groqKey, payload);
      if (groqRes.ok) {
        return new Response(groqRes.bodyText, {
          status: 200,
          headers: {
            ...corsHeaders(req),
            'Content-Type': 'application/json',
            'X-Fallback-Model': 'groq:llama-3.3-70b-versatile',
          },
        });
      }
    }

    return new Response(lastText, {
      status: lastStatus,
      headers: {
        ...corsHeaders(req),
        'Content-Type': 'application/json',
      },
    });
  }

  if (action === 'tts-groq') {
    if (!groqKey) {
      return jsonResponse({ error: 'GROQ_API_KEY missing on server' }, 500, req);
    }
    const input = typeof body.input === 'string' ? body.input.trim() : '';
    if (!input || input.length > 200) {
      return jsonResponse(
        { error: 'Invalid input length (1..200 chars required)' },
        400,
        req,
      );
    }
    const voice =
      typeof body.voice === 'string' && ALLOWED_GROQ_VOICES.has(body.voice)
        ? body.voice
        : 'hannah';

    const upstream = await fetch('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'canopylabs/orpheus-v1-english',
        voice,
        input,
        response_format: 'wav',
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      const extra: Record<string, string> = {};
      const retryAfter = upstream.headers.get('retry-after');
      if (retryAfter) extra['Retry-After'] = retryAfter;
      return new Response(errText, {
        status: upstream.status,
        headers: {
          ...corsHeaders(req),
          'Content-Type': 'application/json',
          ...extra,
        },
      });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...corsHeaders(req),
        'Content-Type': upstream.headers.get('content-type') ?? 'audio/wav',
      },
    });
  }

  if (action === 'tts-gemini') {
    if (!geminiKey) {
      return jsonResponse({ error: 'GEMINI_API_KEY missing on server' }, 500, req);
    }
    const textInput = typeof body.text === 'string' ? body.text.trim() : '';
    if (!textInput || textInput.length > 1000) {
      return jsonResponse(
        { error: 'Invalid text length (1..1000 chars required)' },
        400,
        req,
      );
    }
    const voice =
      typeof body.voice === 'string' && ALLOWED_GEMINI_VOICES.has(body.voice)
        ? body.voice
        : 'Aoede';

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(
        geminiKey,
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: textInput }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice },
              },
            },
          },
        }),
      },
    );

    const text = await upstream.text();
    const extra: Record<string, string> = {};
    const retryAfter = upstream.headers.get('retry-after');
    if (retryAfter) extra['Retry-After'] = retryAfter;
    return new Response(text, {
      status: upstream.status,
      headers: {
        ...corsHeaders(req),
        'Content-Type': 'application/json',
        ...extra,
      },
    });
  }

  return jsonResponse({ error: 'Unknown action' }, 400, req);
});
