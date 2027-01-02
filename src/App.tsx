import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  type AppTab,
  isAdminEmail,
  isPublicLesson,
  type LessonStatus,
  makeSafeId,
  type MasteryLevel,
  type NewsLesson,
  type UserProfile,
  type VocabularyWord,
} from './types';
import { STARTER_LESSONS, STARTER_VOCABULARY } from './data/starterData';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  createLessonRecord,
  createVocabularyBatch,
  createVocabularyRecord,
  deleteLessonRecord,
  deleteVocabularyRecord,
  ensureUserProfile,
  fetchMergedLessons,
  fetchUserFavoriteWords,
  fetchUserLessonNotes,
  fetchUserSrsReviews,
  fetchUserVocabulary,
  loadStarterPackToFirestore,
  pinTodayLesson,
  toggleLessonSaved,
  updateLessonGrammarInsights,
  updateLessonGrammarNote,
  updateLessonMemorized,
  updateLessonProgress,
  updateLessonReadingDays,
  updateLessonSvoSummary,
  updateUserProfileGoal,
  updateUserStreakState,
  updateVocabularyMastery,
  upsertFavoriteWord,
  upsertLessonNote,
  upsertSrsReviewRecord,
} from './lib/dataService';
import {
  type FavoriteWordsMap,
  type LessonNotesMap,
  loadLocalFavoriteWords,
  loadLocalLessonNotes,
  mergeFavoriteWordsMaps,
  mergeLessonNotesMaps,
  PERSONAL_NOTE_MAX_LEN,
  saveLocalFavoriteWords,
  saveLocalLessonNotes,
} from './lib/notesAndFavorites';
import {
  computeUnlockedBadges,
  getEffectiveStreak,
  loadLocalStreak,
  mergeStreakStates,
  recordDailyActivity,
  sanitizeBadges,
  saveLocalStreak,
  type StreakState,
} from './lib/streak';
import {
  buildDueReviewItems,
  createNextReviewRecord,
  type DueReviewItem,
  loadLocalSrsMap,
  mergeSrsMaps,
  saveLocalSrsMap,
  SRS_INTERVAL_DAYS,
  type SrsItemType,
  type SrsRating,
  type SrsReviewMap,
} from './lib/srs';
import { useSpeechPlayer } from './hooks/useSpeechPlayer';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTheme } from './hooks/useTheme';
import { WifiOff } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { BottomTabBar } from './components/BottomTabBar';
import { TodayLessonView } from './components/TodayLessonView';
import { AddNewsView } from './components/AddNewsView';
import { VocabularyView } from './components/VocabularyView';
import { PracticeCoachView } from './components/PracticeCoachView';
import { SavedLibraryView } from './components/SavedLibraryView';
import { AccountSheet } from './components/AccountSheet';
import { WordDetailSheet } from './components/WordDetailSheet';
import { QuickAddWordSheet } from './components/QuickAddWordSheet';
import { QuickReviewSession } from './components/QuickReviewSession';

const LOCAL_SAMPLE_LESSONS: NewsLesson[] = STARTER_LESSONS.map((lesson) => ({
  ...lesson,
  ownerId: 'sample',
}));

const LOCAL_SAMPLE_VOCAB: VocabularyWord[] = STARTER_VOCABULARY.map((word) => ({
  ...word,
  ownerId: 'sample',
}));

interface QuickAddContext {
  key: number;
  exampleMl: string;
  exampleEn: string;
  sourceLessonId: string;
  sourceLabel: string;
}

function VarthaWorkspace() {
  const speech = useSpeechPlayer();
  const isOnline = useOnlineStatus();
  const { theme, setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);

  const [lessons, setLessons] = useState<NewsLesson[]>(LOCAL_SAMPLE_LESSONS);
  const [vocabulary, setVocabulary] = useState<VocabularyWord[]>(LOCAL_SAMPLE_VOCAB);
  const [dataLoading, setDataLoading] = useState(false);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(
    LOCAL_SAMPLE_LESSONS[0].id
  );
  const [selectedWord, setSelectedWord] = useState<VocabularyWord | null>(null);
  const [quickAdd, setQuickAdd] = useState<QuickAddContext | null>(null);
  const [srsMap, setSrsMap] = useState<SrsReviewMap>(() => loadLocalSrsMap());
  const [streak, setStreak] = useState<StreakState>(() => loadLocalStreak());
  const [lessonNotesMap, setLessonNotesMap] = useState<LessonNotesMap>(() =>
    loadLocalLessonNotes()
  );
  const [favoriteWordsMap, setFavoriteWordsMap] = useState<FavoriteWordsMap>(() =>
    loadLocalFavoriteWords()
  );
  const [reviewOpen, setReviewOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setProfile(null);
        setLessons(LOCAL_SAMPLE_LESSONS);
        setVocabulary(LOCAL_SAMPLE_VOCAB);
        setSelectedLessonId(LOCAL_SAMPLE_LESSONS[0].id);
        setSrsMap(loadLocalSrsMap());
        setStreak(loadLocalStreak());
        setLessonNotesMap(loadLocalLessonNotes());
        setFavoriteWordsMap(loadLocalFavoriteWords());
        setAuthReady(true);
        return;
      }

      setDataLoading(true);
      try {
        let userProfile: UserProfile | null = null;
        try {
          userProfile = await ensureUserProfile(nextUser);
          setProfile(userProfile);
        } catch (profileErr) {
          console.error('Profile sync failed:', profileErr);
        }

        const [lessonsRes, vocabRes, srsRes, notesRes, favRes] =
          await Promise.allSettled([
            fetchMergedLessons(nextUser.uid),
            fetchUserVocabulary(nextUser.uid),
            fetchUserSrsReviews(nextUser.uid),
            fetchUserLessonNotes(nextUser.uid),
            fetchUserFavoriteWords(nextUser.uid),
          ]);

        const remoteLessons = lessonsRes.status === 'fulfilled' ? lessonsRes.value : [];
        const remoteVocab = vocabRes.status === 'fulfilled' ? vocabRes.value : [];
        const remoteSrs = srsRes.status === 'fulfilled' ? srsRes.value : {};
        const remoteNotes = notesRes.status === 'fulfilled' ? notesRes.value : {};
        const remoteFavorites = favRes.status === 'fulfilled' ? favRes.value : {};

        console.log('APP LESSONS RESULT:', lessonsRes);
        console.log('APP VOCAB RESULT:', vocabRes);

        if (remoteLessons.length > 0) {
          setLessons(remoteLessons);
          const todayPick =
            remoteLessons.find((l) => l.isTodayLesson) || remoteLessons[0] || null;
          setSelectedLessonId(todayPick ? todayPick.id : null);
        }
        setVocabulary(remoteVocab);

        const mergedSrs = mergeSrsMaps(loadLocalSrsMap(), remoteSrs);
        saveLocalSrsMap(mergedSrs);
        setSrsMap(mergedSrs);

        const mergedNotes = mergeLessonNotesMaps(loadLocalLessonNotes(), remoteNotes);
        saveLocalLessonNotes(mergedNotes);
        setLessonNotesMap(mergedNotes);

        const mergedFavorites = mergeFavoriteWordsMaps(
          loadLocalFavoriteWords(),
          remoteFavorites
        );
        saveLocalFavoriteWords(mergedFavorites);
        setFavoriteWordsMap(mergedFavorites);

        if (userProfile) {
          const remoteStreak: StreakState = {
            streakCount: Number(userProfile.streakCount) || 0,
            longestStreak: Number(userProfile.longestStreak) || 0,
            lastActiveDate: userProfile.lastActiveDate || '',
            unlockedBadges: sanitizeBadges(userProfile.unlockedBadges),
            updatedAtMs: Number(userProfile.streakUpdatedAtMs) || 0,
          };
          const mergedStreak = mergeStreakStates(loadLocalStreak(), remoteStreak);
          const completedTotal = remoteLessons.filter(
            (l) => l.status === 'completed' || l.isMemorized
          ).length;
          const badgesChecked = computeUnlockedBadges(
            mergedStreak.unlockedBadges,
            mergedStreak.longestStreak,
            getEffectiveStreak(mergedStreak),
            completedTotal
          );
          const finalStreak: StreakState = {
            ...mergedStreak,
            unlockedBadges: badgesChecked,
          };
          saveLocalStreak(finalStreak);
          setStreak(finalStreak);

          const needsRemoteStreakSync =
            finalStreak.streakCount !== remoteStreak.streakCount ||
            finalStreak.longestStreak !== remoteStreak.longestStreak ||
            finalStreak.lastActiveDate !== remoteStreak.lastActiveDate ||
            finalStreak.unlockedBadges.join(',') !== remoteStreak.unlockedBadges.join(',');
          if (needsRemoteStreakSync) {
            updateUserStreakState(nextUser.uid, finalStreak).catch(() => {
              // Keep local streak state if cloud sync is temporarily offline
            });
          }
        }
      } catch (err) {
        console.error('Failed to sync account data:', err);
        setAuthError('Could not load your saved cloud library.');
      } finally {
        setDataLoading(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const currentLesson = useMemo(() => {
    if (selectedLessonId) {
      const match = lessons.find((l) => l.id === selectedLessonId);
      if (match) return match;
    }
    return lessons.find((l) => l.isTodayLesson) || lessons[0] || null;
  }, [lessons, selectedLessonId]);

  const isAdmin = useMemo(() => isAdminEmail(user?.email), [user?.email]);

  const currentTodayLesson = useMemo(
    () => lessons.find((l) => l.isTodayLesson) || null,
    [lessons]
  );
  const currentTodayLessonId = currentTodayLesson?.id;

  const dueReview = useMemo(
    () => buildDueReviewItems(lessons, vocabulary, srsMap),
    [lessons, vocabulary, srsMap]
  );

  const completedLessonsCount = useMemo(
    () => lessons.filter((l) => l.status === 'completed' || l.isMemorized).length,
    [lessons]
  );

  const activeStreakCount = useMemo(() => getEffectiveStreak(streak), [streak]);

  // Automatically unlock lesson-count milestone badges when lessons load or change
  useEffect(() => {
    const nextBadges = computeUnlockedBadges(
      streak.unlockedBadges,
      streak.longestStreak,
      getEffectiveStreak(streak),
      completedLessonsCount
    );
    if (nextBadges.join(',') === streak.unlockedBadges.join(',')) {
      return;
    }
    const nextState: StreakState = {
      ...streak,
      unlockedBadges: nextBadges,
      updatedAtMs: Date.now(),
    };
    saveLocalStreak(nextState);
    setStreak(nextState);
    if (user) {
      updateUserStreakState(user.uid, nextState).catch(() => {
        // Best-effort badge sync
      });
    }
  }, [completedLessonsCount, streak, user]);

  const handleRecordActivity = useCallback(
    (extraCompletedCount = 0) => {
      const result = recordDailyActivity(
        streak,
        Math.max(0, completedLessonsCount + extraCompletedCount)
      );
      saveLocalStreak(result.nextState);
      setStreak(result.nextState);

      if (user) {
        updateUserStreakState(user.uid, result.nextState).catch(() => {
          // Best-effort cloud sync
        });
      }

      if (result.newlyUnlocked.length > 0) {
        showToast(`Badge unlocked: ${result.newlyUnlocked[0].title}!`);
      } else if (result.streakIncremented) {
        showToast(`${result.nextState.streakCount} day streak!`);
      }
    },
    [streak, completedLessonsCount, user, showToast]
  );

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      setAccountOpen(false);
      showToast('Signed in to Vartha');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthError(message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
      setAccountOpen(false);
      showToast('Signed out');
    } catch {
      setAuthError('Could not sign out right now.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    dailyGoal: number;
  }) => {
    if (!user) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await updateUserProfileGoal(user.uid, updates);
      setProfile((prev) =>
        prev
          ? { ...prev, displayName: updates.displayName, dailyGoal: updates.dailyGoal }
          : prev
      );
      showToast('Preferences saved');
    } catch {
      setAuthError('Could not update preferences.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoadStarterPack = async () => {
    if (!user) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const seeded = await loadStarterPackToFirestore(user.uid);
      const [remoteLessons, remoteVocab] = await Promise.all([
        fetchMergedLessons(user.uid),
        fetchUserVocabulary(user.uid),
      ]);
      const finalLessons = remoteLessons.length > 0 ? remoteLessons : seeded.lessons;
      const finalVocab = remoteVocab.length > 0 ? remoteVocab : seeded.vocabulary;
      setLessons(finalLessons);
      setVocabulary(finalVocab);
      const todayPick =
        finalLessons.find((l) => l.isTodayLesson) || finalLessons[0] || null;
      setSelectedLessonId(todayPick ? todayPick.id : null);
      setAccountOpen(false);
      showToast('Starter lessons loaded');
    } catch {
      setAuthError('Could not import starter lessons.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateLesson = async (
    lessonInput: Omit<NewsLesson, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extraVocabulary: Omit<VocabularyWord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[] = []
  ) => {
    if (user) {
      const created = await createLessonRecord(
        user.uid,
        lessonInput,
        currentTodayLessonId,
        {
          isAdmin,
          currentTodayIsPublic: isPublicLesson(currentTodayLesson),
        }
      );
      setLessons((prev) => {
        const cleaned = created.isTodayLesson
          ? prev.map((l) => ({ ...l, isTodayLesson: false }))
          : prev;
        return [created, ...cleaned];
      });
      if (extraVocabulary.length > 0) {
        const linkedWords = extraVocabulary.map((w) => ({
          ...w,
          sourceLessonId: created.id,
        }));
        const savedWords = await createVocabularyBatch(user.uid, linkedWords);
        setVocabulary((prev) => [...savedWords, ...prev]);
      }
      setSelectedLessonId(created.id);
      setActiveTab('today');
      const label = created.visibility === 'public' ? 'Public Daily News published' : 'Lesson saved to cloud';
      showToast(
        extraVocabulary.length > 0
          ? `${label} & ${extraVocabulary.length} words`
          : label
      );
      return;
    }

    const localLesson: NewsLesson = {
      ...lessonInput,
      id: makeSafeId('sample-news'),
      ownerId: 'sample',
    };
    setLessons((prev) => {
      const cleaned = localLesson.isTodayLesson
        ? prev.map((l) => ({ ...l, isTodayLesson: false }))
        : prev;
      return [localLesson, ...cleaned];
    });
    if (extraVocabulary.length > 0) {
      const localWords: VocabularyWord[] = extraVocabulary.map((w) => ({
        ...w,
        id: makeSafeId('sample-vocab'),
        ownerId: 'sample',
        sourceLessonId: localLesson.id,
      }));
      setVocabulary((prev) => [...localWords, ...prev]);
    }
    setSelectedLessonId(localLesson.id);
    setActiveTab('today');
    showToast(
      extraVocabulary.length > 0
        ? `Lesson & ${extraVocabulary.length} words added`
        : 'Lesson added to session'
    );
  };

  const handleToggleSave = async (lesson: NewsLesson) => {
    const nextSaved = !lesson.isSaved;
    setLessons((prev) =>
      prev.map((l) => (l.id === lesson.id ? { ...l, isSaved: nextSaved } : l))
    );
    if (user) {
      await toggleLessonSaved(user.uid, lesson.id, nextSaved, isPublicLesson(lesson), lesson);
    }
    showToast(nextSaved ? 'Saved to library' : 'Removed from saved');
  };

  const handlePinToday = async (lesson: NewsLesson) => {
    const previousLesson = currentTodayLesson;
    const previousId = previousLesson?.id;
    setLessons((prev) =>
      prev.map((l) => ({ ...l, isTodayLesson: l.id === lesson.id }))
    );
    setSelectedLessonId(lesson.id);
    if (user) {
      await pinTodayLesson(user.uid, lesson.id, previousId, {
        nextIsPublic: isPublicLesson(lesson),
        previousIsPublic: isPublicLesson(previousLesson),
        nextLesson: lesson,
        previousLesson: previousLesson || undefined,
      });
    }
    setActiveTab('today');
    showToast("Pinned as Today's Lesson");
  };

  const handleUpdateProgress = async (
    lesson: NewsLesson,
    completedCount: number,
    totalCount: number
  ) => {
    const status: LessonStatus =
      completedCount <= 0
        ? 'unread'
        : completedCount >= totalCount
        ? 'completed'
        : 'reading';

    const wasCompleted = lesson.status === 'completed' || Boolean(lesson.isMemorized);
    setLessons((prev) =>
      prev.map((l) =>
        l.id === lesson.id
          ? { ...l, completedSentences: completedCount, status }
          : l
      )
    );
    if (user) {
      await updateLessonProgress(
        user.uid,
        lesson.id,
        completedCount,
        status,
        isPublicLesson(lesson),
        lesson
      );
    }
    if (status === 'completed' && !wasCompleted) {
      handleRecordActivity(1);
    }
  };

  const handleSaveGrammarNote = async (lesson: NewsLesson, grammarNote: string) => {
    setLessons((prev) =>
      prev.map((l) => (l.id === lesson.id ? { ...l, grammarNote } : l))
    );
    if (user) {
      await updateLessonGrammarNote(
        user.uid,
        lesson.id,
        grammarNote,
        isPublicLesson(lesson),
        isAdmin
      );
    }
    showToast('Grammar note saved');
  };

  const handleSaveSvoSummary = async (
    lesson: NewsLesson,
    svoEn: string,
    svoMl: string
  ) => {
    setLessons((prev) =>
      prev.map((l) => (l.id === lesson.id ? { ...l, svoEn, svoMl } : l))
    );
    if (user) {
      await updateLessonSvoSummary(
        user.uid,
        lesson.id,
        svoEn,
        svoMl,
        isPublicLesson(lesson),
        isAdmin
      );
    }
    showToast('4-sentence SVO summary updated');
  };

  const handleSaveGrammarInsights = async (
    lesson: NewsLesson,
    grammarInsights: string
  ) => {
    setLessons((prev) =>
      prev.map((l) => (l.id === lesson.id ? { ...l, grammarInsights } : l))
    );
    if (user) {
      await updateLessonGrammarInsights(
        user.uid,
        lesson.id,
        grammarInsights,
        isPublicLesson(lesson),
        isAdmin
      );
    }
    showToast('Grammar insights updated');
  };

  const handleToggleMemorized = async (lesson: NewsLesson) => {
    const nextMemorized = !lesson.isMemorized;
    const nextStatus: LessonStatus = nextMemorized
      ? 'completed'
      : lesson.completedSentences > 0
      ? 'reading'
      : 'unread';
    const wasCompleted = lesson.status === 'completed' || Boolean(lesson.isMemorized);
    setLessons((prev) =>
      prev.map((l) =>
        l.id === lesson.id
          ? { ...l, isMemorized: nextMemorized, status: nextStatus }
          : l
      )
    );
    if (user) {
      await updateLessonMemorized(
        user.uid,
        lesson.id,
        nextMemorized,
        nextStatus,
        isPublicLesson(lesson),
        lesson
      );
    }
    if (nextMemorized && !wasCompleted) {
      handleRecordActivity(1);
    } else {
      showToast(nextMemorized ? 'Marked as memorized' : 'Moved back to in progress');
    }
  };

  const handleUpdateReadingDays = async (lesson: NewsLesson, days: number) => {
    const safeDays = Math.min(30, Math.max(0, Math.round(days)));
    setLessons((prev) =>
      prev.map((l) => (l.id === lesson.id ? { ...l, readingDays: safeDays } : l))
    );
    if (user) {
      await updateLessonReadingDays(
        user.uid,
        lesson.id,
        safeDays,
        isPublicLesson(lesson),
        lesson
      );
    }
  };

  const handleDeleteLesson = async (lesson: NewsLesson) => {
    const isPub = isPublicLesson(lesson);
    if (isPub && !isAdmin) {
      showToast('Only the admin can delete public Daily News lessons');
      return;
    }
    setLessons((prev) => prev.filter((l) => l.id !== lesson.id));
    if (selectedLessonId === lesson.id) {
      const remaining = lessons.filter((l) => l.id !== lesson.id);
      setSelectedLessonId(remaining[0]?.id ?? null);
    }
    if (user) {
      await deleteLessonRecord(user.uid, lesson.id, isPub, isAdmin);
    }
    showToast('Lesson deleted');
  };

  const handleCreateWord = async (
    wordInput: Omit<VocabularyWord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (user) {
      const created = await createVocabularyRecord(user.uid, wordInput);
      setVocabulary((prev) => [created, ...prev]);
      showToast('Word saved to vocabulary');
      return;
    }

    const localWord: VocabularyWord = {
      ...wordInput,
      id: makeSafeId('sample-vocab'),
      ownerId: 'sample',
    };
    setVocabulary((prev) => [localWord, ...prev]);
    showToast('Word added to session');
  };

  const handleUpdateMastery = async (
    word: VocabularyWord,
    mastery: MasteryLevel
  ) => {
    const nextCount = (word.reviewCount || 0) + 1;
    setVocabulary((prev) =>
      prev.map((w) =>
        w.id === word.id ? { ...w, mastery, reviewCount: nextCount } : w
      )
    );
    setSelectedWord((prev) =>
      prev && prev.id === word.id
        ? { ...prev, mastery, reviewCount: nextCount }
        : prev
    );
    if (user) {
      await updateVocabularyMastery(user.uid, word.id, mastery, nextCount);
    }
  };

  const handleDeleteWord = async (word: VocabularyWord) => {
    setVocabulary((prev) => prev.filter((w) => w.id !== word.id));
    if (user) {
      await deleteVocabularyRecord(user.uid, word.id);
    }
    showToast('Word removed');
  };

  const handleRateSrsItem = useCallback(
    async (params: {
      itemId: string;
      itemType: SrsItemType;
      lessonId: string;
      rating: SrsRating;
      vocabWord?: VocabularyWord;
      silent?: boolean;
    }) => {
      const record = createNextReviewRecord({
        itemId: params.itemId,
        itemType: params.itemType,
        lessonId: params.lessonId,
        rating: params.rating,
        existing: srsMap[params.itemId],
      });

      setSrsMap((prev) => {
        const next = { ...prev, [params.itemId]: record };
        saveLocalSrsMap(next);
        return next;
      });

      if (params.vocabWord) {
        const nextMastery: MasteryLevel =
          params.rating === 'easy' ? 'mastered' : 'learning';
        const nextCount = (params.vocabWord.reviewCount || 0) + 1;
        setVocabulary((prev) =>
          prev.map((w) =>
            w.id === params.vocabWord?.id
              ? { ...w, mastery: nextMastery, reviewCount: nextCount }
              : w
          )
        );
        if (user) {
          updateVocabularyMastery(
            user.uid,
            params.vocabWord.id,
            nextMastery,
            nextCount
          ).catch(() => {
            // Best-effort mastery sync alongside SRS record
          });
        }
      }

      if (user) {
        try {
          await upsertSrsReviewRecord(user.uid, record);
        } catch (err) {
          console.error('Failed to sync SRS review record:', err);
          if (!params.silent) {
            showToast('Saved locally (cloud sync failed)');
          }
          return;
        }
      }

      if (!params.silent) {
        const days = SRS_INTERVAL_DAYS[params.rating];
        showToast(
          days === 1 ? 'Review scheduled for tomorrow' : `Review scheduled in ${days} days`
        );
      }
    },
    [srsMap, user, showToast]
  );

  const handleRateDueItem = useCallback(
    async (item: DueReviewItem, rating: SrsRating) => {
      await handleRateSrsItem({
        itemId: item.id,
        itemType: item.itemType,
        lessonId: item.lessonId,
        rating,
        vocabWord: item.vocabWord,
        silent: true,
      });
    },
    [handleRateSrsItem]
  );

  const handleSavePersonalNote = useCallback(
    async (lessonId: string, note: string) => {
      const safeNote = note.slice(0, PERSONAL_NOTE_MAX_LEN);
      const updatedAtMs = Date.now();
      setLessonNotesMap((prev) => {
        const next = { ...prev, [lessonId]: { lessonId, note: safeNote, updatedAtMs } };
        saveLocalLessonNotes(next);
        return next;
      });
      if (user) {
        try {
          await upsertLessonNote(user.uid, lessonId, safeNote, updatedAtMs);
        } catch (err) {
          console.error('Failed to sync personal note:', err);
          showToast('Saved locally (cloud sync failed)');
          return;
        }
      }
      showToast('Personal note saved');
    },
    [user, showToast]
  );

  const handleToggleFavoriteWord = useCallback(
    async (wordId: string) => {
      const nextFav = !favoriteWordsMap[wordId]?.isFavorite;
      const updatedAtMs = Date.now();
      setFavoriteWordsMap((prev) => {
        const next = { ...prev, [wordId]: { wordId, isFavorite: nextFav, updatedAtMs } };
        saveLocalFavoriteWords(next);
        return next;
      });
      if (user) {
        try {
          await upsertFavoriteWord(user.uid, wordId, nextFav, updatedAtMs);
        } catch (err) {
          console.error('Failed to sync favorite word:', err);
          showToast('Updated locally (cloud sync failed)');
          return;
        }
      }
      showToast(nextFav ? 'Added to My Favorite Words' : 'Removed from favorites');
    },
    [favoriteWordsMap, user, showToast]
  );

  const openQuickAdd = (context?: Partial<Omit<QuickAddContext, 'key'>>) => {
    setQuickAdd({
      key: Date.now(),
      exampleMl: context?.exampleMl || '',
      exampleEn: context?.exampleEn || '',
      sourceLessonId: context?.sourceLessonId || '',
      sourceLabel: context?.sourceLabel || '',
    });
  };

  const handleSelectTab = useCallback(
    (tab: AppTab) => {
      speech.stop();
      setActiveTab(tab);
    },
    [speech]
  );

  return (
    <div className="min-h-screen bg-[var(--t-backdrop)] text-[var(--t-ink)]">
      <div className="w-full max-w-[460px] mx-auto min-h-screen bg-[var(--t-canvas)] flex flex-col sm:border-x sm:border-[var(--t-border)] sm:shadow-[var(--t-shell-shadow)]">
        <Header
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          user={user}
          profile={profile}
          authReady={authReady}
          theme={theme}
          onChangeTheme={setTheme}
          onOpenAccount={() => setAccountOpen(true)}
          streakCount={activeStreakCount}
        />

        {!isOnline && (
          <div
            role="status"
            className="px-4 py-2 bg-[var(--t-warm-soft)] border-b border-[var(--t-warm-border)] text-[var(--t-warm-ink)] text-xs font-medium flex items-center justify-center gap-2"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            Offline Mode — Cached data is being used.
          </div>
        )}

        <main className="flex-1 w-full px-4 pt-5 pb-28">
          {dataLoading ? (
            <div className="py-16 text-center text-sm text-[var(--t-ink-muted)]">
              Loading your reading library...
            </div>
        ) : activeTab === 'today' ? (
          <TodayLessonView
            lesson={currentLesson}
            vocabulary={vocabulary}
            isSampleMode={!user}
            speech={speech}
            srsMap={srsMap}
            dueVocabCount={dueReview.dueVocabCount}
            dueSentenceCount={dueReview.dueSentenceCount}
            onOpenReview={() => {
              speech.stop();
              setReviewOpen(true);
            }}
            onRateSrsItem={handleRateSrsItem}
            onToggleSave={handleToggleSave}
            onUpdateProgress={handleUpdateProgress}
            onSaveGrammarNote={handleSaveGrammarNote}
            onSaveSvoSummary={handleSaveSvoSummary}
            onSaveGrammarInsights={handleSaveGrammarInsights}
            onSelectWord={setSelectedWord}
            onQuickAddWord={(ctx) => openQuickAdd(ctx)}
            onGoToAddNews={() => handleSelectTab('add')}
            onOpenVocabulary={() => handleSelectTab('vocab')}
            onOpenPractice={() => handleSelectTab('practice')}
            onSentenceGameComplete={() => handleRecordActivity(0)}
            personalNote={
              currentLesson ? lessonNotesMap[currentLesson.id]?.note || '' : ''
            }
            onSavePersonalNote={handleSavePersonalNote}
            favoriteMap={favoriteWordsMap}
            onToggleFavoriteWord={handleToggleFavoriteWord}
          />
        ) : activeTab === 'add' ? (
          <AddNewsView
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            onRequireAuth={() => setAccountOpen(true)}
            onCreateLesson={handleCreateLesson}
          />
        ) : activeTab === 'vocab' ? (
          <VocabularyView
            words={vocabulary}
            lessons={lessons}
            speech={speech}
            srsMap={srsMap}
            favoriteMap={favoriteWordsMap}
            onToggleFavoriteWord={handleToggleFavoriteWord}
            onRateSrsItem={handleRateSrsItem}
            onSelectWord={setSelectedWord}
            onUpdateMastery={handleUpdateMastery}
            onOpenAddWord={() => openQuickAdd()}
          />
        ) : activeTab === 'practice' ? (
          <PracticeCoachView
            lessons={lessons}
            selectedLessonId={selectedLessonId}
            speech={speech}
            onSelectLesson={(id) => setSelectedLessonId(id)}
            onGoToAddNews={() => handleSelectTab('add')}
          />
        ) : (
          <SavedLibraryView
            lessons={lessons}
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            streak={streak}
            onOpenLesson={(lesson) => {
              speech.stop();
              setSelectedLessonId(lesson.id);
              setActiveTab('today');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onToggleSave={handleToggleSave}
            onToggleMemorized={handleToggleMemorized}
            onUpdateReadingDays={handleUpdateReadingDays}
            onPinToday={handlePinToday}
            onDeleteLesson={handleDeleteLesson}
            onLoadStarterPack={handleLoadStarterPack}
            onGoToAddNews={() => handleSelectTab('add')}
          />
        )}
        </main>

        <BottomTabBar activeTab={activeTab} onSelectTab={handleSelectTab} />
      </div>

      <AccountSheet
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        user={user}
        profile={profile}
        lessonCount={lessons.length}
        vocabCount={vocabulary.length}
        busy={authBusy}
        error={authError}
        theme={theme}
        onChangeTheme={setTheme}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSaveProfile={handleSaveProfile}
        onLoadStarterPack={handleLoadStarterPack}
      />

      <WordDetailSheet
        word={selectedWord}
        speech={speech}
        onClose={() => setSelectedWord(null)}
        onUpdateMastery={handleUpdateMastery}
        onDelete={handleDeleteWord}
      />

      {quickAdd && (
        <QuickAddWordSheet
          key={quickAdd.key}
          open={true}
          onClose={() => setQuickAdd(null)}
          defaultExampleMl={quickAdd.exampleMl}
          defaultExampleEn={quickAdd.exampleEn}
          defaultSourceLessonId={quickAdd.sourceLessonId}
          defaultSourceLabel={quickAdd.sourceLabel}
          onCreate={handleCreateWord}
        />
      )}

      <QuickReviewSession
        open={reviewOpen}
        items={dueReview.items}
        speech={speech}
        onRate={handleRateDueItem}
        onSessionComplete={() => handleRecordActivity(0)}
        onClose={() => setReviewOpen(false)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[var(--t-toast-bg)] text-[var(--t-toast-ink)] text-xs font-medium shadow-md whitespace-nowrap animate-panel"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VarthaWorkspace />
    </ErrorBoundary>
  );
}
