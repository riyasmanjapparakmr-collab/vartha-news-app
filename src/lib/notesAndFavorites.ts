export const LESSON_NOTES_STORAGE_KEY = 'vartha-lesson-notes-v1';
export const FAVORITE_WORDS_STORAGE_KEY = 'vartha-favorite-words-v1';

export const PERSONAL_NOTE_MAX_LEN = 2000;

export interface LessonNoteRecord {
  lessonId: string;
  note: string;
  updatedAtMs: number;
}

export type LessonNotesMap = Record<string, LessonNoteRecord>;

export interface FavoriteWordRecord {
  wordId: string;
  isFavorite: boolean;
  updatedAtMs: number;
}

export type FavoriteWordsMap = Record<string, FavoriteWordRecord>;

export function loadLocalLessonNotes(): LessonNotesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LESSON_NOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: LessonNotesMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v !== 'object') continue;
      const obj = v as Partial<LessonNoteRecord>;
      if (typeof obj.lessonId === 'string' && typeof obj.note === 'string') {
        result[k] = {
          lessonId: obj.lessonId,
          note: obj.note.slice(0, PERSONAL_NOTE_MAX_LEN),
          updatedAtMs: Math.max(0, Number(obj.updatedAtMs) || 0),
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveLocalLessonNotes(map: LessonNotesMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LESSON_NOTES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function mergeLessonNotesMaps(
  local: LessonNotesMap,
  remote: LessonNotesMap
): LessonNotesMap {
  const merged: LessonNotesMap = { ...local };
  for (const [id, rec] of Object.entries(remote)) {
    const existing = merged[id];
    if (!existing || rec.updatedAtMs >= existing.updatedAtMs) {
      merged[id] = rec;
    }
  }
  return merged;
}

export function loadLocalFavoriteWords(): FavoriteWordsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FAVORITE_WORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: FavoriteWordsMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v !== 'object') continue;
      const obj = v as Partial<FavoriteWordRecord>;
      if (typeof obj.wordId === 'string' && typeof obj.isFavorite === 'boolean') {
        result[k] = {
          wordId: obj.wordId,
          isFavorite: obj.isFavorite,
          updatedAtMs: Math.max(0, Number(obj.updatedAtMs) || 0),
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveLocalFavoriteWords(map: FavoriteWordsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FAVORITE_WORDS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function mergeFavoriteWordsMaps(
  local: FavoriteWordsMap,
  remote: FavoriteWordsMap
): FavoriteWordsMap {
  const merged: FavoriteWordsMap = { ...local };
  for (const [id, rec] of Object.entries(remote)) {
    const existing = merged[id];
    if (!existing || rec.updatedAtMs >= existing.updatedAtMs) {
      merged[id] = rec;
    }
  }
  return merged;
}
