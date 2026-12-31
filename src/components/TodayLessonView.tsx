import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Star,
} from 'lucide-react';
import {
  buildParallelSentences,
  FIELD_LIMITS,
  formatLessonBadge,
  formatReadableDate,
  getVocabEnglish,
  getVocabMalayalam,
  type NewsLesson,
  parseGrammarInsights,
  serializeGrammarInsights,
  type VocabularyWord,
} from '../types';
import { SpeakButton } from './SpeakButton';
import { PracticeCheckSection } from './PracticeCheckSection';
import { TodaysReviewBanner } from './TodaysReviewBanner';
import { VoiceShadowControls } from './VoiceShadowControls';
import { SrsRatingButtons } from './SrsRatingButtons';
import { SentenceBuilderGame } from './SentenceBuilderGame';
import { LessonQuickQuiz } from './LessonQuickQuiz';
import { MyNotesSection } from './MyNotesSection';
import type { FavoriteWordsMap } from '../lib/notesAndFavorites';
import {
  makeSentenceSrsId,
  type SrsItemType,
  type SrsRating,
  type SrsReviewMap,
} from '../lib/srs';
import {
  generateGrammarInsights,
  generateSvoSummary,
  TTS_VOICES,
  type TtsVoice,
} from '../lib/aiApi';
import type { SpeechController } from '../hooks/useSpeechPlayer';

type RecallMode = 'both' | 'hide-en' | 'hide-ml';

interface TodayLessonViewProps {
  lesson: NewsLesson | null;
  vocabulary: VocabularyWord[];
  isSampleMode: boolean;
  speech: SpeechController;
  srsMap: SrsReviewMap;
  dueVocabCount: number;
  dueSentenceCount: number;
  onOpenReview: () => void;
  onRateSrsItem: (params: {
    itemId: string;
    itemType: SrsItemType;
    lessonId: string;
    rating: SrsRating;
    vocabWord?: VocabularyWord;
  }) => Promise<void>;
  onToggleSave: (lesson: NewsLesson) => Promise<void>;
  onUpdateProgress: (lesson: NewsLesson, completedCount: number, totalCount: number) => Promise<void>;
  onSaveGrammarNote: (lesson: NewsLesson, note: string) => Promise<void>;
  onSaveSvoSummary: (lesson: NewsLesson, svoEn: string, svoMl: string) => Promise<void>;
  onSaveGrammarInsights: (lesson: NewsLesson, grammarInsights: string) => Promise<void>;
  onSelectWord: (word: VocabularyWord) => void;
  onQuickAddWord: (context: {
    exampleMl: string;
    exampleEn: string;
    sourceLessonId: string;
    sourceLabel: string;
  }) => void;
  onGoToAddNews: () => void;
  onOpenVocabulary: () => void;
  onOpenPractice: () => void;
  onSentenceGameComplete: () => void;
  personalNote: string;
  onSavePersonalNote: (lessonId: string, note: string) => Promise<void>;
  favoriteMap: FavoriteWordsMap;
  onToggleFavoriteWord: (wordId: string) => Promise<void>;
}

export function TodayLessonView({
  lesson,
  vocabulary,
  isSampleMode,
  speech,
  srsMap,
  dueVocabCount,
  dueSentenceCount,
  onOpenReview,
  onRateSrsItem,
  onToggleSave,
  onUpdateProgress,
  onSaveGrammarNote,
  onSaveSvoSummary,
  onSaveGrammarInsights,
  onSelectWord,
  onQuickAddWord,
  onGoToAddNews,
  onOpenVocabulary,
  onOpenPractice,
  onSentenceGameComplete,
  personalNote,
  onSavePersonalNote,
  favoriteMap,
  onToggleFavoriteWord,
}: TodayLessonViewProps) {
  const [recallMode, setRecallMode] = useState<RecallMode>('both');
  const [revealedSet, setRevealedSet] = useState<Record<number, boolean>>({});
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [svoBusy, setSvoBusy] = useState(false);
  const [svoError, setSvoError] = useState<string | null>(null);
  const [grammarBusy, setGrammarBusy] = useState(false);
  const [grammarError, setGrammarError] = useState<string | null>(null);
  const [svoHiddenSet, setSvoHiddenSet] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setNoteDraft(lesson?.grammarNote || '');
    setNoteSaved(false);
    setRevealedSet({});
    setSvoHiddenSet({});
    setSvoError(null);
    setGrammarError(null);
  }, [lesson?.id, lesson?.grammarNote]);

  const sentences = useMemo(() => {
    if (!lesson) return [];
    return buildParallelSentences(lesson.bodyMl, lesson.bodyEn);
  }, [lesson]);

  const svoPairs = useMemo(() => {
    if (!lesson) return [];
    if (lesson.svoEn?.trim() || lesson.svoMl?.trim()) {
      return buildParallelSentences(lesson.svoMl || '', lesson.svoEn || '').slice(0, 4);
    }
    return sentences.slice(0, 4);
  }, [lesson, sentences]);

  const hasDedicatedSvo = Boolean(lesson?.svoEn?.trim());

  const grammarInsights = useMemo(
    () => parseGrammarInsights(lesson?.grammarInsights),
    [lesson?.grammarInsights]
  );

  const lessonVocab = useMemo(() => {
    if (!lesson) return [];
    const linked = vocabulary.filter((w) => w.sourceLessonId === lesson.id);
    return linked.length > 0 ? linked : vocabulary.slice(0, 4);
  }, [lesson, vocabulary]);

  if (!lesson) {
    return (
      <section className="animate-panel py-16 text-center max-w-md mx-auto">
        <h1 className="font-display text-2xl font-semibold text-[var(--t-ink)]">
          No lesson selected yet
        </h1>
        <p className="mt-2 text-sm text-[var(--t-ink-muted)] leading-relaxed">
          Upload a news photo or add an English-Malayalam article to start memorizing key
          sentences and vocabulary.
        </p>
        <button
          type="button"
          onClick={onGoToAddNews}
          className="mt-6 min-h-[48px] px-5 py-2.5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-medium transition-colors cursor-pointer"
        >
          Add your first news lesson
        </button>
      </section>
    );
  }

  const totalSentences = sentences.length;
  const studiedCount = Math.min(totalSentences, Math.max(0, lesson.completedSentences));
  const progressPercent = totalSentences > 0 ? Math.round((studiedCount / totalSentences) * 100) : 0;

  const handleToggleSentence = async (sentenceIndex: number) => {
    const nextCount = sentenceIndex === studiedCount ? sentenceIndex - 1 : Math.max(sentenceIndex, 0);
    await onUpdateProgress(lesson, nextCount, totalSentences);
  };

  const handleCopy = async (index: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      // Clipboard may be restricted
    }
  };

  const handleSaveNote = async () => {
    if (noteDraft.trim() === (lesson.grammarNote || '').trim()) return;
    await onSaveGrammarNote(lesson, noteDraft);
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 1800);
  };

  const handleSwitchRecallMode = (nextMode: RecallMode) => {
    setRecallMode(nextMode);
    setRevealedSet({});
  };

  const toggleRevealSentence = (index: number) => {
    setRevealedSet((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  const revealAll = () => {
    const next: Record<number, boolean> = {};
    for (const s of sentences) next[s.index] = true;
    setRevealedSet(next);
  };

  const hideAll = () => setRevealedSet({});

  const handleGenerateSvo = async () => {
    setSvoBusy(true);
    setSvoError(null);
    try {
      const pairs = await generateSvoSummary({
        titleEn: lesson.titleEn,
        bodyMl: lesson.bodyMl,
        bodyEn: lesson.bodyEn,
      });
      const svoEn = pairs.map((p) => p.en).filter(Boolean).join('\n');
      const svoMl = pairs.map((p) => p.ml).filter(Boolean).join('\n');
      await onSaveSvoSummary(lesson, svoEn, svoMl);
    } catch (err) {
      setSvoError(
        err instanceof Error ? err.message : 'Could not build the SVO summary right now.'
      );
    } finally {
      setSvoBusy(false);
    }
  };

  const handleGenerateGrammar = async () => {
    setGrammarBusy(true);
    setGrammarError(null);
    try {
      const insights = await generateGrammarInsights({
        titleEn: lesson.titleEn,
        bodyEn: lesson.bodyEn,
        bodyMl: lesson.bodyMl,
      });
      await onSaveGrammarInsights(lesson, serializeGrammarInsights(insights));
    } catch (err) {
      setGrammarError(
        err instanceof Error ? err.message : 'Could not analyze grammar right now.'
      );
    } finally {
      setGrammarBusy(false);
    }
  };

  const revealedCount = sentences.filter((s) => revealedSet[s.index]).length;

  return (
    <div className="animate-panel space-y-5">
      {/* Spaced Repetition Daily Review Banner */}
      <TodaysReviewBanner
        dueVocabCount={dueVocabCount}
        dueSentenceCount={dueSentenceCount}
        onStartReview={onOpenReview}
      />

      {/* Compact Editorial Lesson Header Card */}
      <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl overflow-hidden">
        <div className="p-5 flex flex-col gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              {formatLessonBadge(lesson.lessonNumber) && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] font-mono text-[11px] font-semibold tracking-[0.06em] text-[var(--t-warm-ink)] tabular-nums whitespace-nowrap shrink-0">
                  {formatLessonBadge(lesson.lessonNumber)}
                </span>
              )}
              <p className="text-xs text-[var(--t-ink-muted)] leading-snug">
                <span className="font-medium text-[var(--t-ink-secondary)]">
                  {lesson.category}
                </span>
                <span aria-hidden="true"> · </span>
                {formatReadableDate(lesson.publishedDate)}
                <span aria-hidden="true"> · </span>
                {lesson.level}
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">{lesson.readMinutes} min</span>
                {isSampleMode && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[var(--t-accent)] font-medium">Sample edition</span>
                  </>
                )}
              </p>
            </div>

            <h1 className="mt-3.5 font-display text-[22px] sm:text-[24px] font-semibold text-[var(--t-ink)] leading-[1.28] [text-wrap:balance]">
              {lesson.titleEn}
            </h1>

            <p className="mt-2 font-ml text-[16px] font-medium text-[var(--t-ink-secondary)] leading-[1.68]">
              {lesson.titleMl}
            </p>

            {lesson.summaryEn && (
              <p className="mt-3 text-sm text-[var(--t-ink-muted)] leading-relaxed max-w-[62ch]">
                {lesson.summaryEn}
              </p>
            )}
          </div>

          <div className="space-y-4 pt-4 border-t border-[var(--t-border)]">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-[var(--t-ink-muted)] font-medium">
                  {lesson.source}
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums text-[var(--t-ink)]">
                    {studiedCount}/{totalSentences} sentences
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[var(--t-accent)] font-medium">
                  {progressPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-[var(--t-surface-track)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--t-warm-accent)] rounded-full transition-all duration-200"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleSave(lesson)}
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    lesson.isSaved
                      ? 'bg-[var(--t-accent-soft)] text-[var(--t-accent)] hover:bg-[var(--t-accent-soft-hover)]'
                      : 'bg-[var(--t-accent)] text-[var(--t-accent-on)] hover:bg-[var(--t-accent-hover)]'
                  }`}
                >
                  <Bookmark
                    className="w-4 h-4"
                    fill={lesson.isSaved ? 'currentColor' : 'none'}
                  />
                  {lesson.isSaved ? 'Saved' : 'Save lesson'}
                </button>

                <SpeakButton
                  id={`hero-en-${lesson.id}`}
                  text={lesson.titleEn}
                  lang="en"
                  label="Listen (EN)"
                  speech={speech}
                  variant="soft"
                />

                <SpeakButton
                  id={`hero-ml-${lesson.id}`}
                  text={lesson.titleMl}
                  lang="ml"
                  label="Listen (ML)"
                  speech={speech}
                  variant="outline"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  onQuickAddWord({
                    exampleMl: sentences[0]?.ml || '',
                    exampleEn: sentences[0]?.en || '',
                    sourceLessonId: lesson.id,
                    sourceLabel: lesson.titleEn.slice(0, 40),
                  })
                }
                className="min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-sm font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 text-[var(--t-accent)]" />
                Add word
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Key Sentences (SVO Summary) */}
      <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
              4 key sentences (SVO summary)
            </h2>
            <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">
              Short Subject + Verb + Object lines designed for fast daily memorization.
            </p>
          </div>

          <button
            type="button"
            disabled={svoBusy}
            onClick={handleGenerateSvo}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] disabled:opacity-60 text-xs font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap transition-colors cursor-pointer"
          >
            {svoBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--t-accent)]" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-[var(--t-accent)]" />
            )}
            {svoBusy
              ? 'Generating...'
              : hasDedicatedSvo
              ? 'Refresh SVO'
              : 'Create SVO summary'}
          </button>
        </div>

        {svoError && (
          <p className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-xs">{svoError}</p>
        )}

        <div className="grid grid-cols-1 gap-3">
          {svoPairs.map((pair) => {
            const srsId = makeSentenceSrsId(lesson.id, pair.index);
            const isHidden = Boolean(svoHiddenSet[pair.index]);
            const toggleSvoHidden = () =>
              setSvoHiddenSet((prev) => ({
                ...prev,
                [pair.index]: !prev[pair.index],
              }));

            return (
              <div
                key={pair.index}
                className="p-4 rounded-xl bg-[var(--t-canvas)] border border-[var(--t-border-subtle)] flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <span className="font-mono text-xs font-medium text-[var(--t-accent)] tabular-nums pt-0.5">
                    {String(pair.index).padStart(2, '0')}
                  </span>
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[15px] font-semibold text-[var(--t-ink)] leading-snug">
                        {pair.en}
                      </p>
                      <button
                        type="button"
                        onClick={toggleSvoHidden}
                        aria-label={isHidden ? 'Reveal Malayalam answer' : 'Hide Malayalam to recall'}
                        className="shrink-0 min-h-[28px] px-2 rounded-lg text-[11px] font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-accent)] hover:bg-[var(--t-surface)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        {isHidden ? (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Reveal</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Test</span>
                          </>
                        )}
                      </button>
                    </div>

                    {isHidden ? (
                      <button
                        type="button"
                        onClick={toggleSvoHidden}
                        className="w-full p-2.5 rounded-lg border border-dashed border-[var(--t-border-strong)] bg-[var(--t-surface)] text-left text-xs text-[var(--t-ink-muted)] hover:border-[var(--t-accent)] cursor-pointer transition-colors"
                      >
                        Try recalling the Malayalam meaning, then tap Reveal.
                      </button>
                    ) : (
                      <p className="font-ml text-sm text-[var(--t-ink-muted)] leading-relaxed">
                        {pair.ml}
                      </p>
                    )}
                  </div>
                </div>

                {/* Listen (with speed toggle) & Shadow (Record/Stop/Play) */}
                <div className="pl-7 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    {pair.en && (
                      <SpeakButton
                        id={`svo-en-${lesson.id}-${pair.index}`}
                        text={pair.en}
                        lang="en"
                        label="English"
                        speech={speech}
                      />
                    )}
                    {!isHidden && pair.ml && (
                      <SpeakButton
                        id={`svo-ml-${lesson.id}-${pair.index}`}
                        text={pair.ml}
                        lang="ml"
                        label="Malayalam"
                        speech={speech}
                      />
                    )}
                  </div>

                  <VoiceShadowControls
                    id={`svo-mic-${lesson.id}-${pair.index}`}
                    onBeforePlay={() => speech.stop()}
                    compact
                  />
                </div>

                {/* Spaced Repetition Quick Rating below revealed answer */}
                {!isHidden && pair.en && (
                  <div className="pl-7 pt-2.5 border-t border-[var(--t-border-subtle)]">
                    <SrsRatingButtons
                      compact
                      record={srsMap[srsId]}
                      onRate={(rating) =>
                        void onRateSrsItem({
                          itemId: srsId,
                          itemType: 'sentence',
                          lessonId: lesson.id,
                          rating,
                        })
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Sentence Builder Game (SVO Structure Practice) */}
      <SentenceBuilderGame
        lessonId={lesson.id}
        pairs={svoPairs}
        speech={speech}
        onGameComplete={onSentenceGameComplete}
      />

      {/* Parallel Reader & Study Stack */}
      <div className="space-y-5">
        {/* Parallel Sentence Reader + Memorization / Active Recall Mode */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
                  Parallel reader
                </h2>
                <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">
                  Hide one language to practice active recall, then tap Reveal to check.
                </p>
              </div>

              <select
                aria-label="Reading voice"
                value={speech.voice}
                onChange={(e) => speech.setVoice(e.target.value as TtsVoice)}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-xs font-medium text-[var(--t-ink)] self-start sm:self-auto focus:outline-none focus:border-[var(--t-accent)]"
              >
                {TTS_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    Voice: {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div
                role="group"
                aria-label="Memorization active recall mode"
                className="inline-flex flex-wrap items-center p-1 bg-[var(--t-surface-track)] rounded-xl"
              >
                {(
                  [
                    { id: 'both', label: 'Show both' },
                    { id: 'hide-ml', label: 'Hide Malayalam' },
                    { id: 'hide-en', label: 'Hide English' },
                  ] as { id: RecallMode; label: string }[]
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSwitchRecallMode(option.id)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      recallMode === option.id
                        ? 'bg-[var(--t-surface)] text-[var(--t-accent)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                        : 'text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              {recallMode !== 'both' && (
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono tabular-nums text-[var(--t-ink-faint)]">
                    {revealedCount}/{totalSentences} revealed
                  </span>
                  <button
                    type="button"
                    onClick={revealedCount < totalSentences ? revealAll : hideAll}
                    className="min-h-[36px] font-medium text-[var(--t-accent)] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {revealedCount < totalSentences ? 'Reveal all' : 'Hide all'}
                  </button>
                </div>
              )}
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

          <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl divide-y divide-[var(--t-border-subtle)]">
            {sentences.map((pair) => {
              const isStudied = pair.index <= studiedCount;
              const isRevealed = Boolean(revealedSet[pair.index]);
              const hideMl = recallMode === 'hide-ml' && !isRevealed;
              const hideEn = recallMode === 'hide-en' && !isRevealed;

              return (
                <article
                  key={pair.index}
                  className="p-5 sm:p-6 transition-colors hover:bg-[var(--t-surface-subtle)]"
                >
                  <div className="flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => handleToggleSentence(pair.index)}
                      aria-label={
                        isStudied
                          ? `Mark sentence ${pair.index} unread`
                          : `Mark sentence ${pair.index} studied`
                      }
                      className={`mt-0.5 min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        isStudied
                          ? 'bg-[var(--t-accent)] text-[var(--t-accent-on)]'
                          : 'border border-[var(--t-border-strong)] text-[var(--t-ink-faint)] hover:border-[var(--t-accent)] hover:text-[var(--t-accent)]'
                      }`}
                    >
                      {isStudied ? (
                        <Check className="w-4 h-4" strokeWidth={2.5} />
                      ) : (
                        <span className="font-mono text-xs tabular-nums">
                          {String(pair.index).padStart(2, '0')}
                        </span>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2.5">
                      {/* English Sentence (Primary) or Recall Placeholder */}
                      {hideEn ? (
                        <div className="p-3.5 rounded-xl border border-dashed border-[var(--t-border-strong)] bg-[var(--t-canvas)] flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs text-[var(--t-ink-muted)]">
                            Recall the English sentence from memory.
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRevealSentence(pair.index)}
                            className="min-h-[38px] px-3.5 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Reveal
                          </button>
                        </div>
                      ) : (
                        <p className="text-[16px] sm:text-[17px] font-medium text-[var(--t-ink)] leading-relaxed">
                          {pair.en}
                        </p>
                      )}

                      {/* Malayalam Translation (Supporting) or Recall Placeholder */}
                      {hideMl ? (
                        <div className="p-3.5 rounded-xl border border-dashed border-[var(--t-border-strong)] bg-[var(--t-canvas)] flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs text-[var(--t-ink-muted)]">
                            Recall the Malayalam translation from memory.
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRevealSentence(pair.index)}
                            className="min-h-[38px] px-3.5 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Reveal
                          </button>
                        </div>
                      ) : (
                        <p className="font-ml text-[15px] text-[var(--t-ink-muted)] leading-[1.75]">
                          {pair.ml}
                        </p>
                      )}

                      <div className="pt-1 flex flex-wrap items-center gap-4 text-xs">
                        {!hideEn && pair.en && (
                          <SpeakButton
                            id={`sent-en-${lesson.id}-${pair.index}`}
                            text={pair.en}
                            lang="en"
                            label="English"
                            speech={speech}
                          />
                        )}
                        {!hideMl && pair.ml && (
                          <SpeakButton
                            id={`sent-ml-${lesson.id}-${pair.index}`}
                            text={pair.ml}
                            lang="ml"
                            label="Malayalam"
                            speech={speech}
                          />
                        )}
                        {recallMode !== 'both' && isRevealed && (
                          <button
                            type="button"
                            onClick={() => toggleRevealSentence(pair.index)}
                            className="min-h-[36px] inline-flex items-center gap-1 text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] cursor-pointer"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                            Hide again
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onQuickAddWord({
                              exampleMl: pair.ml,
                              exampleEn: pair.en,
                              sourceLessonId: lesson.id,
                              sourceLabel: lesson.titleEn.slice(0, 40),
                            })
                          }
                          className="min-h-[36px] inline-flex items-center gap-1 text-[var(--t-accent)] font-medium hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Save word
                        </button>
                        {!hideMl && !hideEn && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(pair.index, `${pair.en}\n${pair.ml}`)
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] cursor-pointer"
                          >
                            {copiedIndex === pair.index ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[var(--t-accent)]" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Key Vocabulary & Grammar Note */}
        <aside className="space-y-5">
          <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
                Key vocabulary
              </h2>
              <button
                type="button"
                onClick={onOpenVocabulary}
                className="text-xs font-medium text-[var(--t-accent)] hover:underline whitespace-nowrap cursor-pointer"
              >
                View all
              </button>
            </div>

            {lessonVocab.length === 0 ? (
              <p className="text-sm text-[var(--t-ink-muted)]">
                No words linked yet. Tap &ldquo;Save word&rdquo; below any sentence to build your list.
              </p>
            ) : (
              <div className="divide-y divide-[var(--t-border-subtle)]">
                {lessonVocab.map((word) => {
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
                      className="w-full py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-left group cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-medium text-[var(--t-ink)] group-hover:text-[var(--t-accent)] transition-colors truncate">
                          {getVocabEnglish(word)}
                        </p>
                        <p className="font-ml text-xs text-[var(--t-ink-muted)] truncate mt-0.5">
                          {getVocabMalayalam(word)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onToggleFavoriteWord(word.id);
                        }}
                        aria-label={isFav ? 'Remove from favorite words' : 'Add to favorite words'}
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center hover:bg-[var(--t-warm-soft)] transition-colors cursor-pointer shrink-0"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            isFav
                              ? 'text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]'
                              : 'text-[var(--t-ink-faint)]'
                          }`}
                        />
                      </button>
                      <ChevronRight className="w-4 h-4 text-[var(--t-ink-faint)] group-hover:text-[var(--t-accent)] shrink-0" />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
                Grammar note
              </h2>
              <span className="font-mono text-[11px] text-[var(--t-ink-faint)] tabular-nums">
                {noteDraft.length}/{FIELD_LIMITS.grammarNoteMax}
              </span>
            </div>
            <textarea
              rows={4}
              maxLength={FIELD_LIMITS.grammarNoteMax}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write down suffixes, compound words, or translation notes from this article."
              className="w-full p-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface-subtle)] text-sm text-[var(--t-ink)] leading-relaxed focus:outline-none focus:bg-[var(--t-surface)] focus:border-[var(--t-accent)]"
            />
            <button
              type="button"
              onClick={handleSaveNote}
              className="w-full min-h-[42px] rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-sm font-medium text-[var(--t-ink)] transition-colors cursor-pointer"
            >
              {noteSaved ? 'Note saved' : 'Save note'}
            </button>
          </section>
        </aside>
      </div>

      {/* Grammar & Sentence Patterns Section */}
      <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
              Grammar &amp; sentence patterns
            </h2>
            <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">
              Key tense rules, SVO patterns, and useful phrases from this news article explained in
              Malayalam.
            </p>
          </div>

          <button
            type="button"
            disabled={grammarBusy}
            onClick={handleGenerateGrammar}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] disabled:opacity-60 text-xs font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap transition-colors cursor-pointer"
          >
            {grammarBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--t-accent)]" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-[var(--t-accent)]" />
            )}
            {grammarBusy
              ? 'Analyzing...'
              : grammarInsights.length > 0
              ? 'Refresh insights'
              : 'Generate grammar insights'}
          </button>
        </div>

        {grammarError && (
          <p className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-xs">{grammarError}</p>
        )}

        {grammarInsights.length === 0 ? (
          <div className="p-5 rounded-xl bg-[var(--t-canvas)] border border-dashed border-[var(--t-border-strong)] text-sm text-[var(--t-ink-muted)]">
            No grammar breakdown saved for this lesson yet. Click{' '}
            <span className="font-medium text-[var(--t-ink)]">Generate grammar insights</span> to
            identify the key tense patterns and sentence rules explained simply in Malayalam.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {grammarInsights.map((rule, idx) => (
              <article
                key={`${rule.title}-${idx}`}
                className="p-4 sm:p-5 rounded-xl bg-[var(--t-canvas)] border border-[var(--t-border-subtle)] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--t-ink)]">{rule.title}</h3>
                    {rule.pattern && (
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--t-accent)]">
                        {rule.pattern}
                      </p>
                    )}
                  </div>
                  <p className="font-ml text-[13px] text-[var(--t-ink-secondary)] leading-relaxed">
                    {rule.explanationMl}
                  </p>
                </div>

                {rule.exampleEn && (
                  <div className="pt-3 border-t border-[var(--t-border)] space-y-1.5">
                    <p className="text-xs font-medium text-[var(--t-ink)] leading-snug">
                      &ldquo;{rule.exampleEn}&rdquo;
                    </p>
                    {rule.exampleMl && (
                      <p className="font-ml text-[11px] text-[var(--t-ink-muted)] leading-relaxed">
                        {rule.exampleMl}
                      </p>
                    )}
                    <SpeakButton
                      id={`gram-en-${lesson.id}-${idx}`}
                      text={rule.exampleEn}
                      lang="en"
                      label="Listen"
                      speech={speech}
                    />
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-[var(--t-border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--t-ink-muted)]">
            Ready to speak for 1 minute or write your own 4–5 line news report?
          </p>
          <button
            type="button"
            onClick={onOpenPractice}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--t-accent-soft)] hover:bg-[var(--t-accent-soft-hover)] text-[var(--t-accent)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            Open Practice Area &amp; AI Coach
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Quick Recall Practice Section */}
      <PracticeCheckSection lesson={lesson} speech={speech} />

      {/* 5-Minute Lesson Quick Quiz */}
      <LessonQuickQuiz
        lesson={lesson}
        svoPairs={svoPairs}
        lessonVocab={lessonVocab}
        allVocabulary={vocabulary}
        grammarInsights={grammarInsights}
      />

      {/* Personal Lesson Notes */}
      <MyNotesSection
        lessonId={lesson.id}
        savedNote={personalNote}
        onSaveNote={onSavePersonalNote}
      />
    </div>
  );
}
