import type {
  CefrLevel,
  ChatMessage,
  FeedbackResult,
  FeedbackScores,
  PracticeMode,
  Scenario,
} from '../types';
import { calculateSessionXp, CEFR_ORDER } from './progress';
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
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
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

  const modelsToTry = [model, ...FALLBACK_CASCADE.filter((m) => m !== model)];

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
    new Error(
      'Gemini ist gerade ausgelastet. Bitte versuche es gleich noch einmal.',
    )
  );
}

export interface ConversationTurnResult {
  replyText: string;
  completedMissionIndices: number[];
}

function parseConversationTurnReply(
  raw: string,
  validIndices: Set<number>,
): ConversationTurnResult {
  const completed = new Set<number>();
  const tagRegex = /\s*\[{1,2}\s*MISSIONS_DONE\s*:([^\]]*)\]{1,2}\s*/gi;

  const cleaned = raw
    .replace(tagRegex, (_match, list: string) => {
      const nums = list.match(/\d+/g) ?? [];
      for (const n of nums) {
        const idx = Number(n);
        if (validIndices.has(idx)) {
          completed.add(idx);
        }
      }
      return ' ';
    })
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    replyText: cleaned,
    completedMissionIndices: Array.from(completed).sort((a, b) => a - b),
  };
}

export async function sendConversationTurn(params: {
  apiKey: string;
  model: string;
  scenario: Scenario;
  messages: ChatMessage[];
  completedMissionIndices?: number[];
}): Promise<ConversationTurnResult> {
  const alreadyDone = new Set(params.completedMissionIndices ?? []);
  const openMissions = (params.scenario.missions ?? [])
    .map((text, idx) => ({ idx, text }))
    .filter((m) => !alreadyDone.has(m.idx));
  const validOpenIndices = new Set(openMissions.map((m) => m.idx));

  const missionTrackingLines =
    openMissions.length > 0
      ? [
          '',
          'Hidden goal tracker (NEVER mention this to the user in your spoken reply):',
          'Remaining conversation goals the user wants to practice (0-based index):',
          ...openMissions.map((m) => `${m.idx}: ${m.text}`),
          'If the user has clearly and genuinely fulfilled one or more of these remaining goals in their messages so far (even with small grammar mistakes), append ONE machine tag on a new line at the very end of your response: [[MISSIONS_DONE: 0]] (or comma-separated like [[MISSIONS_DONE: 0, 2]]). If none were newly fulfilled, do NOT append the tag.',
        ]
      : [];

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
    ...missionTrackingLines,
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
      maxOutputTokens: 260,
    },
  });

  return parseConversationTurnReply(raw, validOpenIndices);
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

function clampScore(value: unknown, fallback = 75): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeCefr(value: unknown, overallScore: number): CefrLevel {
  if (typeof value === 'string') {
    const clean = value.trim().toUpperCase().replace(/\s+/g, '') as CefrLevel;
    if (CEFR_ORDER.includes(clean)) return clean;
  }
  if (overallScore >= 90) return 'B2+';
  if (overallScore >= 80) return 'B2';
  if (overallScore >= 70) return 'B1+';
  if (overallScore >= 58) return 'B1';
  return 'A2';
}

export async function generateFeedback(params: {
  apiKey: string;
  model: string;
  scenario: Scenario;
  messages: ChatMessage[];
  practiceMode: PracticeMode;
}): Promise<FeedbackResult> {
  const transcript = params.messages
    .map((m) => `${m.role === 'assistant' ? 'Coach' : 'Lernende'}: ${m.text}`)
    .join('\n');

  const userTurns = params.messages.filter((m) => m.role === 'user').length;
  const isVoice = params.practiceMode === 'voice';
  const missions = params.scenario.missions ?? [];

  const modeCriteria = isVoice
    ? 'Dies war eine GESPROCHENE Übung (Spracherkennung/Transkript – ignoriere fehlende Satzzeichen oder kleine Hörfehler der Transkription!). Bewerte vor allem Flüssigkeit, Natürlichkeit im gesprochenen Alltag, Reaktionsfähigkeit und verständliche Wortwahl.'
    : 'Dies war eine SCHRIFTLICHE Übung (Text-Chat). Bewerte neben Natürlichkeit und Wortwahl auch Klarheit, Satzbau, Rechtschreibung und Groß-/Kleinschreibung freundlich mit.';

  const missionPromptBlock =
    missions.length > 0
      ? [
          '',
          'Szenario-Ziele (prüfe ehrlich, wie viele davon die Lernende im Gespräch umgesetzt hat):',
          ...missions.map((m, idx) => `${idx + 1}. ${m}`),
          `7. "missionsCompleted": ganze Zahl von 0 bis ${missions.length}.`,
        ]
      : [];

  const prompt = [
    `Du bist ein freundlicher, ermutigender Englisch-Coach für eine deutsche Muttersprachlerin (ca. Niveau B1).`,
    `Analysiere dieses Übungsgespräch aus dem Szenario "${params.scenario.title}" (${params.scenario.partnerRole}).`,
    modeCriteria,
    '',
    'Gesprächsprotokoll:',
    transcript,
    '',
    'Erstelle eine wertschätzende, faire Auswertung auf DEUTSCH (nur die englischen Beispielsätze auf Englisch) exakt als JSON:',
    '1. "summary": 1–2 motivierende Sätze Gesamtfazit auf Deutsch.',
    '2. "strengths": Array aus 2–3 kurzen Strings, was richtig gut lief.',
    '3. "naturalPhrases": Array aus 2–3 Objekten {"insteadOf": "...", "sayRather": "...", "explanationDe": "..."} ("Statt X sagt man eher Y").',
    '4. "corrections": Array aus 0–4 Objekten {"original": "...", "corrected": "...", "explanationDe": "..."} für konkrete Grammatik- oder Wortwahl-Korrekturen (oder [] wenn kaum Fehler).',
    '5. "scores": Objekt mit fairen, realistischen Punkten 0–100 (typische gute B1-Leistung liegt bei 70–85, B2 bei 82–92):',
    '   - "naturalness": Natürlichkeit & Alltags-Klang',
    '   - "grammarVocab": Grammatik & Wortwahl',
    `   - "fluency": ${isVoice ? 'Gesprächsfluss & Reaktionsfreude' : 'Ausdruck & Klarheit'}`,
    '   - "overall": Gesamtwert 0–100',
    '6. "estimatedCefr": Einer der exakten Werte "A2", "B1", "B1+", "B2", "B2+" oder "C1".',
    ...missionPromptBlock,
    '',
    'Wichtig: Formuliere alle Erklärungen klar, freundlich, ohne Fachjargon und auf Deutsch.',
  ].join('\n');

  const schemaProperties: Record<string, unknown> = {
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
    scores: {
      type: 'OBJECT',
      properties: {
        overall: { type: 'NUMBER' },
        naturalness: { type: 'NUMBER' },
        grammarVocab: { type: 'NUMBER' },
        fluency: { type: 'NUMBER' },
      },
      required: ['overall', 'naturalness', 'grammarVocab', 'fluency'],
    },
    estimatedCefr: {
      type: 'STRING',
      enum: CEFR_ORDER,
    },
  };

  const requiredFields = [
    'summary',
    'strengths',
    'naturalPhrases',
    'corrections',
    'scores',
    'estimatedCefr',
  ];

  if (missions.length > 0) {
    schemaProperties.missionsCompleted = { type: 'NUMBER' };
    requiredFields.push('missionsCompleted');
  }

  const schema = {
    type: 'OBJECT',
    properties: schemaProperties,
    required: requiredFields,
  };

  const raw = await callGemini(params.apiKey, params.model, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.35,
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

  const naturalness = clampScore(parsed.scores?.naturalness, 76);
  const grammarVocab = clampScore(parsed.scores?.grammarVocab, 74);
  const fluency = clampScore(parsed.scores?.fluency, 78);
  const overall = clampScore(
    parsed.scores?.overall,
    Math.round((naturalness + grammarVocab + fluency) / 3),
  );

  const scores: FeedbackScores = {
    overall,
    naturalness,
    grammarVocab,
    fluency,
  };

  const estimatedCefr = normalizeCefr(parsed.estimatedCefr, overall);
  const missionsTotal = missions.length;
  const missionsCompleted =
    missionsTotal > 0
      ? Math.max(
          0,
          Math.min(
            missionsTotal,
            Math.round(Number(parsed.missionsCompleted) || 0),
          ),
        )
      : 0;
  const missionBonusXp =
    missionsTotal > 0
      ? missionsCompleted === missionsTotal
        ? 15
        : missionsCompleted * 5
      : 0;

  const baseXp = calculateSessionXp({
    mode: params.practiceMode,
    userTurns,
    overallScore: overall,
  });
  const xpEarned = baseXp + missionBonusXp;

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
    scores,
    estimatedCefr,
    xpEarned,
    ...(missionsTotal > 0
      ? { missionsCompleted, missionsTotal, missionBonusXp }
      : {}),
  };
}

export interface CustomScenarioDraft {
  partnerRole: string;
  systemPrompt: string;
  openingLine: string;
  tipDe: string;
}

export async function generateCustomScenarioDraft(params: {
  apiKey: string;
  model: string;
  title: string;
  descriptionDe: string;
  partnerRoleDe: string;
  level: string;
}): Promise<CustomScenarioDraft> {
  const fallback: CustomScenarioDraft = {
    partnerRole: params.partnerRoleDe.trim() || 'Friendly English-speaking partner',
    systemPrompt: `You are playing the role of "${params.partnerRoleDe.trim() || 'a friendly conversation partner'}" in this everyday scenario: "${params.title}". Context (German): ${params.descriptionDe}. Target level: ${params.level}. Stay warmly in character and keep the conversation flowing naturally.`,
    openingLine:
      "Hello! Lovely to talk with you today. How can I help you get started?",
    tipDe: 'Tipp: Sprich einfach frei drauflos – Feedback bekommst du danach auf Deutsch.',
  };

  if (!params.apiKey.trim() && !isProxyConfigured()) {
    return fallback;
  }

  const prompt = [
    'Erstelle ein realistisches Englisch-Rollenspiel-Szenario für eine deutsche Muttersprachlerin.',
    `Titel: ${params.title}`,
    `Situation (Deutsch): ${params.descriptionDe}`,
    `Rolle des Gesprächspartners: ${params.partnerRoleDe || 'Freundliche Person in dieser Situation'}`,
    `Ziel-Niveau: ${params.level}`,
    '',
    'Gib exakt ein JSON-Objekt mit diesen Feldern zurück:',
    '- "partnerRole": kurze englische Rollenbeschreibung (max. 8 Wörter)',
    '- "systemPrompt": englischer System-Prompt (2–3 Sätze, mit natürlichem Vornamen für die Rolle)',
    '- "openingLine": ein sehr natürlicher, freundlicher englischer Eröffnungssatz (1–2 Sätze, reiner Sprechtext)',
    '- "tipDe": 1 kurzer, hilfreicher Formulierungstipp auf Deutsch (mit englischem Phrasenbeispiel)',
  ].join('\n');

  const schema = {
    type: 'OBJECT',
    properties: {
      partnerRole: { type: 'STRING' },
      systemPrompt: { type: 'STRING' },
      openingLine: { type: 'STRING' },
      tipDe: { type: 'STRING' },
    },
    required: ['partnerRole', 'systemPrompt', 'openingLine', 'tipDe'],
  };

  try {
    const raw = await callGemini(params.apiKey, params.model, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.6,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    });
    const parsed = JSON.parse(stripJsonFences(raw)) as Partial<CustomScenarioDraft>;
    return {
      partnerRole:
        typeof parsed.partnerRole === 'string' && parsed.partnerRole.trim()
          ? parsed.partnerRole.trim()
          : fallback.partnerRole,
      systemPrompt:
        typeof parsed.systemPrompt === 'string' && parsed.systemPrompt.trim()
          ? parsed.systemPrompt.trim()
          : fallback.systemPrompt,
      openingLine:
        typeof parsed.openingLine === 'string' && parsed.openingLine.trim()
          ? parsed.openingLine.trim()
          : fallback.openingLine,
      tipDe:
        typeof parsed.tipDe === 'string' && parsed.tipDe.trim()
          ? parsed.tipDe.trim()
          : fallback.tipDe,
    };
  } catch {
    return fallback;
  }
}

export async function translateTextWithGemini(params: {
  apiKey: string;
  model: string;
  text: string;
}): Promise<string> {
  return callGemini(params.apiKey, params.model, {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Übersetze diesen englischen Satz kurz und natürlich ins Deutsche. Gib nur die Übersetzung zurück:\n\n${params.text}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 200,
    },
  });
}

export interface PhraseHelpResult {
  simpleEn: string;
  naturalEn: string;
  tipDe: string;
}

export async function getPhraseHelp(params: {
  apiKey: string;
  model: string;
  germanQuery: string;
  scenario: Scenario;
}): Promise<PhraseHelpResult> {
  const prompt = [
    `Eine deutsche Englisch-Lernende (B1) steckt im Szenario "${params.scenario.title}" fest und fragt:`,
    `"Wie sage ich auf Englisch: ${params.germanQuery}"`,
    '',
    'Gib exakt ein JSON-Objekt mit diesen drei Feldern zurück:',
    '- "simpleEn": eine einfache, klare englische Formulierung',
    '- "naturalEn": eine sehr natürliche, muttersprachliche Alltags-Formulierung',
    '- "tipDe": ein ganz kurzer deutscher Hinweis (max. 1 Satz)',
  ].join('\n');

  const schema = {
    type: 'OBJECT',
    properties: {
      simpleEn: { type: 'STRING' },
      naturalEn: { type: 'STRING' },
      tipDe: { type: 'STRING' },
    },
    required: ['simpleEn', 'naturalEn', 'tipDe'],
  };

  const raw = await callGemini(params.apiKey, params.model, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.35,
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  });

  const parsed = JSON.parse(stripJsonFences(raw)) as Partial<PhraseHelpResult>;
  if (!parsed.simpleEn && !parsed.naturalEn) {
    throw new Error('Formulierungshilfe konnte nicht geladen werden.');
  }

  return {
    simpleEn: (parsed.simpleEn ?? parsed.naturalEn ?? '').trim(),
    naturalEn: (parsed.naturalEn ?? parsed.simpleEn ?? '').trim(),
    tipDe: (parsed.tipDe ?? 'Beide Varianten passen gut im Alltag.').trim(),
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
