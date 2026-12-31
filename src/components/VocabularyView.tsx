import { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Plus,
  RotateCw,
  Search,
  Shuffle,
  Star,
} from 'lucide-react';
import {
  getLessonDisplayLabel,
  getVocabDefinition,
  getVocabEnglish,
  getVocabMalayalam,
  type MasteryLevel,
  type NewsLesson,
  PARTS_OF_SPEECH,
  type PartOfSpeech,
  type VocabularyWord,
} from '../types';
import type { SpeechController } from '../hooks/useSpeechPlayer';
import { SpeakButton } from './SpeakButton';
import { SrsRatingButtons } from './SrsRatingButtons';
import {
  makeVocabSrsId,
  type SrsItemType,
  type SrsRating,
  type SrsReviewMap,
} from '../lib/srs';
import type { FavoriteWordsMap } from '../lib/notesAndFavorites';

type VocabViewMode = 'flashcards' | 'list' | 'favorites' | 'quiz';
type QuizType = 'match' | 'blank';
type MasteryFilter = 'all' | MasteryLevel;

interface VocabularyViewProps {
  words: VocabularyWord[];
  lessons: NewsLesson[];
  speech: SpeechController;
  srsMap: SrsReviewMap;
  favoriteMap: FavoriteWordsMap;
  onToggleFavoriteWord: (wordId: string) => Promise<void>;
  onRateSrsItem: (params: {
    itemId: string;
    itemType: SrsItemType;
    lessonId: string;
    rating: SrsRating;
    vocabWord?: VocabularyWord;
  }) => Promise<void>;
  onSelectWord: (word: VocabularyWord) => void;
  onUpdateMastery: (word: VocabularyWord, mastery: MasteryLevel) => Promise<void>;
  onOpenAddWord: () => void;
}

const MASTERY_LABELS: Record<MasteryLevel, string> = {
  new: 'New',
  learning: 'Learning',
  mastered: 'Mastered',
};

const DEFAULT_VOCAB_TIP =
  'Read each English word aloud, connect it to the news headline, and say one simple SVO sentence using it today.';

function maskWordInSentence(sentence: string, wordEn: string): string {
  if (!sentence || !wordEn) return sentence;
  const escaped = wordEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b${escaped}\\w*\\b`, 'i');
  if (pattern.test(sentence)) {
    return sentence.replace(pattern, '_______');
  }
  return `${sentence}  [ _______ ]`;
}

export function VocabularyView({
  words,
  lessons,
  speech,
  srsMap,
  favoriteMap,
  onToggleFavoriteWord,
  onRateSrsItem,
  onSelectWord,
  onUpdateMastery,
  onOpenAddWord,
}: VocabularyViewProps) {
  const [viewMode, setViewMode] = useState<VocabViewMode>('flashcards');
  const [quizType, setQuizType] = useState<QuizType>('match');
  const [search, setSearch] = useState('');
  const [lessonFilter, setLessonFilter] = useState<string>('all');
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>('all');
  const [posFilter, setPosFilter] = useState<'all' | PartOfSpeech>('all');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizSelection, setQuizSelection] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState({ correct: 0, total: 0 });
  const [quizSeed, setQuizSeed] = useState(0);

  const selectedLesson = useMemo(
    () => (lessonFilter === 'all' ? null : lessons.find((l) => l.id === lessonFilter) ?? null),
    [lessons, lessonFilter]
  );

  const activeTip = selectedLesson?.vocabTip?.trim() || DEFAULT_VOCAB_TIP;

  const stats = useMemo(() => {
    const mastered = words.filter((w) => w.mastery === 'mastered').length;
    const learning = words.filter((w) => w.mastery === 'learning').length;
    const fresh = words.filter((w) => w.mastery === 'new').length;
    return { total: words.length, mastered, learning, fresh };
  }, [words]);

  const favoriteWords = useMemo(
    () => words.filter((w) => Boolean(favoriteMap[w.id]?.isFavorite)),
    [words, favoriteMap]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return words.filter((w) => {
      if (viewMode === 'favorites' && !favoriteMap[w.id]?.isFavorite) return false;
      if (viewMode !== 'favorites' && lessonFilter !== 'all' && w.sourceLessonId !== lessonFilter) return false;
      if (masteryFilter !== 'all' && w.mastery !== masteryFilter) return false;
      if (posFilter !== 'all' && w.partOfSpeech !== posFilter) return false;
      if (!q) return true;
      return (
        getVocabEnglish(w).toLowerCase().includes(q) ||
        getVocabMalayalam(w).toLowerCase().includes(q) ||
        getVocabDefinition(w).toLowerCase().includes(q) ||
        w.transliteration.toLowerCase().includes(q)
      );
    });
  }, [words, search, lessonFilter, masteryFilter, posFilter, viewMode, favoriteMap]);

  const safeCardIndex = filtered.length > 0 ? cardIndex % filtered.length : 0;
  const activeCard = filtered[safeCardIndex] ?? null;

  const handleStep = (delta: number) => {
    if (filtered.length === 0) return;
    setFlipped(false);
    setCardIndex((prev) => (prev + delta + filtered.length) % filtered.length);
  };

  // Build deterministic-ish multiple choice options for the current quiz word
  const quizPool = filtered.length >= 2 ? filtered : words;
  const safeQuizIndex = quizPool.length > 0 ? quizIndex % quizPool.length : 0;
  const quizWord = quizPool[safeQuizIndex] ?? null;

  const quizOptions = useMemo(() => {
    if (!quizWord || quizPool.length === 0) return [];
    const distractors = quizPool
      .filter((w) => w.id !== quizWord.id)
      .map((w, i) => ({
        w,
        weight: ((i * 17 + quizSeed * 13 + safeQuizIndex * 7) % 31),
      }))
      .sort((a, b) => a.weight - b.weight)
      .slice(0, 3)
      .map((entry) => entry.w);

    const combined = [quizWord, ...distractors];
    return combined
      .map((w, i) => ({
        w,
        order: (i * 11 + quizSeed * 5 + safeQuizIndex * 3 + w.id.length) % 19,
      }))
      .sort((a, b) => a.order - b.order)
      .map((entry) => entry.w);
  }, [quizWord, quizPool, quizSeed, safeQuizIndex]);

  const handleAnswerQuiz = (chosenId: string) => {
    if (!quizWord || quizSelection !== null) return;
    setQuizSelection(chosenId);
    const isCorrect = chosenId === quizWord.id;
    setQuizScore((prev) => ({
      correct: prev.correct + (isCorrect ? 1 : 0),
      total: prev.total + 1,
    }));
  };

  const handleNextQuiz = () => {
    setQuizSelection(null);
    setQuizIndex((prev) => prev + 1);
  };

  const handleRestartQuiz = () => {
    setQuizSelection(null);
    setQuizIndex(0);
    setQuizScore({ correct: 0, total: 0 });
    setQuizSeed((s) => s + 1);
  };

  return (
    <div className="animate-panel space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--t-ink)]">
            Vocabulary
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--t-ink-muted)] font-mono tabular-nums">
            {stats.total} words · {stats.fresh} new · {stats.learning} learning · {stats.mastered} mastered
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <div className="inline-flex flex-wrap items-center p-1 bg-[var(--t-surface-track)] rounded-xl gap-0.5">
            {(
              [
                { id: 'flashcards', label: 'Flashcards' },
                { id: 'list', label: 'Word list' },
                { id: 'favorites', label: `Favorites (${favoriteWords.length})` },
                { id: 'quiz', label: 'Quick quiz' },
              ] as { id: VocabViewMode; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setViewMode(mode.id);
                  setFlipped(false);
                }}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                  viewMode === mode.id
                    ? 'bg-[var(--t-surface)] text-[var(--t-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]'
                }`}
              >
                {mode.id === 'favorites' && (
                  <Star
                    className={`w-3 h-3 ${
                      favoriteWords.length > 0
                        ? 'text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]'
                        : 'text-[var(--t-ink-faint)]'
                    }`}
                  />
                )}
                {mode.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenAddWord}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add word
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[var(--t-ink-faint)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCardIndex(0);
              }}
              placeholder="Search English word or Malayalam"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
            />
          </div>

          <select
            aria-label="Filter by lesson"
            value={lessonFilter}
            onChange={(e) => {
              setLessonFilter(e.target.value);
              setCardIndex(0);
              setQuizIndex(0);
              setQuizSelection(null);
            }}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-xs font-medium text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          >
            <option value="all">All lessons</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {getLessonDisplayLabel(l)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-[var(--t-surface-track)] rounded-xl">
            {(['all', 'new', 'learning', 'mastered'] as MasteryFilter[]).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => {
                  setMasteryFilter(level);
                  setCardIndex(0);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  masteryFilter === level
                    ? 'bg-[var(--t-surface)] text-[var(--t-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]'
                }`}
              >
                {level}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by part of speech"
            value={posFilter}
            onChange={(e) => {
              setPosFilter(e.target.value as 'all' | PartOfSpeech);
              setCardIndex(0);
            }}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-xs font-medium text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          >
            <option value="all">All types</option>
            {PARTS_OF_SPEECH.map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Vocabulary Building Technique Note */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] flex items-start gap-3">
        <Lightbulb className="w-4 h-4 text-[var(--t-warm-accent)] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[var(--t-warm-ink)]">
            Vocabulary building technique
            {selectedLesson ? ` · ${getLessonDisplayLabel(selectedLesson)}` : ''}
          </p>
          <p className="text-sm text-[var(--t-ink-secondary)] leading-relaxed">{activeTip}</p>
        </div>
      </div>

      {speech.error && (
        <div className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-xs flex items-center justify-between gap-3">
          <span>{speech.error}</span>
          <button
            type="button"
            onClick={speech.clearError}
            className="font-medium underline whitespace-nowrap cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Empty State */}
      {filtered.length === 0 && viewMode !== 'quiz' ? (
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-10 text-center space-y-2">
          <p className="font-display text-lg font-semibold text-[var(--t-ink)]">
            {viewMode === 'favorites' ? 'No favorite words yet' : 'No matching words found'}
          </p>
          <p className="text-sm text-[var(--t-ink-muted)]">
            {viewMode === 'favorites'
              ? 'Tap the star icon on any flashcard or word list item to save it here for weekly revision.'
              : 'Try clearing your filter or add a new English-Malayalam vocabulary word.'}
          </p>
        </div>
      ) : viewMode === 'flashcards' ? (
        /* Interactive 3D Flip Flashcards (English Front -> Malayalam + Definition + Example Back) */
        <div className="max-w-xl mx-auto space-y-5">
          <div className="flex items-center justify-between text-xs text-[var(--t-ink-muted)]">
            <span className="font-mono tabular-nums">
              Card {safeCardIndex + 1} of {filtered.length}
            </span>
            <span>
              {activeCard?.partOfSpeech} · {activeCard ? MASTERY_LABELS[activeCard.mastery] : ''}
            </span>
          </div>

          {activeCard && (
            <div className="flip-scene">
              <div
                role="button"
                tabIndex={0}
                aria-label={flipped ? 'Show English front' : 'Flip card to reveal meaning'}
                onClick={() => setFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setFlipped((f) => !f);
                  }
                }}
                className={`flip-card w-full min-h-[300px] sm:min-h-[320px] cursor-pointer ${
                  flipped ? 'is-flipped' : ''
                }`}
              >
                {/* Front Face: English Word + Listen + Star Bookmark */}
                <div className="flip-face absolute inset-0 bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-accent)]/45 rounded-3xl p-7 sm:p-8 flex flex-col items-center justify-center text-center gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onToggleFavoriteWord(activeCard.id);
                    }}
                    aria-label={
                      favoriteMap[activeCard.id]?.isFavorite
                        ? 'Remove from My Favorite Words'
                        : 'Save to My Favorite Words'
                    }
                    className="absolute top-4 right-4 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-[var(--t-warm-soft)] transition-colors cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        favoriteMap[activeCard.id]?.isFavorite
                          ? 'text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]'
                          : 'text-[var(--t-ink-faint)]'
                      }`}
                    />
                  </button>
                  <p className="text-xs font-medium text-[var(--t-ink-faint)]">
                    {activeCard.partOfSpeech}
                  </p>
                  <p className="font-display text-3xl sm:text-4xl font-semibold text-[var(--t-ink)] leading-tight">
                    {getVocabEnglish(activeCard)}
                  </p>
                  <div
                    className="pt-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <SpeakButton
                      id={`fc-en-${activeCard.id}`}
                      text={getVocabEnglish(activeCard)}
                      lang="en"
                      label="Listen (EN)"
                      speech={speech}
                      variant="soft"
                    />
                  </div>
                  <p className="pt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--t-ink-muted)]">
                    <RotateCw className="w-3.5 h-3.5" />
                    Tap card to flip for Malayalam &amp; definition
                  </p>
                </div>

                {/* Back Face: Malayalam Meaning + English Definition + Example Sentence */}
                <div className="flip-face flip-face-back absolute inset-0 bg-[var(--t-surface)] border border-[var(--t-accent)]/35 rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-4 overflow-y-auto">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onToggleFavoriteWord(activeCard.id);
                    }}
                    aria-label={
                      favoriteMap[activeCard.id]?.isFavorite
                        ? 'Remove from My Favorite Words'
                        : 'Save to My Favorite Words'
                    }
                    className="absolute top-4 right-4 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-[var(--t-warm-soft)] transition-colors cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        favoriteMap[activeCard.id]?.isFavorite
                          ? 'text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]'
                          : 'text-[var(--t-ink-faint)]'
                      }`}
                    />
                  </button>
                  <div className="text-center space-y-1.5">
                    <p className="text-xs font-medium text-[var(--t-ink-muted)]">
                      {getVocabEnglish(activeCard)}
                    </p>
                    <p className="font-ml text-2xl sm:text-[26px] font-semibold text-[var(--t-accent)] leading-snug">
                      {getVocabMalayalam(activeCard)}
                    </p>
                    <p className="text-sm text-[var(--t-ink)] leading-relaxed max-w-md mx-auto">
                      {getVocabDefinition(activeCard)}
                    </p>
                  </div>

                  {(activeCard.exampleEn || activeCard.exampleMl) && (
                    <div className="p-3.5 rounded-xl bg-[var(--t-canvas)] text-left space-y-1">
                      {activeCard.exampleEn && (
                        <p className="text-xs sm:text-[13px] font-medium text-[var(--t-ink)] leading-relaxed">
                          {activeCard.exampleEn}
                        </p>
                      )}
                      {activeCard.exampleMl && (
                        <p className="font-ml text-xs text-[var(--t-ink-muted)] leading-relaxed">
                          {activeCard.exampleMl}
                        </p>
                      )}
                    </div>
                  )}

                  <div
                    className="flex flex-wrap items-center justify-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <SpeakButton
                      id={`fc-back-en-${activeCard.id}`}
                      text={activeCard.exampleEn || getVocabEnglish(activeCard)}
                      lang="en"
                      label="Example (EN)"
                      speech={speech}
                      variant="soft"
                    />
                    <SpeakButton
                      id={`fc-back-ml-${activeCard.id}`}
                      text={getVocabMalayalam(activeCard)}
                      lang="ml"
                      label="Malayalam"
                      speech={speech}
                      variant="outline"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Spaced Repetition Rating (shown below the revealed answer) */}
          {activeCard && flipped ? (
            <div className="animate-panel bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-3.5">
              <SrsRatingButtons
                record={srsMap[makeVocabSrsId(activeCard.id)]}
                onRate={(rating) => {
                  void onRateSrsItem({
                    itemId: makeVocabSrsId(activeCard.id),
                    itemType: 'vocab',
                    lessonId: activeCard.sourceLessonId || '',
                    rating,
                    vocabWord: activeCard,
                  }).then(() => {
                    setFlipped(false);
                    if (filtered.length > 1) {
                      setCardIndex((prev) => (prev + 1) % filtered.length);
                    }
                  });
                }}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="w-full min-h-[48px] rounded-xl border border-[var(--t-accent-border)] bg-[var(--t-accent-soft)] hover:bg-[var(--t-accent-soft-hover)] text-sm font-medium text-[var(--t-accent-ink)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              Reveal answer &amp; rate recall
            </button>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => handleStep(-1)}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-sm font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <button
              type="button"
              onClick={() => handleStep(1)}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-sm font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : viewMode === 'list' || viewMode === 'favorites' ? (
        /* Word List & My Favorite Words (English First) */
        <div className="space-y-3.5">
          {viewMode === 'favorites' && (
            <div className="p-4 rounded-2xl bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Star className="w-4 h-4 text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--t-warm-ink)]">
                    My Favorite Words
                  </p>
                  <p className="text-[11px] text-[var(--t-ink-secondary)]">
                    All starred words from every lesson for weekly revision.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-[var(--t-warm-ink)] tabular-nums shrink-0">
                {filtered.length}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5">
            {filtered.map((word) => {
              const isFav = Boolean(favoriteMap[word.id]?.isFavorite);
              return (
                <div
                  key={word.id}
                  onClick={() => onSelectWord(word)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectWord(word);
                    }
                  }}
                  className="bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-accent)]/45 rounded-2xl p-5 text-left transition-colors flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs text-[var(--t-ink-faint)]">
                        {word.partOfSpeech}
                        <span aria-hidden="true"> · </span>
                        <span
                          className={
                            word.mastery === 'mastered'
                              ? 'text-[var(--t-accent)] font-medium'
                              : word.mastery === 'learning'
                              ? 'text-[var(--t-ink)] font-medium'
                              : 'text-[var(--t-ink-faint)]'
                          }
                        >
                          {MASTERY_LABELS[word.mastery]}
                        </span>
                        {viewMode === 'favorites' && word.sourceLabel && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="truncate">{word.sourceLabel}</span>
                          </>
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onToggleFavoriteWord(word.id);
                        }}
                        aria-label={isFav ? 'Remove from My Favorite Words' : 'Add to My Favorite Words'}
                        className="min-w-[36px] min-h-[36px] -mt-1.5 -mr-1.5 rounded-xl flex items-center justify-center hover:bg-[var(--t-warm-soft)] transition-colors cursor-pointer shrink-0"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            isFav
                              ? 'text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]'
                              : 'text-[var(--t-ink-faint)]'
                          }`}
                        />
                      </button>
                    </div>
                    <p className="mt-1 font-display text-xl font-semibold text-[var(--t-ink)]">
                      {getVocabEnglish(word)}
                    </p>
                    <p className="font-ml text-sm text-[var(--t-accent)] mt-0.5">
                      {getVocabMalayalam(word)}
                    </p>
                <p className="text-xs text-[var(--t-ink-muted)] mt-1.5 line-clamp-2">
                  {getVocabDefinition(word)}
                </p>
              </div>
              <div
                className="pt-3 border-t border-[var(--t-border-subtle)] flex items-center justify-between gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateMastery(word, 'learning')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                      word.mastery === 'learning'
                        ? 'bg-[var(--t-accent-soft)] text-[var(--t-accent)]'
                        : 'text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)]'
                    }`}
                  >
                    Learning
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateMastery(word, 'mastered')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                      word.mastery === 'mastered'
                        ? 'bg-[var(--t-accent)] text-[var(--t-accent-on)]'
                        : 'text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)]'
                    }`}
                  >
                    Mastered
                  </button>
                </div>
                <SpeakButton
                  id={`list-word-${word.id}`}
                  text={getVocabEnglish(word)}
                  lang="en"
                  label="Listen"
                  speech={speech}
                />
              </div>
            </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Quick Quiz Mode (Match the Meaning / Fill in the Blank) */
        <div className="max-w-xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-[var(--t-surface-track)] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setQuizType('match');
                  setQuizSelection(null);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                  quizType === 'match'
                    ? 'bg-[var(--t-surface)] text-[var(--t-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[var(--t-ink-muted)]'
                }`}
              >
                Match meaning
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuizType('blank');
                  setQuizSelection(null);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                  quizType === 'blank'
                    ? 'bg-[var(--t-surface)] text-[var(--t-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[var(--t-ink-muted)]'
                }`}
              >
                Fill in the blank
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[var(--t-ink-muted)]">
              <span className="font-mono tabular-nums font-medium text-[var(--t-ink)]">
                Score: {quizScore.correct}/{quizScore.total}
              </span>
              <button
                type="button"
                onClick={handleRestartQuiz}
                className="min-h-[34px] inline-flex items-center gap-1 text-[var(--t-accent)] font-medium hover:underline cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Shuffle
              </button>
            </div>
          </div>

          {!quizWord ? (
            <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-8 text-center text-sm text-[var(--t-ink-muted)]">
              Add at least two vocabulary words to start a quick quiz.
            </div>
          ) : (
            <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--t-accent)] font-mono tabular-nums">
                  Question {safeQuizIndex + 1} of {quizPool.length}
                </p>

                {quizType === 'match' ? (
                  <>
                    <p className="text-xs text-[var(--t-ink-muted)]">
                      Choose the correct Malayalam meaning for:
                    </p>
                    <p className="font-display text-3xl font-semibold text-[var(--t-ink)]">
                      {getVocabEnglish(quizWord)}
                    </p>
                    <p className="text-xs text-[var(--t-ink-faint)]">{quizWord.partOfSpeech}</p>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-[var(--t-ink-muted)]">
                      Pick the English word that fits the blank:
                    </p>
                    <p className="text-lg font-medium text-[var(--t-ink)] leading-relaxed">
                      {maskWordInSentence(
                        quizWord.exampleEn || getVocabDefinition(quizWord),
                        getVocabEnglish(quizWord)
                      )}
                    </p>
                    <p className="font-ml text-xs text-[var(--t-ink-muted)]">
                      Hint: {getVocabMalayalam(quizWord)}
                    </p>
                  </>
                )}
              </div>

              <div className="space-y-2.5">
                {quizOptions.map((opt) => {
                  const isChosen = quizSelection === opt.id;
                  const isCorrect = opt.id === quizWord.id;
                  const showResult = quizSelection !== null;

                  let classes =
                    'bg-[var(--t-surface-subtle)] border-[var(--t-border)] text-[var(--t-ink)] hover:border-[var(--t-accent)]/55';
                  if (showResult && isCorrect) {
                    classes = 'bg-[var(--t-accent-soft)] border-[var(--t-accent)] text-[var(--t-accent-ink)] font-medium';
                  } else if (showResult && isChosen && !isCorrect) {
                    classes = 'bg-[var(--t-danger-soft)] border-[var(--t-danger-border)] text-[var(--t-danger-ink)]';
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={showResult}
                      onClick={() => handleAnswerQuiz(opt.id)}
                      className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:cursor-default ${classes}`}
                    >
                      <span className={quizType === 'match' ? 'font-ml' : 'font-medium'}>
                        {quizType === 'match'
                          ? getVocabMalayalam(opt)
                          : getVocabEnglish(opt)}
                      </span>
                      {showResult && isCorrect && (
                        <Check className="w-4 h-4 text-[var(--t-accent)] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {quizSelection !== null && (
                <div className="pt-3 border-t border-[var(--t-border-subtle)] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-[var(--t-ink)]">
                      {quizSelection === quizWord.id ? 'Correct!' : `Answer: ${getVocabEnglish(quizWord)}`}
                    </p>
                    <p className="text-xs text-[var(--t-ink-muted)]">
                      {getVocabDefinition(quizWord)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextQuiz}
                    className="min-h-[42px] px-4 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    Next question
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
