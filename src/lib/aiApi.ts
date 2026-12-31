import type {
  GrammarInsight,
  LessonCategory,
  PartOfSpeech,
  PracticeItem,
  ReadingLevel,
} from '../types';

export interface ExtractedVocabItem {
  wordEn: string;
  definitionEn: string;
  meaningMl: string;
  wordMl: string;
  transliteration: string;
  meaningEn: string;
  partOfSpeech: PartOfSpeech;
  exampleEn: string;
  exampleMl: string;
}

export interface SvoSentencePair {
  en: string;
  ml: string;
}

export interface ExtractedNewsResult {
  lessonNumber: number;
  lessonLabel: string;
  titleEn: string;
  titleMl: string;
  source: string;
  category: LessonCategory;
  level: ReadingLevel;
  summaryEn: string;
  svoSentences: SvoSentencePair[];
  sentences: { en: string; ml: string }[];
  vocabulary: ExtractedVocabItem[];
  vocabTip: string;
  grammarInsights: GrammarInsight[];
  grammarNote: string;
  practiceItems: PracticeItem[];
  visualPrompt?: string;
  suggestedImageKey?: 'solar-ferry' | 'monsoon-farms' | 'kochi-metro' | 'reading-desk';
  pagesScanned?: number;
}

export interface EnglishMistake {
  original: string;
  correction: string;
  explanationMl: string;
}

export interface EnglishCheckResult {
  accuracyLabel: 'Strong recall' | 'Good progress' | 'Keep practicing';
  correctedText: string;
  summaryFeedbackMl: string;
  mistakes: EnglishMistake[];
}

export type TtsVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export const TTS_VOICES: { id: TtsVoice; label: string }[] = [
  { id: 'Kore', label: 'Kore' },
  { id: 'Puck', label: 'Puck' },
  { id: 'Charon', label: 'Charon' },
  { id: 'Fenrir', label: 'Fenrir' },
  { id: 'Zephyr', label: 'Zephyr' },
];

const MAX_DIMENSION = 1500;

async function prepareImagePayload(file: File): Promise<{ base64: string; mimeType: string }> {
  const fallbackMime = file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';

  if (file.type === 'image/gif') {
    const dataUrl = await readFileAsDataUrl(file);
    return { base64: dataUrl, mimeType: 'image/gif' };
  }

  // Downscale large camera photos client-side so multi-page uploads stay fast and compact
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));

    if (scale === 1 && file.size <= 1.8 * 1024 * 1024) {
      return { base64: dataUrl, mimeType: fallbackMime };
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return { base64: dataUrl, mimeType: fallbackMime };

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', 0.82);
    return { base64: compressed, mimeType: 'image/jpeg' };
  } catch {
    const dataUrl = await readFileAsDataUrl(file);
    return { base64: dataUrl, mimeType: fallbackMime };
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

export async function extractNewsFromImages(files: File[]): Promise<ExtractedNewsResult> {
  if (files.length === 0) {
    throw new Error('Please choose at least one lesson page photo.');
  }

  const payloads = await Promise.all(files.slice(0, 6).map((f) => prepareImagePayload(f)));

  const response = await fetch('/api/extract-news', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ images: payloads }),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<ExtractedNewsResult> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || 'Could not extract the lesson from these photos.');
  }

  return data as ExtractedNewsResult;
}

export async function generateSvoSummary(input: {
  titleEn: string;
  bodyMl: string;
  bodyEn: string;
}): Promise<SvoSentencePair[]> {
  const response = await fetch('/api/generate-svo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const data = (await response.json().catch(() => ({}))) as {
    svoSentences?: SvoSentencePair[];
    error?: string;
  };

  if (!response.ok || !Array.isArray(data.svoSentences)) {
    throw new Error(data.error || 'Could not generate the 4-sentence summary.');
  }

  return data.svoSentences;
}

export async function generateGrammarInsights(input: {
  titleEn: string;
  bodyEn: string;
  bodyMl: string;
}): Promise<GrammarInsight[]> {
  const response = await fetch('/api/generate-grammar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const data = (await response.json().catch(() => ({}))) as {
    grammarInsights?: GrammarInsight[];
    error?: string;
  };

  if (!response.ok || !Array.isArray(data.grammarInsights)) {
    throw new Error(data.error || 'Could not generate grammar insights.');
  }

  return data.grammarInsights;
}

export async function checkEnglishRecall(input: {
  recalledText: string;
  referenceTitleEn: string;
  referenceBodyEn: string;
  promptQuestion?: string;
  modelAnswer?: string;
}): Promise<EnglishCheckResult> {
  const response = await fetch('/api/check-english', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<EnglishCheckResult> & {
    error?: string;
  };

  if (!response.ok || !data.correctedText) {
    throw new Error(data.error || 'Could not check your English right now.');
  }

  return data as EnglishCheckResult;
}

const audioCache = new Map<string, { audioBase64: string; mimeType: string }>();

export async function synthesizeSpeech(options: {
  text: string;
  lang?: 'ml' | 'en' | 'auto';
  voice?: TtsVoice;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const lang = options.lang || 'auto';
  const voice = options.voice || 'Kore';
  const trimmed = options.text.trim().slice(0, 1200);
  const cacheKey = `${lang}:${voice}:${trimmed}`;

  const cached = audioCache.get(cacheKey);
  if (cached) return cached;

  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: trimmed, lang, voice }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    audioBase64?: string;
    mimeType?: string;
    error?: string;
  };

  if (!response.ok || !data.audioBase64) {
    throw new Error(data.error || 'Could not play audio right now.');
  }

  const result = {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/wav',
  };

  // Bound in-memory cache size to 40 clips
  if (audioCache.size >= 40) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) audioCache.delete(oldestKey);
  }
  audioCache.set(cacheKey, result);

  return result;
}

const COVER_MAX_WIDTH = 640;
const COVER_MAX_HEIGHT = 360;
const COVER_MAX_DATA_URL_LEN = 185000;

async function compressCoverDataUrl(dataUrl: string): Promise<string> {
  try {
    const img = await loadImage(dataUrl);
    const canvas = document.createElement('canvas');
    const targetW = COVER_MAX_WIDTH;
    const targetH = COVER_MAX_HEIGHT;
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl.slice(0, COVER_MAX_DATA_URL_LEN);

    // Center-crop to clean 16:9
    const srcRatio = img.width / Math.max(1, img.height);
    const dstRatio = targetW / targetH;
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    if (srcRatio > dstRatio) {
      sw = img.height * dstRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / dstRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

    for (const q of [0.76, 0.66, 0.56, 0.46]) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= COVER_MAX_DATA_URL_LEN) {
        return candidate;
      }
    }
    return canvas.toDataURL('image/jpeg', 0.4);
  } catch {
    return dataUrl.length <= COVER_MAX_DATA_URL_LEN ? dataUrl : '';
  }
}

export async function compressCoverImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a JPEG, PNG, or WebP image.');
  }
  const rawUrl = await readFileAsDataUrl(file);
  const compressed = await compressCoverDataUrl(rawUrl);
  if (!compressed) {
    throw new Error('Could not process that cover photo. Please try a smaller image.');
  }
  return compressed;
}
