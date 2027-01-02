export type AppTab = 'today' | 'add' | 'vocab' | 'practice' | 'library';

export type LessonCategory =
  | 'Kerala'
  | 'Economy'
  | 'Environment'
  | 'Culture'
  | 'Science'
  | 'World'
  | 'General';

export type ReadingLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type LessonStatus = 'unread' | 'reading' | 'completed';

export type ImageKey =
  | 'solar-ferry'
  | 'monsoon-farms'
  | 'kochi-metro'
  | 'reading-desk'
  | 'none';

export type PartOfSpeech = 'Noun' | 'Verb' | 'Adjective' | 'Adverb' | 'Phrase';

export type MasteryLevel = 'new' | 'learning' | 'mastered';

export type PracticeType = 'speaking' | 'writing' | 'reporting' | 'comprehension';

export type LessonVisibility = 'public' | 'personal';

export const ADMIN_EMAIL = 'riyasmanjappara.kmr@gmail.com';

export const LESSON_CATEGORIES: LessonCategory[] = [
  'Kerala',
  'Economy',
  'Environment',
  'Culture',
  'Science',
  'World',
  'General',
];

export const READING_LEVELS: ReadingLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

export const PARTS_OF_SPEECH: PartOfSpeech[] = [
  'Noun',
  'Verb',
  'Adjective',
  'Adverb',
  'Phrase',
];

export const LESSON_GOAL_TOTAL = 100;
export const READING_BOX_TOTAL = 30;

export const FIELD_LIMITS = {
  displayNameMax: 80,
  emailMax: 160,
  photoUrlMax: 500,
  dailyGoalMin: 1,
  dailyGoalMax: 20,
  titleMax: 220,
  sourceMax: 80,
  publishedDateMax: 32,
  readMinutesMin: 1,
  readMinutesMax: 60,
  summaryMax: 600,
  bodyMax: 4000,
  svoMax: 1200,
  lessonNumberMax: 100,
  lessonLabelMax: 140,
  readingDaysMax: 30,
  grammarInsightsMax: 3500,
  practiceItemsMax: 4000,
  vocabTipMax: 600,
  grammarNoteMax: 800,
  completedSentencesMax: 200,
  wordEnMax: 120,
  definitionEnMax: 280,
  meaningMlMax: 180,
  wordMlMax: 100,
  transliterationMax: 120,
  meaningEnMax: 180,
  exampleMax: 400,
  sourceLabelMax: 100,
  reviewCountMax: 10000,
  coverImageUrlMax: 200000,
  coverPromptMax: 320,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const EDITORIAL_IMAGES: Record<
  Exclude<ImageKey, 'none'>,
  { src: string; label: string; alt: string }
> = {
  'solar-ferry': {
    src: '/src/assets/images/lesson_hero_solar_ferry_1798190869978.jpg',
    label: 'Backwater Ferry',
    alt: 'Solar-powered electric passenger ferry gliding across calm Kerala backwaters at morning light',
  },
  'monsoon-farms': {
    src: '/src/assets/images/news_card_monsoon_farms_1798190870148.jpg',
    label: 'Monsoon Paddy',
    alt: 'Terraced green paddy fields in Kerala during gentle monsoon mist below the Western Ghats',
  },
  'kochi-metro': {
    src: '/src/assets/images/news_card_kochi_metro_1798190870872.jpg',
    label: 'City Transit',
    alt: 'Elevated commuter metro train passing along a tree-lined avenue in Kochi at dusk',
  },
  'reading-desk': {
    src: '/src/assets/images/news_card_reading_desk_1798190869628.jpg',
    label: 'Morning Desk',
    alt: 'Broadsheet newspaper beside a brass lamp, teacup, and fountain pen on a pale stone desk',
  },
};

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  photoUrl?: string;
  dailyGoal: number;
  streakCount?: number;
  longestStreak?: number;
  lastActiveDate?: string;
  unlockedBadges?: string[];
  streakUpdatedAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GrammarInsight {
  title: string;
  pattern: string;
  explanationMl: string;
  exampleEn: string;
  exampleMl?: string;
}

export interface PracticeItem {
  type: PracticeType;
  label: string;
  questionEn: string;
  questionMl?: string;
  modelAnswerEn: string;
}

export interface NewsLesson {
  id: string;
  ownerId: string;
  titleMl: string;
  titleEn: string;
  source: string;
  category: LessonCategory;
  level: ReadingLevel;
  publishedDate: string;
  readMinutes: number;
  imageKey: ImageKey;
  coverImageUrl?: string;
  coverPrompt?: string;
  summaryEn: string;
  bodyMl: string;
  bodyEn: string;
  svoMl?: string;
  svoEn?: string;
  lessonNumber?: number;
  lessonLabel?: string;
  readingDays?: number;
  isMemorized?: boolean;
  grammarInsights?: string;
  practiceItems?: string;
  vocabTip?: string;
  grammarNote: string;
  isSaved: boolean;
  isTodayLesson: boolean;
  completedSentences: number;
  status: LessonStatus;
  visibility?: LessonVisibility;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LessonProgressRecord {
  ownerId?: string;
  lessonId: string;
  completedSentences: number;
  readingDays: number;
  isMemorized: boolean;
  isSaved: boolean;
  isTodayLesson: boolean;
  status: LessonStatus;
  updatedAtMs: number;
}

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

export function isPublicLesson(lesson?: NewsLesson | null): boolean {
  if (!lesson) return false;
  if (lesson.visibility === 'public') return true;
  if (lesson.visibility === 'personal') return false;
  return String(lesson.id || '').startsWith('starter-');
}

export interface VocabularyWord {
  id: string;
  ownerId: string;
  wordEn?: string;
  definitionEn?: string;
  meaningMl?: string;
  wordMl: string;
  transliteration: string;
  meaningEn: string;
  partOfSpeech: PartOfSpeech;
  exampleMl: string;
  exampleEn: string;
  sourceLessonId: string;
  sourceLabel: string;
  mastery: MasteryLevel;
  reviewCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParallelSentence {
  index: number;
  ml: string;
  en: string;
}

export function buildParallelSentences(bodyMl: string, bodyEn: string): ParallelSentence[] {
  const mlLines = bodyMl
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const enLines = bodyEn
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const count = Math.max(mlLines.length, enLines.length);
  const pairs: ParallelSentence[] = [];
  for (let i = 0; i < count; i += 1) {
    pairs.push({
      index: i + 1,
      ml: mlLines[i] ?? '',
      en: enLines[i] ?? '',
    });
  }
  return pairs;
}

export function formatLessonBadge(lessonNumber?: number): string {
  if (!lessonNumber || !Number.isFinite(lessonNumber) || lessonNumber <= 0) {
    return '';
  }
  const safeNum = Math.min(FIELD_LIMITS.lessonNumberMax, Math.max(1, Math.round(lessonNumber)));
  return `LESSON ${String(safeNum).padStart(2, '0')}`;
}

export function parseGrammarInsights(raw?: string): GrammarInsight[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        title: String(item.title ?? '').trim(),
        pattern: String(item.pattern ?? '').trim(),
        explanationMl: String(item.explanationMl ?? '').trim(),
        exampleEn: String(item.exampleEn ?? '').trim(),
        exampleMl: item.exampleMl ? String(item.exampleMl).trim() : undefined,
      }))
      .filter((item) => item.title && (item.explanationMl || item.exampleEn));
  } catch {
    return [];
  }
}

export function serializeGrammarInsights(items: GrammarInsight[]): string {
  const compact = items
    .slice(0, 5)
    .map((item) => ({
      title: clampString(item.title, 90),
      pattern: clampString(item.pattern, 120),
      explanationMl: clampString(item.explanationMl, 400),
      exampleEn: clampString(item.exampleEn, 220),
      exampleMl: item.exampleMl ? clampString(item.exampleMl, 220) : '',
    }))
    .filter((item) => item.title);
  const json = JSON.stringify(compact);
  if (json.length <= FIELD_LIMITS.grammarInsightsMax) return json;
  return JSON.stringify(compact.slice(0, 3)).slice(0, FIELD_LIMITS.grammarInsightsMax);
}

export function parsePracticeItems(raw?: string): PracticeItem[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const allowed: PracticeType[] = ['speaking', 'writing', 'reporting', 'comprehension'];
    return parsed
      .filter((item) => item && typeof item === 'object')
      .map((item) => {
        const t = String(item.type ?? 'writing') as PracticeType;
        return {
          type: allowed.includes(t) ? t : 'writing',
          label: String(item.label ?? 'Practice').trim(),
          questionEn: String(item.questionEn ?? '').trim(),
          questionMl: item.questionMl ? String(item.questionMl).trim() : undefined,
          modelAnswerEn: String(item.modelAnswerEn ?? '').trim(),
        };
      })
      .filter((item) => item.questionEn);
  } catch {
    return [];
  }
}

export function serializePracticeItems(items: PracticeItem[]): string {
  const compact = items
    .slice(0, 8)
    .map((item) => ({
      type: item.type,
      label: clampString(item.label, 60),
      questionEn: clampString(item.questionEn, 260),
      questionMl: item.questionMl ? clampString(item.questionMl, 260) : '',
      modelAnswerEn: clampString(item.modelAnswerEn, 460),
    }))
    .filter((item) => item.questionEn);
  const json = JSON.stringify(compact);
  if (json.length <= FIELD_LIMITS.practiceItemsMax) return json;
  return JSON.stringify(compact.slice(0, 5)).slice(0, FIELD_LIMITS.practiceItemsMax);
}

/** Primary English word shown on the front of flashcards */
export function getVocabEnglish(word: VocabularyWord): string {
  const direct = word.wordEn?.trim();
  if (direct) return direct;
  // Backward compatibility: split "eco-friendly / environmentally friendly" to clean English term
  return word.meaningEn.split('/')[0].trim() || word.meaningEn;
}

/** Supporting Malayalam meaning shown on the back of flashcards */
export function getVocabMalayalam(word: VocabularyWord): string {
  return word.meaningMl?.trim() || word.wordMl;
}

/** Simple English definition shown on the back of flashcards */
export function getVocabDefinition(word: VocabularyWord): string {
  return word.definitionEn?.trim() || word.meaningEn;
}

export function getLessonDisplayLabel(lesson: NewsLesson): string {
  if (lesson.lessonLabel?.trim()) return lesson.lessonLabel.trim();
  if (lesson.lessonNumber && lesson.lessonNumber > 0) {
    return `Lesson ${lesson.lessonNumber}: ${lesson.titleEn.slice(0, 38)}`;
  }
  return lesson.titleEn;
}

export function splitParagraphIntoSentences(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/([.?!।])\s+/g, '$1\n')
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function formatReadableDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function makeSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'item';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}-${Date.now()}-${rand}`;
}
