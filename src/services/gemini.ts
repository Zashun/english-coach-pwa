import type { ChatMessage, FeedbackResult, Scenario } from '../types';
import { isProxyConfigured, PROXY_URL } from './proxy';

export interface GeminiModelOption {
  id: string;
  label: string;
  hint: string;
}

export const GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash (Empfohlen)',
    hint: 'Schnell, sehr natürlich, ideal für Alltag & Feedback',
  },
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash Lite',
    hint: 'Besonders schnell & sparsam im Free Tier',
  },
  {
    id: 'gemini-2.0-flash',
    label: 'Gemini 2.0 Flash',
    hint: 'Solide Alternative falls 2.5 ausgelastet ist',
  },
];

const FALLBACK_CASCADE = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
];

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function getEndpoint(model: string, apiKey: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
}

function formatGeminiError(status: number, bodyMessage?: string): Error {
  if (status === 400 && bodyMessage?.toLowerCase().includes('api key')) {
    return new Error(
      'Der Gemini-API-Key scheint ungültig zu sein. Bitte in den Einstellungen prüfen.',
    );
  }
  if (status === 401 || status === 403) {
    return new Error(
      'Kein Zugriff auf Gemini. Bitte prüfe deinen API-Key in den Einstellungen.',
    );
  }
  if (status === 404) {
    return new Error(
      'Das gewählte Gemini-Modell ist gerade nicht verfügbar. Wähle in den Einstellungen ein anderes Modell (z. B. Gemini 2.5 Flash Lite).',
    );
  }
  if (status === 429) {
    return new Error(
      'Das kostenlose KI-Limit ist kurzzeitig erreicht. Bitte warte einen kurzen Moment.',
    );
  }
  return new Error(
    `KI-Fehler (${status})${bodyMessage ? `: ${bodyMessage.slice(0, 140)}` : ''}`,
  );
}

function isRetryableOverload(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function callGemini(
  apiKey: string,
  model: string,
  payload: Record<string, unknown>,
): Promise<string> {
  const useProxy = !apiKey.trim() && isProxyConfigured();

  if (!useProxy && !apiKey.trim()) {
    throw new Error(
      'Bitte trage zuerst deinen kostenlosen Gemini-API-Key in den Einstellungen ein.',
    );
  }

  // Proxy handles multi-model Gemini + Groq Llama 3.3 70B fallback server-side in a single roundtrip
  if (useProxy) {
    let response: Response;
    try {
      response = await fetch(PROXY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'gemini', model, payload }),
      });
    } catch {
      throw new Error(
        'Der Sprach-Server konnte nicht erreicht werden. Prüfe deine Internetverbindung.',
      );
    }

    const data = (await response.json().catch(() => ({}))) as GeminiResponse;
    if (!response.ok) {
      throw formatGeminiError(response.status, data.error?.message);
    }

    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!text) {
      throw new Error(
        'Die KI hat keine Antwort zurückgegeben. Bitte versuche es noch einmal.',
      );
    }
    return text;
  }

  // Direct-key mode: cascade across distinct Gemini free-tier model buckets on 429/503
  const modelsToTry = [
    model,
    ...FALLBACK_CASCADE.filter((m) => m !== model),
  ];

  let lastError: Error | null = null;

  for (const candidateModel of modelsToTry) {
    let response: Response;
    try {
      response = await fetch(getEndpoint(candidateModel, apiKey), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error(
        'Gemini konnte nicht erreicht werden. Prüfe deine Internetverbindung.',
      );
    }

    const data = (await response.json().catch(() => ({}))) as GeminiResponse;

    if (response.ok) {
      const text = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim();

      if (text) return text;
      lastError = new Error(
        'Gemini hat keine Antwort zurückgegeben. Bitte versuche es noch einmal.',
      );
      continue;
    }

    lastError = formatGeminiError(response.status, data.error?.message);
    if (!isRetryableOverload(response.status)) {
      throw lastError;
    }
  }

  throw (
    lastError ??
    new Error('Gemini ist gerade ausgelastet. Bitte versuche es gleich noch einmal.')
  );
}

export async function sendConversationTurn(params: {
  apiKey: string;
  model: string;
  scenario: Scenario;
  messages: ChatMessage[];
}): Promise<string> {
  const systemText = [
    params.scenario.systemPrompt,
    '',
    'Conversation guidelines (IMPORTANT):',
    '- The user is a German native speaker at CEFR B1 level practicing natural everyday spoken English.',
    '- Speak naturally at a comfortable B1/B2 level using real everyday phrases and contractions (e.g., "I\'d", "that\'s", "sounds lovely").',
    '- Stay completely in character and keep the conversation flowing smoothly.',
    '- DO NOT interrupt to correct grammar or vocabulary errors during the conversation—feedback comes later.',
    '- If the user writes something slightly awkward but understandable, simply respond warmly and naturally.',
    '- Keep replies concise and conversational: 2 to 3 short spoken sentences (around 20–50 words).',
    '- Usually end with one natural, easy-to-answer follow-up question.',
    '- Output plain spoken text ONLY: no markdown, no asterisks, no bullet points, no emojis, no stage directions.',
  ].join('\n');

  const contents = params.messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }));

  const raw = await callGemini(params.apiKey, params.model, {
    system_instruction: {
      parts: [{ text: systemText }],
    },
    contents,
    generationConfig: {
      temperature: 0.85,
      maxOutputTokens: 220,
    },
  });

  return raw.replace(/\*\*/g, '').replace(/\*/g, '').trim();
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export async function generateFeedback(params: {
  apiKey: string;
  model: string;
  scenario: Scenario;
  messages: ChatMessage[];
}): Promise<FeedbackResult> {
  const transcript = params.messages
    .map((m) => `${m.role === 'assistant' ? 'Coach' : 'Lernende'}: ${m.text}`)
    .join('\n');

  const prompt = [
    `Du bist ein freundlicher, ermutigender Englisch-Coach für eine deutsche Muttersprachlerin (ca. Niveau B1).`,
    `Analysiere dieses Übungsgespräch aus dem Szenario "${params.scenario.title}" (${params.scenario.partnerRole}).`,
    '',
    'Gesprächsprotokoll:',
    transcript,
    '',
    'Erstelle eine wertschätzende, konkrete Auswertung auf DEUTSCH (nur die englischen Beispielsätze auf Englisch) exakt als JSON mit diesen Feldern:',
    '1. "summary": 1–2 motivierende Sätze Gesamtfazit auf Deutsch.',
    '2. "strengths": Array aus 2–3 kurzen Strings, was richtig gut lief (auf Deutsch, mit Bezug auf das Gesagte).',
    '3. "naturalPhrases": Array aus 2–3 Objekten mit {"insteadOf": "...", "sayRather": "...", "explanationDe": "..."} ("Statt X sagt man eher Y"). Beziehe dich direkt auf Sätze der Lernenden.',
    '4. "corrections": Array aus 0–4 Objekten mit {"original": "...", "corrected": "...", "explanationDe": "..."} für konkrete Grammatik- oder Wortwahl-Korrekturen. Wenn kaum Fehler gemacht wurden, zeige nur 1 hilfreichen Feinschliff oder ein leeres Array [].',
    '',
    'Wichtig: Formuliere alle Erklärungen klar, freundlich, ohne Fachjargon und auf Deutsch. Keine übermäßige Strenge!',
  ].join('\n');

  const schema = {
    type: 'OBJECT',
    properties: {
      summary: { type: 'STRING' },
      strengths: {
        type: 'ARRAY',
        items: { type: 'STRING' },
      },
      naturalPhrases: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            insteadOf: { type: 'STRING' },
            sayRather: { type: 'STRING' },
            explanationDe: { type: 'STRING' },
          },
          required: ['insteadOf', 'sayRather', 'explanationDe'],
        },
      },
      corrections: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            original: { type: 'STRING' },
            corrected: { type: 'STRING' },
            explanationDe: { type: 'STRING' },
          },
          required: ['original', 'corrected', 'explanationDe'],
        },
      },
    },
    required: ['summary', 'strengths', 'naturalPhrases', 'corrections'],
  };

  const raw = await callGemini(params.apiKey, params.model, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  });

  let parsed: Partial<FeedbackResult>;
  try {
    parsed = JSON.parse(stripJsonFences(raw)) as Partial<FeedbackResult>;
  } catch {
    throw new Error(
      'Das Feedback konnte nicht gelesen werden. Bitte versuche es noch einmal.',
    );
  }

  return {
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Toll gemacht! Du hast das Gespräch aktiv geführt.',
    strengths: Array.isArray(parsed.strengths)
      ? parsed.strengths.filter(
          (s): s is string => typeof s === 'string' && s.trim().length > 0,
        )
      : [],
    naturalPhrases: Array.isArray(parsed.naturalPhrases)
      ? parsed.naturalPhrases.filter(
          (p) =>
            p &&
            typeof p.insteadOf === 'string' &&
            typeof p.sayRather === 'string' &&
            typeof p.explanationDe === 'string',
        )
      : [],
    corrections: Array.isArray(parsed.corrections)
      ? parsed.corrections.filter(
          (c) =>
            c &&
            typeof c.original === 'string' &&
            typeof c.corrected === 'string' &&
            typeof c.explanationDe === 'string',
        )
      : [],
  };
}

export async function testGeminiConnection(
  apiKey: string,
  model: string,
): Promise<string> {
  return callGemini(apiKey, model, {
    contents: [
      {
        role: 'user',
        parts: [{ text: 'Reply with only the word OK.' }],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 16,
    },
  });
}
