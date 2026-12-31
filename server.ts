import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared Gemini client for Vision and structured extraction
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for Gemini 3.8 TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const ALLOWED_CATEGORIES = new Set([
  'Kerala',
  'Economy',
  'Environment',
  'Culture',
  'Science',
  'World',
  'General',
]);

const ALLOWED_LEVELS = new Set(['Beginner', 'Intermediate', 'Advanced']);
const ALLOWED_POS = new Set(['Noun', 'Verb', 'Adjective', 'Adverb', 'Phrase']);
const ALLOWED_PRACTICE_TYPES = new Set(['speaking', 'writing', 'reporting', 'comprehension']);

const MAX_IMAGES_PER_REQUEST = 6;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_TTS_CHARS = 1200;

// Lightweight in-memory per-IP rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getClientKey(req: Request, route: string): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || 'unknown';
  return `${route}:${ip}`;
}

function ensureApiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        'Gemini API key is not configured yet. Please select or add one in Settings > Secrets.',
    });
    return false;
  }
  return true;
}

function mapGeminiError(error: unknown, fallback: string): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'API quota reached. Wait a moment or check your billing tier in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'The requested Gemini model endpoint was unavailable. Please try again.',
    };
  }
  return { status: 500, message: fallback };
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const transient =
        msg.includes('503') ||
        msg.includes('502') ||
        msg.includes('500') ||
        msg.includes('deadline') ||
        msg.includes('fetch failed');
      if (!transient || i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 450 * (i + 1)));
    }
  }
  throw lastError;
}

function cleanStr(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    lessonNumber: {
      type: 'integer',
      description: 'Detected lesson number from the book (1 to 100), or 0 if not visible.',
    },
    lessonLabel: {
      type: 'string',
      description: 'Concise lesson label if visible, e.g. "Lesson 1: Bikes Recovered", else empty string.',
    },
    titleEn: {
      type: 'string',
      description: 'News headline in clear English.',
    },
    titleMl: {
      type: 'string',
      description: 'Accurate news headline in Malayalam script.',
    },
    source: {
      type: 'string',
      description: 'Detected book, newspaper, or publication name if visible, else "News Study Book".',
    },
    category: {
      type: 'string',
      enum: ['Kerala', 'Economy', 'Environment', 'Culture', 'Science', 'World', 'General'],
    },
    level: {
      type: 'string',
      enum: ['Beginner', 'Intermediate', 'Advanced'],
    },
    summaryEn: {
      type: 'string',
      description: 'One-sentence English summary of the news item.',
    },
    svoSentences: {
      type: 'array',
      description: 'Exactly 4 very short, simple Subject + Verb + Object English sentences (4 to 9 words each) with natural Malayalam meanings.',
      items: {
        type: 'object',
        properties: {
          en: { type: 'string', description: 'Short simple Subject + Verb + Object English sentence.' },
          ml: { type: 'string', description: 'Simple Malayalam meaning.' },
        },
        required: ['en', 'ml'],
      },
    },
    sentences: {
      type: 'array',
      description: 'Full parallel reader news sentences (up to 16 sentences) aligned between English and Malayalam from the article.',
      items: {
        type: 'object',
        properties: {
          en: { type: 'string', description: 'Full sentence in clear English.' },
          ml: { type: 'string', description: 'Matching full sentence in natural Malayalam script.' },
        },
        required: ['en', 'ml'],
      },
    },
    vocabulary: {
      type: 'array',
      description: 'Complete list of vocabulary words from the pages (up to 20 items). Include English word, simple English definition, Malayalam meaning, transliteration, and 1 example sentence.',
      items: {
        type: 'object',
        properties: {
          wordEn: { type: 'string', description: 'English vocabulary word or phrase.' },
          definitionEn: { type: 'string', description: 'Simple, learner-friendly English definition.' },
          meaningMl: { type: 'string', description: 'Natural Malayalam meaning.' },
          wordMl: { type: 'string', description: 'Same Malayalam word/meaning in Malayalam script.' },
          transliteration: { type: 'string', description: 'Romanized pronunciation guide for the Malayalam word.' },
          partOfSpeech: {
            type: 'string',
            enum: ['Noun', 'Verb', 'Adjective', 'Adverb', 'Phrase'],
          },
          exampleEn: { type: 'string', description: 'One clear example sentence in English.' },
          exampleMl: { type: 'string', description: 'Malayalam translation of the example sentence.' },
        },
        required: [
          'wordEn',
          'definitionEn',
          'meaningMl',
          'wordMl',
          'transliteration',
          'partOfSpeech',
          'exampleEn',
          'exampleMl',
        ],
      },
    },
    vocabTip: {
      type: 'string',
      description: 'A practical Vocabulary Building Technique note for remembering these words (word roots, grouping, collocations, or prefixes/suffixes).',
    },
    grammarInsights: {
      type: 'array',
      description: '2 to 3 key tense patterns, SVO sentence structures, or grammar rules used in the article, explained simply in Malayalam with examples.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short grammar rule title in English, e.g. "Simple Past Tense".' },
          pattern: { type: 'string', description: 'Formula or structure, e.g. "Subject + V2 + Object".' },
          explanationMl: { type: 'string', description: 'Clear, gentle explanation in simple Malayalam.' },
          exampleEn: { type: 'string', description: 'Example sentence from the news article in English.' },
          exampleMl: { type: 'string', description: 'Malayalam meaning of the example.' },
        },
        required: ['title', 'pattern', 'explanationMl', 'exampleEn', 'exampleMl'],
      },
    },
    grammarNote: {
      type: 'string',
      description: 'One concise grammar or phrasing tip useful for English-Malayalam learners.',
    },
    practiceItems: {
      type: 'array',
      description: 'Extracted Practice Area questions (Speaking, Writing / "Be the reporter", "Speak for 1 minute", comprehension) AND their Model Answers from the Answer Key page if visible. If none visible, generate 2 helpful speaking & writing prompts with model answers.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['speaking', 'writing', 'reporting', 'comprehension'],
          },
          label: {
            type: 'string',
            description: 'Short label like "Speak for 1 minute", "Be the reporter", or "Writing Practice".',
          },
          questionEn: { type: 'string', description: 'Question or prompt in English.' },
          questionMl: { type: 'string', description: 'Simple Malayalam translation or hint for the question.' },
          modelAnswerEn: { type: 'string', description: 'Model answer from the Answer Key page, or a clean 3-5 sentence sample answer.' },
        },
        required: ['type', 'label', 'questionEn', 'questionMl', 'modelAnswerEn'],
      },
    },
    visualPrompt: {
      type: 'string',
      description: 'A concise 1-sentence editorial photo description depicting the main real-world scene or topic of this news article.',
    },
    suggestedImageKey: {
      type: 'string',
      enum: ['solar-ferry', 'monsoon-farms', 'kochi-metro', 'reading-desk'],
      description: 'Best matching built-in editorial cover image key for this news topic.',
    },
  },
  required: [
    'lessonNumber',
    'lessonLabel',
    'titleEn',
    'titleMl',
    'source',
    'category',
    'level',
    'summaryEn',
    'svoSentences',
    'sentences',
    'vocabulary',
    'vocabTip',
    'grammarInsights',
    'grammarNote',
    'practiceItems',
    'visualPrompt',
    'suggestedImageKey',
  ],
};

const GRAMMAR_SCHEMA = {
  type: 'object',
  properties: {
    grammarInsights: {
      type: 'array',
      description: '3 key tense patterns, SVO structures, or useful grammar rules from this article explained simply in Malayalam.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          pattern: { type: 'string' },
          explanationMl: { type: 'string' },
          exampleEn: { type: 'string' },
          exampleMl: { type: 'string' },
        },
        required: ['title', 'pattern', 'explanationMl', 'exampleEn', 'exampleMl'],
      },
    },
  },
  required: ['grammarInsights'],
};

const SVO_SCHEMA = {
  type: 'object',
  properties: {
    svoSentences: {
      type: 'array',
      description: 'Exactly 4 very short, simple Subject + Verb + Object English sentences with Malayalam meanings.',
      items: {
        type: 'object',
        properties: {
          en: { type: 'string', description: 'Short simple Subject + Verb + Object English sentence (4 to 9 words).' },
          ml: { type: 'string', description: 'Natural Malayalam meaning.' },
        },
        required: ['en', 'ml'],
      },
    },
  },
  required: ['svoSentences'],
};

const CHECK_ENGLISH_SCHEMA = {
  type: 'object',
  properties: {
    accuracyLabel: {
      type: 'string',
      enum: ['Strong recall', 'Good progress', 'Keep practicing'],
    },
    correctedText: {
      type: 'string',
      description: 'The learner paragraph rewritten in clear, natural, polished, grammatically correct English while preserving their meaning.',
    },
    summaryFeedbackMl: {
      type: 'string',
      description: 'Warm, encouraging 1 to 2 sentence feedback in simple Malayalam.',
    },
    mistakes: {
      type: 'array',
      description: 'Up to 6 concrete grammar, tense, article, preposition, or word-choice fixes explained gently in Malayalam.',
      items: {
        type: 'object',
        properties: {
          original: { type: 'string', description: 'Short original phrase from the learner.' },
          correction: { type: 'string', description: 'Corrected English phrase.' },
          explanationMl: { type: 'string', description: 'Gentle, clear explanation in simple Malayalam.' },
        },
        required: ['original', 'correction', 'explanationMl'],
      },
    },
  },
  required: ['accuracyLabel', 'correctedText', 'summaryFeedbackMl', 'mistakes'],
};

function stripDataUrl(raw: string): { base64: string; detectedMime?: string } {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/s.exec(raw.trim());
  if (match) {
    return { detectedMime: match[1].toLowerCase(), base64: match[2].replace(/\s+/g, '') };
  }
  return { base64: raw.replace(/\s+/g, '') };
}

function containsMalayalam(text: string): boolean {
  return /[\u0D00-\u0D7F]/.test(text);
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));

interface NormalizedImageInput {
  mimeType: string;
  base64: string;
}

app.post('/api/extract-news', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  if (!checkRateLimit(getClientKey(req, 'extract'), 15, 60_000)) {
    res.status(429).json({ error: 'Too many extractions in a minute. Please wait briefly.' });
    return;
  }

  // Accept either `images: [{ base64, mimeType }]` (multi-page) or legacy `imageBase64`/`mimeType`
  const rawList: { imageBase64?: unknown; base64?: unknown; mimeType?: unknown }[] = [];
  if (Array.isArray(req.body?.images)) {
    for (const entry of req.body.images) {
      if (entry && typeof entry === 'object') {
        rawList.push(entry as { imageBase64?: unknown; base64?: unknown; mimeType?: unknown });
      }
    }
  } else if (typeof req.body?.imageBase64 === 'string' && req.body.imageBase64) {
    rawList.push({
      imageBase64: req.body.imageBase64,
      mimeType: req.body.mimeType,
    });
  }

  if (rawList.length === 0) {
    res.status(400).json({ error: 'Please upload at least one news page photo.' });
    return;
  }

  if (rawList.length > MAX_IMAGES_PER_REQUEST) {
    res.status(400).json({
      error: `Please upload at most ${MAX_IMAGES_PER_REQUEST} photos per lesson.`,
    });
    return;
  }

  const normalizedImages: NormalizedImageInput[] = [];
  let totalBytes = 0;

  for (let i = 0; i < rawList.length; i += 1) {
    const entry = rawList[i];
    const rawStr =
      typeof entry.base64 === 'string'
        ? entry.base64
        : typeof entry.imageBase64 === 'string'
        ? entry.imageBase64
        : '';
    const bodyMime =
      typeof entry.mimeType === 'string' ? entry.mimeType.trim().toLowerCase() : '';

    if (!rawStr) {
      res.status(400).json({ error: `Page ${i + 1} image data is missing.` });
      return;
    }

    const { base64, detectedMime } = stripDataUrl(rawStr);
    const mimeType = bodyMime || detectedMime || '';

    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({
        error: `Page ${i + 1} uses an unsupported format. Please use JPEG, PNG, WebP, or GIF.`,
      });
      return;
    }

    if (!/^[A-Za-z0-9+/=]+$/.test(base64)) {
      res.status(400).json({ error: `Page ${i + 1} has invalid image encoding.` });
      return;
    }

    const byteEstimate = Math.floor((base64.length * 3) / 4);
    if (byteEstimate === 0 || byteEstimate > MAX_IMAGE_BYTES) {
      res.status(413).json({
        error: `Page ${i + 1} is too large. Please keep each photo under 6 MB.`,
      });
      return;
    }
    totalBytes += byteEstimate;
    if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
      res.status(413).json({
        error: 'Total upload size is too large. Please try fewer or smaller photos.',
      });
      return;
    }

    normalizedImages.push({ mimeType, base64 });
  }

  try {
    const imageParts = normalizedImages.map((img) => ({
      type: 'image' as const,
      mime_type: img.mimeType,
      data: img.base64,
    }));

    const pageCountNote =
      normalizedImages.length === 1
        ? '1 uploaded page'
        : `${normalizedImages.length} uploaded pages belonging to a single book lesson (read ALL pages together as one complete unit — news article, Malayalam translation, vocabulary, practice area, and answer key)`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are an expert English-Malayalam newspaper editor and English language tutor. ' +
          'Read ALL uploaded lesson pages carefully together and produce one unified, accurate structured lesson. ' +
          'English is always the PRIMARY language (shown first), and Malayalam is the supporting translation. ' +
          'Extract: (1) Lesson number (1–100 if printed) and Lesson Label (e.g. "Lesson 1: Bikes Recovered"), ' +
          '(2) English headline and Malayalam headline translation, ' +
          '(3) Full English news article aligned sentence-by-sentence with its Malayalam translation (keep all article sentences up to 16), ' +
          '(4) Exactly 4 very short Subject + Verb + Object (SVO) English sentences (4–9 words each) with simple Malayalam meanings for memorization, ' +
          '(5) COMPLETE vocabulary list visible on the pages (up to 20 words) — each with English word, simple English definition, Malayalam meaning, romanized transliteration, part of speech, and 1 English + Malayalam example sentence, ' +
          '(6) A practical Vocabulary Building Technique tip (e.g., roots, prefixes, grouping, or collocations) for these words, ' +
          '(7) 2–3 Grammar Insights analyzing key tense patterns, SVO patterns, or useful phrases in this article, explained clearly in simple Malayalam with examples, ' +
          '(8) All Practice Area questions (Speaking, Writing / "Be the reporter", "Speak for 1 minute", comprehension) paired with their Model Answers from the Answer Key page if visible (or helpful sample prompts & answers if the photo only contains the article).',
        input: [
          ...imageParts,
          {
            type: 'text',
            text:
              `These are ${pageCountNote}. Carefully read every page together and extract the full English-Malayalam lesson: ` +
              'lesson number & title, headlines, complete parallel article sentences, 4 short SVO summary sentences, complete vocabulary list with definitions & examples, vocabulary building tip, 2–3 grammar insights explained in Malayalam, and practice area questions with model answers from the answer key.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACTION_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Gemini did not return structured content for these photos.' });
      return;
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;

    const rawNum = Number(parsed.lessonNumber);
    const lessonNumber =
      Number.isFinite(rawNum) && rawNum >= 1 && rawNum <= 100 ? Math.round(rawNum) : 0;

    const rawSvo = Array.isArray(parsed.svoSentences) ? parsed.svoSentences : [];
    const svoSentences = rawSvo
      .slice(0, 4)
      .map((s) => {
        const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
        return {
          en: cleanStr(obj.en, 240),
          ml: cleanStr(obj.ml, 240),
        };
      })
      .filter((s) => s.en || s.ml);

    const rawSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];
    const sentences = rawSentences
      .slice(0, 16)
      .map((s) => {
        const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
        return {
          en: cleanStr(obj.en, 600),
          ml: cleanStr(obj.ml, 600),
        };
      })
      .filter((s) => s.en || s.ml);

    const rawVocab = Array.isArray(parsed.vocabulary) ? parsed.vocabulary : [];
    const vocabulary = rawVocab
      .slice(0, 20)
      .map((v) => {
        const obj = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
        const pos = cleanStr(obj.partOfSpeech, 20, 'Noun');
        const meaningMl = cleanStr(obj.meaningMl || obj.wordMl, 180);
        const wordMl = cleanStr(obj.wordMl || obj.meaningMl, 100);
        const wordEn = cleanStr(obj.wordEn || obj.meaningEn, 120);
        const definitionEn = cleanStr(obj.definitionEn || obj.meaningEn, 280);
        return {
          wordEn,
          definitionEn,
          meaningMl,
          wordMl,
          transliteration: cleanStr(obj.transliteration, 120, wordEn),
          meaningEn: cleanStr(definitionEn || wordEn, 180),
          partOfSpeech: ALLOWED_POS.has(pos) ? pos : 'Noun',
          exampleEn: cleanStr(obj.exampleEn, 400),
          exampleMl: cleanStr(obj.exampleMl, 400),
        };
      })
      .filter((v) => (v.wordEn || v.wordMl) && (v.meaningMl || v.definitionEn));

    const rawGrammar = Array.isArray(parsed.grammarInsights) ? parsed.grammarInsights : [];
    const grammarInsights = rawGrammar
      .slice(0, 5)
      .map((g) => {
        const obj = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
        return {
          title: cleanStr(obj.title, 90),
          pattern: cleanStr(obj.pattern, 120),
          explanationMl: cleanStr(obj.explanationMl, 400),
          exampleEn: cleanStr(obj.exampleEn, 220),
          exampleMl: cleanStr(obj.exampleMl, 220),
        };
      })
      .filter((g) => g.title && (g.explanationMl || g.exampleEn));

    const rawPractice = Array.isArray(parsed.practiceItems) ? parsed.practiceItems : [];
    const practiceItems = rawPractice
      .slice(0, 8)
      .map((p) => {
        const obj = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
        const rawType = cleanStr(obj.type, 24, 'writing');
        return {
          type: ALLOWED_PRACTICE_TYPES.has(rawType) ? rawType : 'writing',
          label: cleanStr(obj.label, 60, 'Practice'),
          questionEn: cleanStr(obj.questionEn, 260),
          questionMl: cleanStr(obj.questionMl, 260),
          modelAnswerEn: cleanStr(obj.modelAnswerEn, 460),
        };
      })
      .filter((p) => p.questionEn);

    const rawCategory = cleanStr(parsed.category, 30, 'General');
    const rawLevel = cleanStr(parsed.level, 20, 'Intermediate');
    const allowedImageKeys = new Set(['solar-ferry', 'monsoon-farms', 'kochi-metro', 'reading-desk']);
    const rawImageKey = cleanStr(parsed.suggestedImageKey, 24, 'reading-desk');

    res.json({
      lessonNumber,
      lessonLabel: cleanStr(
        parsed.lessonLabel,
        140,
        lessonNumber > 0 ? `Lesson ${lessonNumber}: ${cleanStr(parsed.titleEn, 50)}` : ''
      ),
      titleEn: cleanStr(parsed.titleEn, 220, 'Extracted News Lesson'),
      titleMl: cleanStr(parsed.titleMl, 220, 'വാർത്താ തലക്കെട്ട്'),
      source: cleanStr(parsed.source, 80, 'News Study Book'),
      category: ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'General',
      level: ALLOWED_LEVELS.has(rawLevel) ? rawLevel : 'Intermediate',
      summaryEn: cleanStr(parsed.summaryEn, 600),
      svoSentences: svoSentences.length > 0 ? svoSentences : sentences.slice(0, 4),
      sentences,
      vocabulary,
      vocabTip: cleanStr(parsed.vocabTip, 600),
      grammarInsights,
      grammarNote: cleanStr(parsed.grammarNote, 800),
      practiceItems,
      visualPrompt: cleanStr(parsed.visualPrompt, 300),
      suggestedImageKey: allowedImageKeys.has(rawImageKey) ? rawImageKey : 'reading-desk',
      pagesScanned: normalizedImages.length,
    });
  } catch (error) {
    console.error('Vision extraction error:', error);
    const mapped = mapGeminiError(
      error,
      'Could not extract text from those photos. Please try clearer images.'
    );
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/generate-grammar', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  if (!checkRateLimit(getClientKey(req, 'grammar'), 20, 60_000)) {
    res.status(429).json({ error: 'Too many requests. Please pause briefly.' });
    return;
  }

  const titleEn = cleanStr(req.body?.titleEn, 240);
  const bodyEn = cleanStr(req.body?.bodyEn, 3500);
  const bodyMl = cleanStr(req.body?.bodyMl, 3500);

  if (!bodyEn && !bodyMl) {
    res.status(400).json({ error: 'Article text is required to analyze grammar.' });
    return;
  }

  try {
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a friendly English grammar coach for Malayalam speakers. ' +
          'Analyze this English-Malayalam news article and identify 3 key tense patterns, SVO sentence structures, ' +
          'or useful phrases actually used in the text. Explain each rule clearly and simply in Malayalam, ' +
          'include the simple formula/pattern in English, and quote a matching example sentence from the article.',
        input: `Headline: ${titleEn}\n\nEnglish text:\n${bodyEn}\n\nMalayalam text:\n${bodyMl}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: GRAMMAR_SCHEMA,
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Could not generate grammar insights.' });
      return;
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const rawGrammar = Array.isArray(parsed.grammarInsights) ? parsed.grammarInsights : [];
    const grammarInsights = rawGrammar
      .slice(0, 5)
      .map((g) => {
        const obj = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
        return {
          title: cleanStr(obj.title, 90),
          pattern: cleanStr(obj.pattern, 120),
          explanationMl: cleanStr(obj.explanationMl, 400),
          exampleEn: cleanStr(obj.exampleEn, 220),
          exampleMl: cleanStr(obj.exampleMl, 220),
        };
      })
      .filter((g) => g.title && (g.explanationMl || g.exampleEn));

    res.json({ grammarInsights });
  } catch (error) {
    console.error('Grammar insights error:', error);
    const mapped = mapGeminiError(error, 'Could not analyze grammar right now.');
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/generate-svo', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  if (!checkRateLimit(getClientKey(req, 'svo'), 20, 60_000)) {
    res.status(429).json({ error: 'Too many summary requests. Please wait briefly.' });
    return;
  }

  const titleEn = cleanStr(req.body?.titleEn, 240);
  const bodyEn = cleanStr(req.body?.bodyEn, 3500);
  const bodyMl = cleanStr(req.body?.bodyMl, 3500);

  if (!bodyEn && !bodyMl) {
    res.status(400).json({ error: 'News text is required to build a 4-sentence summary.' });
    return;
  }

  try {
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Break this news story into exactly 4 very short, crystal-clear English sentences ' +
          'following Subject + Verb + Object order (4 to 9 words each) so a learner can memorize ' +
          'the news quickly. Pair each English sentence with a natural, simple Malayalam meaning.',
        input: `Headline: ${titleEn}\n\nEnglish text:\n${bodyEn}\n\nMalayalam text:\n${bodyMl}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SVO_SCHEMA,
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Could not generate SVO summary.' });
      return;
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const rawSvo = Array.isArray(parsed.svoSentences) ? parsed.svoSentences : [];
    const svoSentences = rawSvo
      .slice(0, 4)
      .map((s) => {
        const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
        return {
          en: cleanStr(obj.en, 240),
          ml: cleanStr(obj.ml, 240),
        };
      })
      .filter((s) => s.en || s.ml);

    res.json({ svoSentences });
  } catch (error) {
    console.error('SVO summary error:', error);
    const mapped = mapGeminiError(error, 'Could not generate the 4-sentence summary.');
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/check-english', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  if (!checkRateLimit(getClientKey(req, 'check'), 25, 60_000)) {
    res.status(429).json({ error: 'Too many checks in a minute. Please pause briefly.' });
    return;
  }

  const recalledText = cleanStr(req.body?.recalledText, 1800);
  const referenceTitleEn = cleanStr(req.body?.referenceTitleEn, 240);
  const referenceBodyEn = cleanStr(req.body?.referenceBodyEn, 2500);
  const promptQuestion = cleanStr(req.body?.promptQuestion, 400);
  const modelAnswer = cleanStr(req.body?.modelAnswer, 600);

  if (recalledText.length < 4) {
    res.status(400).json({
      error: 'Write at least one short English sentence before checking.',
    });
    return;
  }

  try {
    const contextParts = [
      `News headline: ${referenceTitleEn}`,
      `News reference:\n${referenceBodyEn}`,
      promptQuestion ? `Practice question: ${promptQuestion}` : '',
      modelAnswer ? `Model answer key: ${modelAnswer}` : '',
      `Learner's English answer:\n${recalledText}`,
    ].filter(Boolean);

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a kind, encouraging English coach for Malayalam speakers learning English through daily news books. ' +
          'Read the learner answer, check whether it answers the question/reflects the news clearly, ' +
          'rewrite their response in polished, natural, grammatically correct English (keeping their ideas and voice), ' +
          'write a warm 1-2 sentence encouragement/summary in simple Malayalam, ' +
          'and list up to 6 specific grammar, tense, article, preposition, or word-choice mistakes explained gently in simple Malayalam. ' +
          'If there are no errors, return an empty mistakes array and praise their effort in Malayalam.',
        input: contextParts.join('\n\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CHECK_ENGLISH_SCHEMA,
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'No feedback was returned. Please try again.' });
      return;
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const allowedLabels = new Set(['Strong recall', 'Good progress', 'Keep practicing']);
    const rawLabel = cleanStr(parsed.accuracyLabel, 32, 'Good progress');
    const rawMistakes = Array.isArray(parsed.mistakes) ? parsed.mistakes : [];
    const mistakes = rawMistakes
      .slice(0, 6)
      .map((m) => {
        const obj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
        return {
          original: cleanStr(obj.original, 220),
          correction: cleanStr(obj.correction, 220),
          explanationMl: cleanStr(obj.explanationMl, 400),
        };
      })
      .filter((m) => m.original || m.correction);

    res.json({
      accuracyLabel: allowedLabels.has(rawLabel) ? rawLabel : 'Good progress',
      correctedText: cleanStr(parsed.correctedText, 1800, recalledText),
      summaryFeedbackMl: cleanStr(
        parsed.summaryFeedbackMl,
        600,
        'നല്ല ശ്രമം! താഴെയുള്ള തിരുത്തിയ രൂപം നോക്കി വീണ്ടും പരിശീലിക്കൂ.'
      ),
      mistakes,
    });
  } catch (error) {
    console.error('English check error:', error);
    const mapped = mapGeminiError(
      error,
      'Could not check your English right now. Please try again.'
    );
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/tts', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  if (!checkRateLimit(getClientKey(req, 'tts'), 30, 60_000)) {
    res.status(429).json({ error: 'Too many audio requests. Please pause for a few seconds.' });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const requestedLang = typeof req.body?.lang === 'string' ? req.body.lang : 'auto';
  const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';

  if (!rawText) {
    res.status(400).json({ error: 'No text provided to read aloud.' });
    return;
  }

  const text = rawText.slice(0, MAX_TTS_CHARS);
  const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
  const isMalayalam =
    requestedLang === 'ml' || (requestedLang === 'auto' && containsMalayalam(text));
  const language = isMalayalam ? 'ml-IN' : 'en-US';
  const style = isMalayalam
    ? 'Clear, calm Malayalam news reader at a comfortable learning pace'
    : 'Clear, articulate English news anchor at a calm learning pace';

  try {
    const interaction = await withRetry(() =>
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language,
              voice,
            },
          ],
        },
        store: false,
      })
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No audio was returned by the speech service.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      language,
      voice,
    });
  } catch (error) {
    console.error('TTS error:', error);
    const mapped = mapGeminiError(
      error,
      'Could not generate speech audio right now. Please try again.'
    );
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Malformed JSON handler
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err) {
    const errType = (err as { type?: string }).type;
    if (errType === 'entity.too.large') {
      res.status(413).json({ error: 'Uploaded photos are too large. Try fewer or smaller images.' });
      return;
    }
    if (errType === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }
  }
  next(err);
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still calls transport.connect() inside /@vite/client even when hmr/ws
    // are false, which throws "WebSocket closed without opened." in this environment.
    // Keep all /@vite/client exports (updateStyle, createHotContext, etc.) intact.
    app.get(['/@vite/client', '/vartha-news-app/@vite/client'], async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          'transport.send = async () => {}; transport.invoke = async () => {};'
        );
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vartha server listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
