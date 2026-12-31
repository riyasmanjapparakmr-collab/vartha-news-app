import {
  buildParallelSentences,
  getVocabDefinition,
  getVocabEnglish,
  getVocabMalayalam,
  type NewsLesson,
  type VocabularyWord,
} from '../types';

export type SrsRating = 'hard' | 'good' | 'easy';
export type SrsItemType = 'vocab' | 'sentence';

export const SRS_STORAGE_KEY = 'vartha-srs-reviews-v1';

export const SRS_INTERVAL_DAYS: Record<SrsRating, number> = {
  hard: 1,
  good: 3,
  easy: 7,
};

export interface SrsReviewRecord {
  itemId: string;
  itemType: SrsItemType;
  lessonId: string;
  rating: SrsRating;
  nextReviewDate: string; // YYYY-MM-DD local date
  nextReviewAt: number; // epoch ms
  reviewCount: number;
  updatedAtMs: number;
}

export type SrsReviewMap = Record<string, SrsReviewRecord>;

export interface DueReviewItem {
  id: string;
  itemType: SrsItemType;
  lessonId: string;
  sourceLabel: string;
  frontEn: string;
  backMl: string;
  extraEn?: string;
  extraMl?: string;
  vocabWord?: VocabularyWord;
  record?: SrsReviewRecord;
}

function sanitizeIdPart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96) || 'item';
}

export function makeVocabSrsId(wordId: string): string {
  return `vocab_${sanitizeIdPart(wordId)}`.slice(0, 128);
}

export function makeSentenceSrsId(lessonId: string, sentenceIndex: number): string {
  return `sent_${sanitizeIdPart(lessonId)}_${sentenceIndex}`.slice(0, 128);
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIsoLocal(days: number): { isoDate: string; timestamp: number } {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return { isoDate: `${y}-${m}-${day}`, timestamp: d.getTime() };
}

export function createNextReviewRecord(params: {
  itemId: string;
  itemType: SrsItemType;
  lessonId: string;
  rating: SrsRating;
  existing?: SrsReviewRecord;
}): SrsReviewRecord {
  const days = SRS_INTERVAL_DAYS[params.rating];
  const { isoDate, timestamp } = addDaysIsoLocal(days);
  return {
    itemId: params.itemId,
    itemType: params.itemType,
    lessonId: sanitizeIdPart(params.lessonId),
    rating: params.rating,
    nextReviewDate: isoDate,
    nextReviewAt: timestamp,
    reviewCount: Math.min(10000, (params.existing?.reviewCount || 0) + 1),
    updatedAtMs: Date.now(),
  };
}

export function isRecordDueToday(record: SrsReviewRecord | undefined, todayIso = getTodayIsoLocal()): boolean {
  if (!record) return true;
  return record.nextReviewDate <= todayIso;
}

export function formatNextReviewLabel(record?: SrsReviewRecord): string {
  if (!record) return 'Due today';
  const today = getTodayIsoLocal();
  if (record.nextReviewDate <= today) return 'Due today';
  const target = new Date(`${record.nextReviewDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return record.nextReviewDate;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'Tomorrow';
  return `In ${diffDays}d (${target.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`;
}

export function loadLocalSrsMap(): SrsReviewMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SRS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: SrsReviewMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v !== 'object') continue;
      const obj = v as Partial<SrsReviewRecord>;
      if (
        typeof obj.itemId === 'string' &&
        (obj.itemType === 'vocab' || obj.itemType === 'sentence') &&
        (obj.rating === 'hard' || obj.rating === 'good' || obj.rating === 'easy') &&
        typeof obj.nextReviewDate === 'string'
      ) {
        result[k] = {
          itemId: obj.itemId,
          itemType: obj.itemType,
          lessonId: typeof obj.lessonId === 'string' ? obj.lessonId : '',
          rating: obj.rating,
          nextReviewDate: obj.nextReviewDate,
          nextReviewAt: Number(obj.nextReviewAt) || 0,
          reviewCount: Number(obj.reviewCount) || 1,
          updatedAtMs: Number(obj.updatedAtMs) || 0,
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveLocalSrsMap(map: SrsReviewMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function mergeSrsMaps(local: SrsReviewMap, remote: SrsReviewMap): SrsReviewMap {
  const merged: SrsReviewMap = { ...local };
  for (const [id, rec] of Object.entries(remote)) {
    const current = merged[id];
    if (!current || (rec.updatedAtMs || 0) >= (current.updatedAtMs || 0)) {
      merged[id] = rec;
    }
  }
  return merged;
}

export function buildDueReviewItems(
  lessons: NewsLesson[],
  vocabulary: VocabularyWord[],
  srsMap: SrsReviewMap
): {
  items: DueReviewItem[];
  dueVocabCount: number;
  dueSentenceCount: number;
} {
  const todayIso = getTodayIsoLocal();
  const items: DueReviewItem[] = [];
  let dueVocabCount = 0;
  let dueSentenceCount = 0;

  // 1. Due vocabulary flashcards
  for (const word of vocabulary) {
    const itemId = makeVocabSrsId(word.id);
    const rec = srsMap[itemId];
    if (isRecordDueToday(rec, todayIso)) {
      dueVocabCount += 1;
      items.push({
        id: itemId,
        itemType: 'vocab',
        lessonId: word.sourceLessonId || '',
        sourceLabel: word.sourceLabel || word.partOfSpeech,
        frontEn: getVocabEnglish(word),
        backMl: getVocabMalayalam(word),
        extraEn: getVocabDefinition(word),
        extraMl: word.exampleMl || '',
        vocabWord: word,
        record: rec,
      });
    }
  }

  // 2. Due 4 Key Sentences from each lesson (focusing on today's lesson first)
  const orderedLessons = [...lessons].sort((a, b) => {
    if (a.isTodayLesson && !b.isTodayLesson) return -1;
    if (!a.isTodayLesson && b.isTodayLesson) return 1;
    return 0;
  });

  for (const lesson of orderedLessons) {
    const pairs =
      lesson.svoEn?.trim() || lesson.svoMl?.trim()
        ? buildParallelSentences(lesson.svoMl || '', lesson.svoEn || '').slice(0, 4)
        : buildParallelSentences(lesson.bodyMl, lesson.bodyEn).slice(0, 4);

    for (const pair of pairs) {
      if (!pair.en.trim()) continue;
      const itemId = makeSentenceSrsId(lesson.id, pair.index);
      const rec = srsMap[itemId];
      if (isRecordDueToday(rec, todayIso)) {
        dueSentenceCount += 1;
        items.push({
          id: itemId,
          itemType: 'sentence',
          lessonId: lesson.id,
          sourceLabel:
            lesson.lessonNumber && lesson.lessonNumber > 0
              ? `Lesson ${lesson.lessonNumber} · Key ${pair.index}`
              : `${lesson.titleEn.slice(0, 26)} · #${pair.index}`,
          frontEn: pair.en,
          backMl: pair.ml,
          record: rec,
        });
      }
    }
  }

  return { items, dueVocabCount, dueSentenceCount };
}
