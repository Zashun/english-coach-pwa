import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

const ALLOWED_ORIGINS = new Set([
  'https://zashun.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
]);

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
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  req: Request,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }

  if (req.method === 'GET') {
    return jsonResponse({ ok: true, service: 'english-coach-proxy' }, 200, req);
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
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
      },
    });
  }

  // JSON requests -> Gemini chat/feedback, Groq TTS, or Gemini TTS
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, req);
  }

  const action = body.action;

  if (action === 'gemini') {
    if (!geminiKey) {
      return jsonResponse({ error: 'GEMINI_API_KEY missing on server' }, 500, req);
    }
    const requestedModel =
      typeof body.model === 'string' && ALLOWED_GEMINI_MODELS.has(body.model)
        ? body.model
        : 'gemini-2.5-flash';

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        requestedModel,
      )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body.payload ?? {}),
      },
    );

    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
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
      return new Response(errText, {
        status: upstream.status,
        headers: {
          ...corsHeaders(req),
          'Content-Type': 'application/json',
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
    return new Response(text, {
      status: upstream.status,
      headers: {
        ...corsHeaders(req),
        'Content-Type': 'application/json',
      },
    });
  }

  return jsonResponse({ error: 'Unknown action' }, 400, req);
});
