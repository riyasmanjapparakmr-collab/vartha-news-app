import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  clampString,
  FIELD_LIMITS,
  ID_PATTERN,
  type LessonProgressRecord,
  type LessonStatus,
  type LessonVisibility,
  makeSafeId,
  type MasteryLevel,
  type NewsLesson,
  type UserProfile,
  type VocabularyWord,
} from '../types';
import { STARTER_LESSONS, STARTER_VOCABULARY } from '../data/starterData';
import type { SrsReviewMap, SrsReviewRecord } from './srs';
import { db, handleFirestoreError, OperationType } from './firebase';

function assertSafeId(id: string): string {
  if (!id || id.length > 128 || !ID_PATTERN.test(id)) {
    throw new Error('Invalid document identifier.');
  }
  return id;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const uid = assertSafeId(user.uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const displayName = clampString(
      user.displayName || user.email?.split('@')[0] || 'Learner',
      FIELD_LIMITS.displayNameMax
    );
    const email = user.email ? clampString(user.email, FIELD_LIMITS.emailMax) : undefined;
    const photoUrl = user.photoURL
      ? clampString(user.photoURL, FIELD_LIMITS.photoUrlMax)
      : undefined;

    const profileData: Record<string, unknown> = {
      uid,
      displayName,
      dailyGoal: 5,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (email) profileData.email = email;
    if (photoUrl) profileData.photoUrl = photoUrl;

    await setDoc(ref, profileData);
    return {
      uid,
      displayName,
      email,
      photoUrl,
      dailyGoal: 5,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileGoal(
  uid: string,
  updates: { displayName?: string; dailyGoal?: number }
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
    payload.displayName = clampString(updates.displayName, FIELD_LIMITS.displayNameMax);
  }
  if (typeof updates.dailyGoal === 'number') {
    payload.dailyGoal = Math.min(
      FIELD_LIMITS.dailyGoalMax,
      Math.max(FIELD_LIMITS.dailyGoalMin, Math.round(updates.dailyGoal))
    );
  }
  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserStreakState(
  uid: string,
  state: {
    streakCount: number;
    longestStreak: number;
    lastActiveDate: string;
    unlockedBadges: string[];
    updatedAtMs: number;
  }
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  const allowedBadges = new Set([
    'first_step',
    'getting_consistent',
    'quarter_century',
    'halfway_hero',
    'vartha_master',
  ]);
  const cleanBadges = Array.from(
    new Set(state.unlockedBadges.filter((b) => allowedBadges.has(b)))
  ).slice(0, 10);

  try {
    await updateDoc(ref, {
      streakCount: Math.min(10000, Math.max(0, Math.round(state.streakCount || 0))),
      longestStreak: Math.min(10000, Math.max(0, Math.round(state.longestStreak || 0))),
      lastActiveDate: clampString(state.lastActiveDate || '', 16),
      unlockedBadges: cleanBadges,
      streakUpdatedAtMs: Math.min(4102444800000, Math.max(0, Math.round(state.updatedAtMs || Date.now()))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sortLessonsByRecency(list: NewsLesson[]): NewsLesson[] {
  const toMs = (v: unknown): number => {
    if (!v) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'object' && v !== null) {
      const obj = v as { toMillis?: () => number; seconds?: number };
      if (typeof obj.toMillis === 'function') return obj.toMillis();
      if (typeof obj.seconds === 'number') return obj.seconds * 1000;
    }
    if (typeof v === 'string') {
      const parsed = Date.parse(v);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  };
  return [...list].sort((a, b) => {
    const diff = toMs(b.updatedAt) - toMs(a.updatedAt);
    if (diff !== 0) return diff;
    return String(b.publishedDate || '').localeCompare(String(a.publishedDate || ''));
  });
}

export async function fetchPublicLessons(): Promise<NewsLesson[]> {
  const path = 'lessons';
  try {
    const q = query(
      collection(db, 'lessons'),
      where('visibility', '==', 'public'),
      limit(150)
    );
    const snapshot = await getDocs(q);
    return sortLessonsByRecency(
      snapshot.docs.map((d) => ({
        ...(d.data() as Omit<NewsLesson, 'id'>),
        id: d.id,
        visibility: 'public' as LessonVisibility,
      }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserLessons(uid: string): Promise<NewsLesson[]> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}/lessons`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'lessons'),
      where('ownerId', '==', safeUid),
      orderBy('updatedAt', 'desc'),
      limit(120)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({
      ...(d.data() as Omit<NewsLesson, 'id'>),
      id: d.id,
      visibility: 'personal' as LessonVisibility,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserLessonProgress(
  uid: string
): Promise<Record<string, LessonProgressRecord>> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}/lessonProgress`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'lessonProgress'),
      where('ownerId', '==', safeUid),
      limit(300)
    );
    const snapshot = await getDocs(q);
    const map: Record<string, LessonProgressRecord> = {};
    snapshot.docs.forEach((d) => {
      const data = d.data() as Partial<LessonProgressRecord>;
      const lessonId = typeof data.lessonId === 'string' ? data.lessonId : d.id;
      map[lessonId] = {
        ownerId: data.ownerId || safeUid,
        lessonId,
        completedSentences: Math.min(
          FIELD_LIMITS.completedSentencesMax,
          Math.max(0, Number(data.completedSentences) || 0)
        ),
        readingDays: Math.min(
          FIELD_LIMITS.readingDaysMax,
          Math.max(0, Number(data.readingDays) || 0)
        ),
        isMemorized: Boolean(data.isMemorized),
        isSaved: Boolean(data.isSaved),
        isTodayLesson: Boolean(data.isTodayLesson),
        status:
          data.status === 'completed' || data.status === 'reading' ? data.status : 'unread',
        updatedAtMs: Number(data.updatedAtMs) || 0,
      };
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMergedLessons(uid: string): Promise<NewsLesson[]> {
  const [pubRes, persRes, progRes] = await Promise.allSettled([
    fetchPublicLessons(),
    fetchUserLessons(uid),
    fetchUserLessonProgress(uid),
  ]);

  console.log('PUBLIC:', pubRes);
  console.log('PERSONAL:', persRes);
  console.log('PROGRESS:', progRes);

  const publicLessons = pubRes.status === 'fulfilled' ? pubRes.value : [];
  const personalLessons = persRes.status === 'fulfilled' ? persRes.value : [];
  const progressMap = progRes.status === 'fulfilled' ? progRes.value : {};

  const mergedPublic: NewsLesson[] = publicLessons.map((lesson) => {
    const progress = progressMap[lesson.id];
    if (!progress) {
      return {
        ...lesson,
        visibility: 'public',
        completedSentences: 0,
        readingDays: 0,
        isMemorized: false,
        isSaved: false,
        isTodayLesson: false,
        status: 'unread',
      };
    }
    return {
      ...lesson,
      visibility: 'public',
      completedSentences: progress.completedSentences,
      readingDays: progress.readingDays,
      isMemorized: progress.isMemorized,
      isSaved: progress.isSaved,
      isTodayLesson: progress.isTodayLesson,
      status: progress.status,
    };
  });

  const mergedMap = new Map<string, NewsLesson>();
  for (const l of mergedPublic) mergedMap.set(l.id, l);
  for (const l of personalLessons) mergedMap.set(l.id, { ...l, visibility: 'personal' });
  return sortLessonsByRecency(Array.from(mergedMap.values()));
}

export async function upsertLessonProgressRecord(
  uid: string,
  progress: Omit<LessonProgressRecord, 'ownerId' | 'updatedAtMs'> & { updatedAtMs?: number }
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(progress.lessonId);
  const path = `users/${safeUid}/lessonProgress/${safeLessonId}`;
  const ref = doc(db, 'users', safeUid, 'lessonProgress', safeLessonId);
  const cleanPayload = {
    completedSentences: Math.min(
      FIELD_LIMITS.completedSentencesMax,
      Math.max(0, Math.round(progress.completedSentences || 0))
    ),
    readingDays: Math.min(
      FIELD_LIMITS.readingDaysMax,
      Math.max(0, Math.round(progress.readingDays || 0))
    ),
    isMemorized: Boolean(progress.isMemorized),
    isSaved: Boolean(progress.isSaved),
    isTodayLesson: Boolean(progress.isTodayLesson),
    status: (progress.status === 'completed' || progress.status === 'reading'
      ? progress.status
      : 'unread') as LessonStatus,
    updatedAtMs: Math.min(
      4102444800000,
      Math.max(0, Math.round(progress.updatedAtMs || Date.now()))
    ),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, cleanPayload);
    } else {
      await setDoc(ref, {
        ...cleanPayload,
        ownerId: safeUid,
        lessonId: safeLessonId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserVocabulary(uid: string): Promise<VocabularyWord[]> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}/vocabulary`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'vocabulary'),
      where('ownerId', '==', safeUid),
      orderBy('updatedAt', 'desc'),
      limit(300)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({
      ...(d.data() as Omit<VocabularyWord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserSrsReviews(uid: string): Promise<SrsReviewMap> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}/srsReviews`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'srsReviews'),
      where('ownerId', '==', safeUid),
      limit(600)
    );
    const snapshot = await getDocs(q);
    const map: SrsReviewMap = {};
    snapshot.docs.forEach((d) => {
      const data = d.data() as SrsReviewRecord;
      if (data && typeof data.itemId === 'string') {
        map[data.itemId] = {
          itemId: data.itemId,
          itemType: data.itemType,
          lessonId: data.lessonId || '',
          rating: data.rating,
          nextReviewDate: data.nextReviewDate,
          nextReviewAt: Number(data.nextReviewAt) || 0,
          reviewCount: Number(data.reviewCount) || 1,
          updatedAtMs: Number(data.updatedAtMs) || 0,
        };
      }
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertSrsReviewRecord(
  uid: string,
  record: SrsReviewRecord
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeItemId = assertSafeId(record.itemId);
  const safeLessonId = ID_PATTERN.test(record.lessonId)
    ? record.lessonId.slice(0, 128)
    : '';
  const path = `users/${safeUid}/srsReviews/${safeItemId}`;
  const ref = doc(db, 'users', safeUid, 'srsReviews', safeItemId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        lessonId: safeLessonId,
        rating: record.rating,
        nextReviewDate: record.nextReviewDate.slice(0, 16),
        nextReviewAt: Math.max(0, Math.round(record.nextReviewAt)),
        reviewCount: Math.min(10000, Math.max(1, Math.round(record.reviewCount))),
        updatedAtMs: Math.max(0, Math.round(record.updatedAtMs)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        itemId: safeItemId,
        itemType: record.itemType,
        lessonId: safeLessonId,
        rating: record.rating,
        nextReviewDate: record.nextReviewDate.slice(0, 16),
        nextReviewAt: Math.max(0, Math.round(record.nextReviewAt)),
        reviewCount: Math.min(10000, Math.max(1, Math.round(record.reviewCount))),
        updatedAtMs: Math.max(0, Math.round(record.updatedAtMs)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserLessonNotes(
  uid: string
): Promise<Record<string, { lessonId: string; note: string; updatedAtMs: number }>> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}/lessonNotes`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'lessonNotes'),
      where('ownerId', '==', safeUid),
      limit(150)
    );
    const snapshot = await getDocs(q);
    const map: Record<string, { lessonId: string; note: string; updatedAtMs: number }> = {};
    snapshot.docs.forEach((d) => {
      const data = d.data() as { lessonId?: string; note?: string; updatedAtMs?: number };
      if (data && typeof data.lessonId === 'string' && typeof data.note === 'string') {
        map[data.lessonId] = {
          lessonId: data.lessonId,
          note: data.note,
          updatedAtMs: Number(data.updatedAtMs) || 0,
        };
      }
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertLessonNote(
  uid: string,
  lessonId: string,
  note: string,
  updatedAtMs: number
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  const path = `users/${safeUid}/lessonNotes/${safeLessonId}`;
  const ref = doc(db, 'users', safeUid, 'lessonNotes', safeLessonId);
  const safeNote = note.slice(0, 2000);
  const safeMs = Math.min(4102444800000, Math.max(0, Math.round(updatedAtMs || Date.now())));

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        note: safeNote,
        updatedAtMs: safeMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        lessonId: safeLessonId,
        note: safeNote,
        updatedAtMs: safeMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserFavoriteWords(
  uid: string
): Promise<Record<string, { wordId: string; isFavorite: boolean; updatedAtMs: number }>> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}/favoriteWords`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'favoriteWords'),
      where('ownerId', '==', safeUid),
      limit(500)
    );
    const snapshot = await getDocs(q);
    const map: Record<string, { wordId: string; isFavorite: boolean; updatedAtMs: number }> = {};
    snapshot.docs.forEach((d) => {
      const data = d.data() as { wordId?: string; isFavorite?: boolean; updatedAtMs?: number };
      if (data && typeof data.wordId === 'string' && typeof data.isFavorite === 'boolean') {
        map[data.wordId] = {
          wordId: data.wordId,
          isFavorite: data.isFavorite,
          updatedAtMs: Number(data.updatedAtMs) || 0,
        };
      }
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertFavoriteWord(
  uid: string,
  wordId: string,
  isFavorite: boolean,
  updatedAtMs: number
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeWordId = assertSafeId(wordId);
  const path = `users/${safeUid}/favoriteWords/${safeWordId}`;
  const ref = doc(db, 'users', safeUid, 'favoriteWords', safeWordId);
  const safeMs = Math.min(4102444800000, Math.max(0, Math.round(updatedAtMs || Date.now())));

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        isFavorite: Boolean(isFavorite),
        updatedAtMs: safeMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        wordId: safeWordId,
        isFavorite: Boolean(isFavorite),
        updatedAtMs: safeMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildProgressSnapshot(
  lessonId: string,
  currentLesson?: NewsLesson,
  overrides: Partial<Omit<LessonProgressRecord, 'ownerId' | 'lessonId' | 'updatedAtMs'>> = {}
): Omit<LessonProgressRecord, 'ownerId' | 'updatedAtMs'> {
  return {
    lessonId,
    completedSentences: overrides.completedSentences ?? currentLesson?.completedSentences ?? 0,
    readingDays: overrides.readingDays ?? currentLesson?.readingDays ?? 0,
    isMemorized: overrides.isMemorized ?? Boolean(currentLesson?.isMemorized),
    isSaved: overrides.isSaved ?? Boolean(currentLesson?.isSaved),
    isTodayLesson: overrides.isTodayLesson ?? Boolean(currentLesson?.isTodayLesson),
    status: overrides.status ?? currentLesson?.status ?? 'unread',
  };
}

export async function createLessonRecord(
  uid: string,
  lesson: Omit<NewsLesson, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  currentTodayLessonId?: string,
  options?: { isAdmin?: boolean; currentTodayIsPublic?: boolean }
): Promise<NewsLesson> {
  const safeUid = assertSafeId(uid);
  const lessonId = makeSafeId('news');
  const isPub = lesson.visibility === 'public' && Boolean(options?.isAdmin);
  const visibility: LessonVisibility = isPub ? 'public' : 'personal';
  const path = isPub ? `lessons/${lessonId}` : `users/${safeUid}/lessons/${lessonId}`;

  const payload = {
    ownerId: safeUid,
    visibility,
    titleMl: clampString(lesson.titleMl, FIELD_LIMITS.titleMax),
    titleEn: clampString(lesson.titleEn, FIELD_LIMITS.titleMax),
    source: clampString(lesson.source || (isPub ? 'Daily News' : 'Personal Desk'), FIELD_LIMITS.sourceMax),
    category: lesson.category,
    level: lesson.level,
    publishedDate: clampString(lesson.publishedDate, FIELD_LIMITS.publishedDateMax),
    readMinutes: Math.min(
      FIELD_LIMITS.readMinutesMax,
      Math.max(FIELD_LIMITS.readMinutesMin, Math.round(lesson.readMinutes || 3))
    ),
    imageKey: 'none' as const,
    summaryEn: clampString(lesson.summaryEn, FIELD_LIMITS.summaryMax),
    bodyMl: clampString(lesson.bodyMl, FIELD_LIMITS.bodyMax),
    bodyEn: clampString(lesson.bodyEn, FIELD_LIMITS.bodyMax),
    svoMl: clampString(lesson.svoMl || '', FIELD_LIMITS.svoMax),
    svoEn: clampString(lesson.svoEn || '', FIELD_LIMITS.svoMax),
    lessonNumber: Math.min(
      FIELD_LIMITS.lessonNumberMax,
      Math.max(0, Math.round(lesson.lessonNumber || 0))
    ),
    lessonLabel: clampString(lesson.lessonLabel || '', FIELD_LIMITS.lessonLabelMax),
    readingDays: Math.min(
      FIELD_LIMITS.readingDaysMax,
      Math.max(0, Math.round(lesson.readingDays || 0))
    ),
    isMemorized: Boolean(lesson.isMemorized),
    grammarInsights: clampString(lesson.grammarInsights || '', FIELD_LIMITS.grammarInsightsMax),
    practiceItems: clampString(lesson.practiceItems || '', FIELD_LIMITS.practiceItemsMax),
    vocabTip: clampString(lesson.vocabTip || '', FIELD_LIMITS.vocabTipMax),
    grammarNote: clampString(lesson.grammarNote, FIELD_LIMITS.grammarNoteMax),
    isSaved: Boolean(lesson.isSaved),
    isTodayLesson: Boolean(lesson.isTodayLesson),
    completedSentences: 0,
    status: 'unread' as LessonStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (
      payload.isTodayLesson &&
      currentTodayLessonId &&
      ID_PATTERN.test(currentTodayLessonId) &&
      !options?.currentTodayIsPublic &&
      !isPub
    ) {
      const oldRef = doc(db, 'users', safeUid, 'lessons', currentTodayLessonId);
      batch.update(oldRef, { isTodayLesson: false, updatedAt: serverTimestamp() });
    }
    const newRef = isPub
      ? doc(db, 'lessons', lessonId)
      : doc(db, 'users', safeUid, 'lessons', lessonId);
    batch.set(newRef, payload);
    await batch.commit();

    if (isPub && (payload.isTodayLesson || payload.isSaved)) {
      await upsertLessonProgressRecord(
        safeUid,
        buildProgressSnapshot(lessonId, undefined, {
          isSaved: payload.isSaved,
          isTodayLesson: payload.isTodayLesson,
        })
      );
    }

    return {
      ...payload,
      id: lessonId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleLessonSaved(
  uid: string,
  lessonId: string,
  isSaved: boolean,
  isPublic = false,
  currentLesson?: NewsLesson
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  if (isPublic) {
    await upsertLessonProgressRecord(
      safeUid,
      buildProgressSnapshot(safeLessonId, currentLesson, { isSaved })
    );
    return;
  }
  const path = `users/${safeUid}/lessons/${safeLessonId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'lessons', safeLessonId), {
      isSaved,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pinTodayLesson(
  uid: string,
  nextLessonId: string,
  previousLessonId?: string,
  options?: {
    nextIsPublic?: boolean;
    previousIsPublic?: boolean;
    nextLesson?: NewsLesson;
    previousLesson?: NewsLesson;
  }
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeNextId = assertSafeId(nextLessonId);
  const nextIsPublic = Boolean(options?.nextIsPublic);
  const prevIsPublic = Boolean(options?.previousIsPublic);

  if (previousLessonId && previousLessonId !== safeNextId && ID_PATTERN.test(previousLessonId)) {
    if (prevIsPublic) {
      await upsertLessonProgressRecord(
        safeUid,
        buildProgressSnapshot(previousLessonId, options?.previousLesson, { isTodayLesson: false })
      );
    } else {
      const prevPath = `users/${safeUid}/lessons/${previousLessonId}`;
      try {
        await updateDoc(doc(db, 'users', safeUid, 'lessons', previousLessonId), {
          isTodayLesson: false,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, prevPath);
      }
    }
  }

  if (nextIsPublic) {
    await upsertLessonProgressRecord(
      safeUid,
      buildProgressSnapshot(safeNextId, options?.nextLesson, { isTodayLesson: true })
    );
    return;
  }

  const path = `users/${safeUid}/lessons/${safeNextId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'lessons', safeNextId), {
      isTodayLesson: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLessonProgress(
  uid: string,
  lessonId: string,
  completedSentences: number,
  status: LessonStatus,
  isPublic = false,
  currentLesson?: NewsLesson
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  const clamped = Math.min(FIELD_LIMITS.completedSentencesMax, Math.max(0, completedSentences));
  if (isPublic) {
    await upsertLessonProgressRecord(
      safeUid,
      buildProgressSnapshot(safeLessonId, currentLesson, { completedSentences: clamped, status })
    );
    return;
  }
  const path = `users/${safeUid}/lessons/${safeLessonId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'lessons', safeLessonId), {
      completedSentences: clamped,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLessonGrammarNote(
  uid: string,
  lessonId: string,
  grammarNote: string,
  isPublic = false,
  isAdmin = false
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  if (isPublic && !isAdmin) return;
  const path = isPublic ? `lessons/${safeLessonId}` : `users/${safeUid}/lessons/${safeLessonId}`;
  const ref = isPublic
    ? doc(db, 'lessons', safeLessonId)
    : doc(db, 'users', safeUid, 'lessons', safeLessonId);
  try {
    await updateDoc(ref, {
      grammarNote: clampString(grammarNote, FIELD_LIMITS.grammarNoteMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLessonSvoSummary(
  uid: string,
  lessonId: string,
  svoEn: string,
  svoMl: string,
  isPublic = false,
  isAdmin = false
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  if (isPublic && !isAdmin) return;
  const path = isPublic ? `lessons/${safeLessonId}` : `users/${safeUid}/lessons/${safeLessonId}`;
  const ref = isPublic
    ? doc(db, 'lessons', safeLessonId)
    : doc(db, 'users', safeUid, 'lessons', safeLessonId);
  try {
    await updateDoc(ref, {
      svoEn: clampString(svoEn, FIELD_LIMITS.svoMax),
      svoMl: clampString(svoMl, FIELD_LIMITS.svoMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLessonGrammarInsights(
  uid: string,
  lessonId: string,
  grammarInsights: string,
  isPublic = false,
  isAdmin = false
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  if (isPublic && !isAdmin) return;
  const path = isPublic ? `lessons/${safeLessonId}` : `users/${safeUid}/lessons/${safeLessonId}`;
  const ref = isPublic
    ? doc(db, 'lessons', safeLessonId)
    : doc(db, 'users', safeUid, 'lessons', safeLessonId);
  try {
    await updateDoc(ref, {
      grammarInsights: clampString(grammarInsights, FIELD_LIMITS.grammarInsightsMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLessonReadingDays(
  uid: string,
  lessonId: string,
  readingDays: number,
  isPublic = false,
  currentLesson?: NewsLesson
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  const clamped = Math.min(FIELD_LIMITS.readingDaysMax, Math.max(0, Math.round(readingDays)));
  if (isPublic) {
    await upsertLessonProgressRecord(
      safeUid,
      buildProgressSnapshot(safeLessonId, currentLesson, { readingDays: clamped })
    );
    return;
  }
  const path = `users/${safeUid}/lessons/${safeLessonId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'lessons', safeLessonId), {
      readingDays: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLessonMemorized(
  uid: string,
  lessonId: string,
  isMemorized: boolean,
  status: LessonStatus,
  isPublic = false,
  currentLesson?: NewsLesson
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  if (isPublic) {
    await upsertLessonProgressRecord(
      safeUid,
      buildProgressSnapshot(safeLessonId, currentLesson, { isMemorized, status })
    );
    return;
  }
  const path = `users/${safeUid}/lessons/${safeLessonId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'lessons', safeLessonId), {
      isMemorized,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLessonRecord(
  uid: string,
  lessonId: string,
  isPublic = false,
  isAdmin = false
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeLessonId = assertSafeId(lessonId);
  if (isPublic && !isAdmin) {
    throw new Error('Only the admin can delete public Daily News lessons.');
  }
  const path = isPublic ? `lessons/${safeLessonId}` : `users/${safeUid}/lessons/${safeLessonId}`;
  const ref = isPublic
    ? doc(db, 'lessons', safeLessonId)
    : doc(db, 'users', safeUid, 'lessons', safeLessonId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createVocabularyRecord(
  uid: string,
  word: Omit<VocabularyWord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<VocabularyWord> {
  const safeUid = assertSafeId(uid);
  const wordId = makeSafeId('vocab');
  const path = `users/${safeUid}/vocabulary/${wordId}`;
  const safeSourceLessonId = ID_PATTERN.test(word.sourceLessonId)
    ? word.sourceLessonId.slice(0, 128)
    : '';

  const payload = {
    ownerId: safeUid,
    wordEn: clampString(word.wordEn || '', FIELD_LIMITS.wordEnMax),
    definitionEn: clampString(word.definitionEn || '', FIELD_LIMITS.definitionEnMax),
    meaningMl: clampString(word.meaningMl || '', FIELD_LIMITS.meaningMlMax),
    wordMl: clampString(word.wordMl, FIELD_LIMITS.wordMlMax),
    transliteration: clampString(word.transliteration, FIELD_LIMITS.transliterationMax),
    meaningEn: clampString(word.meaningEn, FIELD_LIMITS.meaningEnMax),
    partOfSpeech: word.partOfSpeech,
    exampleMl: clampString(word.exampleMl, FIELD_LIMITS.exampleMax),
    exampleEn: clampString(word.exampleEn, FIELD_LIMITS.exampleMax),
    sourceLessonId: safeSourceLessonId,
    sourceLabel: clampString(word.sourceLabel, FIELD_LIMITS.sourceLabelMax),
    mastery: word.mastery,
    reviewCount: Math.min(FIELD_LIMITS.reviewCountMax, Math.max(0, word.reviewCount || 0)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', safeUid, 'vocabulary', wordId), payload);
    return {
      ...payload,
      id: wordId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createVocabularyBatch(
  uid: string,
  words: Omit<VocabularyWord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[]
): Promise<VocabularyWord[]> {
  if (words.length === 0) return [];
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}/vocabulary`;
  const batch = writeBatch(db);
  const created: VocabularyWord[] = [];

  for (const word of words.slice(0, 25)) {
    const wordId = makeSafeId('vocab');
    const safeSourceLessonId = ID_PATTERN.test(word.sourceLessonId)
      ? word.sourceLessonId.slice(0, 128)
      : '';
    const payload = {
      ownerId: safeUid,
      wordEn: clampString(word.wordEn || '', FIELD_LIMITS.wordEnMax),
      definitionEn: clampString(word.definitionEn || '', FIELD_LIMITS.definitionEnMax),
      meaningMl: clampString(word.meaningMl || '', FIELD_LIMITS.meaningMlMax),
      wordMl: clampString(word.wordMl, FIELD_LIMITS.wordMlMax),
      transliteration: clampString(word.transliteration, FIELD_LIMITS.transliterationMax),
      meaningEn: clampString(word.meaningEn, FIELD_LIMITS.meaningEnMax),
      partOfSpeech: word.partOfSpeech,
      exampleMl: clampString(word.exampleMl, FIELD_LIMITS.exampleMax),
      exampleEn: clampString(word.exampleEn, FIELD_LIMITS.exampleMax),
      sourceLessonId: safeSourceLessonId,
      sourceLabel: clampString(word.sourceLabel, FIELD_LIMITS.sourceLabelMax),
      mastery: word.mastery,
      reviewCount: Math.min(FIELD_LIMITS.reviewCountMax, Math.max(0, word.reviewCount || 0)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'users', safeUid, 'vocabulary', wordId), payload);
    created.push({ ...payload, id: wordId });
  }

  try {
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateVocabularyMastery(
  uid: string,
  wordId: string,
  mastery: MasteryLevel,
  reviewCount: number
): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeWordId = assertSafeId(wordId);
  const path = `users/${safeUid}/vocabulary/${safeWordId}`;
  const safeCount = Math.min(FIELD_LIMITS.reviewCountMax, Math.max(0, Math.round(reviewCount)));
  try {
    await updateDoc(doc(db, 'users', safeUid, 'vocabulary', safeWordId), {
      mastery,
      reviewCount: safeCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVocabularyRecord(uid: string, wordId: string): Promise<void> {
  const safeUid = assertSafeId(uid);
  const safeWordId = assertSafeId(wordId);
  const path = `users/${safeUid}/vocabulary/${safeWordId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'vocabulary', safeWordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadStarterPackToFirestore(uid: string): Promise<{
  lessons: NewsLesson[];
  vocabulary: VocabularyWord[];
}> {
  const safeUid = assertSafeId(uid);
  const path = `users/${safeUid}`;
  try {
    const batch = writeBatch(db);
    const createdLessons: NewsLesson[] = [];
    const createdVocab: VocabularyWord[] = [];

    for (const lesson of STARTER_LESSONS.slice(0, 3)) {
      const ref = doc(db, 'users', safeUid, 'lessons', lesson.id);
      const payload = {
        ownerId: safeUid,
        visibility: 'personal' as LessonVisibility,
        titleMl: lesson.titleMl,
        titleEn: lesson.titleEn,
        source: lesson.source,
        category: lesson.category,
        level: lesson.level,
        publishedDate: lesson.publishedDate,
        readMinutes: lesson.readMinutes,
        imageKey: 'none' as const,
        summaryEn: lesson.summaryEn,
        bodyMl: lesson.bodyMl,
        bodyEn: lesson.bodyEn,
        svoMl: clampString(lesson.svoMl || '', FIELD_LIMITS.svoMax),
        svoEn: clampString(lesson.svoEn || '', FIELD_LIMITS.svoMax),
        lessonNumber: Math.min(
          FIELD_LIMITS.lessonNumberMax,
          Math.max(0, Math.round(lesson.lessonNumber || 0))
        ),
        lessonLabel: clampString(lesson.lessonLabel || '', FIELD_LIMITS.lessonLabelMax),
        readingDays: Math.min(
          FIELD_LIMITS.readingDaysMax,
          Math.max(0, Math.round(lesson.readingDays || 0))
        ),
        isMemorized: Boolean(lesson.isMemorized),
        grammarInsights: clampString(
          lesson.grammarInsights || '',
          FIELD_LIMITS.grammarInsightsMax
        ),
        practiceItems: clampString(lesson.practiceItems || '', FIELD_LIMITS.practiceItemsMax),
        vocabTip: clampString(lesson.vocabTip || '', FIELD_LIMITS.vocabTipMax),
        grammarNote: lesson.grammarNote,
        isSaved: lesson.isSaved,
        isTodayLesson: lesson.isTodayLesson,
        completedSentences: lesson.completedSentences,
        status: lesson.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, payload);
      createdLessons.push({ ...payload, id: lesson.id });
    }

    for (const word of STARTER_VOCABULARY.slice(0, 6)) {
      const ref = doc(db, 'users', safeUid, 'vocabulary', word.id);
      const payload = {
        ownerId: safeUid,
        wordEn: clampString(word.wordEn || '', FIELD_LIMITS.wordEnMax),
        definitionEn: clampString(word.definitionEn || '', FIELD_LIMITS.definitionEnMax),
        meaningMl: clampString(word.meaningMl || '', FIELD_LIMITS.meaningMlMax),
        wordMl: word.wordMl,
        transliteration: word.transliteration,
        meaningEn: word.meaningEn,
        partOfSpeech: word.partOfSpeech,
        exampleMl: word.exampleMl,
        exampleEn: word.exampleEn,
        sourceLessonId: word.sourceLessonId,
        sourceLabel: word.sourceLabel,
        mastery: word.mastery,
        reviewCount: word.reviewCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, payload);
      createdVocab.push({ ...payload, id: word.id });
    }

    await batch.commit();
    return { lessons: createdLessons, vocabulary: createdVocab };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
