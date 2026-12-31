import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  PenLine,
  Send,
} from 'lucide-react';
import {
  getLessonDisplayLabel,
  type NewsLesson,
  parsePracticeItems,
  type PracticeItem,
} from '../types';
import { checkEnglishRecall, type EnglishCheckResult } from '../lib/aiApi';
import type { SpeechController } from '../hooks/useSpeechPlayer';
import { SpeakButton } from './SpeakButton';
import { VoiceShadowControls } from './VoiceShadowControls';

interface PracticeCoachViewProps {
  lessons: NewsLesson[];
  selectedLessonId: string | null;
  speech: SpeechController;
  onSelectLesson: (lessonId: string) => void;
  onGoToAddNews: () => void;
}

const MAX_ANSWER_CHARS = 1800;

function PracticePromptCard({
  item,
  lesson,
  index,
  speech,
}: {
  item: PracticeItem;
  lesson: NewsLesson;
  index: number;
  speech: SpeechController;
}) {
  const [answer, setAnswer] = useState('');
  const [showModel, setShowModel] = useState(false);
  const [showMlHint, setShowMlHint] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnglishCheckResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setAnswer('');
    setShowModel(false);
    setShowMlHint(false);
    setError(null);
    setResult(null);
    setCopied(false);
  }, [lesson.id, index]);

  const handleCheck = async () => {
    const trimmed = answer.trim();
    if (trimmed.length < 4) {
      setError('Write at least one short English sentence before checking.');
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const feedback = await checkEnglishRecall({
        recalledText: trimmed,
        referenceTitleEn: lesson.titleEn,
        referenceBodyEn: `${lesson.svoEn ? `${lesson.svoEn}\n` : ''}${lesson.bodyEn}`,
        promptQuestion: item.questionEn,
        modelAnswer: item.modelAnswerEn,
      });
      setResult(feedback);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not check your answer right now.'
      );
    } finally {
      setChecking(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.correctedText) return;
    try {
      await navigator.clipboard.writeText(result.correctedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be blocked
    }
  };

  const isSpeaking = item.type === 'speaking';

  return (
    <article className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--t-accent)]">
            {isSpeaking ? (
              <Mic className="w-3.5 h-3.5" />
            ) : (
              <PenLine className="w-3.5 h-3.5" />
            )}
            <span>{item.label}</span>
          </div>
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-[var(--t-ink)] leading-snug">
            {item.questionEn}
          </h2>
          {showMlHint && item.questionMl && (
            <p className="font-ml text-sm text-[var(--t-ink-muted)] leading-relaxed">
              {item.questionMl}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SpeakButton
            id={`prac-q-${lesson.id}-${index}`}
            text={item.questionEn}
            lang="en"
            label="Listen"
            speech={speech}
            variant="soft"
          />
          {item.questionMl && (
            <button
              type="button"
              onClick={() => setShowMlHint((v) => !v)}
              className="min-h-[38px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-xs font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] cursor-pointer whitespace-nowrap"
            >
              {showMlHint ? 'Hide ML hint' : 'ML hint'}
            </button>
          )}
        </div>
      </div>

      {/* Listen & Shadow Speaking Practice */}
      <div className="p-3.5 rounded-xl bg-[var(--t-canvas)] border border-[var(--t-border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-xs font-medium text-[var(--t-ink-muted)]">
          Shadow speaking (local only)
        </span>
        <VoiceShadowControls
          id={`prac-mic-${lesson.id}-${index}`}
          onBeforePlay={() => speech.stop()}
          compact
        />
      </div>

      {/* Learner Response Box */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[var(--t-ink-muted)]">
          <label htmlFor={`prac-ans-${lesson.id}-${index}`} className="font-medium">
            Your English answer (4–5 lines)
          </label>
          <span className="font-mono tabular-nums text-[var(--t-ink-faint)]">
            {answer.length}/{MAX_ANSWER_CHARS}
          </span>
        </div>
        <textarea
          id={`prac-ans-${lesson.id}-${index}`}
          rows={4}
          maxLength={MAX_ANSWER_CHARS}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Write your own simple English sentences here..."
          className="w-full p-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface-subtle)] text-[15px] text-[var(--t-ink)] leading-relaxed focus:outline-none focus:bg-[var(--t-surface)] focus:border-[var(--t-accent)]"
        />
      </div>

      {error && (
        <p className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-xs">{error}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setShowModel((m) => !m)}
          disabled={!item.modelAnswerEn}
          className="min-h-[44px] px-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] disabled:opacity-40 text-xs sm:text-sm font-medium text-[var(--t-ink)] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          {showModel ? <EyeOff className="w-4 h-4 text-[var(--t-ink-muted)]" /> : <Eye className="w-4 h-4 text-[var(--t-accent)]" />}
          {showModel ? 'Hide Model Answer' : 'Show Model Answer'}
        </button>

        <button
          type="button"
          disabled={checking || answer.trim().length < 4}
          onClick={handleCheck}
          className="min-h-[44px] px-5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-50 text-[var(--t-accent-on)] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          {checking ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Checking...
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              Check with AI
            </>
          )}
        </button>
      </div>

      {/* Answer Key / Model Answer Toggle */}
      {showModel && item.modelAnswerEn && (
        <div className="animate-panel p-4 sm:p-5 rounded-2xl bg-[var(--t-accent-soft)] border border-[var(--t-accent-border)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--t-accent-ink)]">
              Model Answer (Book Answer Key)
            </p>
            <SpeakButton
              id={`prac-mod-${lesson.id}-${index}`}
              text={item.modelAnswerEn}
              lang="en"
              label="Listen (EN)"
              speech={speech}
              variant="outline"
            />
          </div>
          <p className="text-sm sm:text-[15px] text-[var(--t-accent-ink)] leading-relaxed">
            {item.modelAnswerEn}
          </p>
        </div>
      )}

      {/* AI Coach Feedback */}
      {result && (
        <div className="animate-panel pt-5 border-t border-[var(--t-border-subtle)] space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--t-accent)]">{result.accuracyLabel}</p>
            <p className="font-ml text-[15px] text-[var(--t-ink)] leading-relaxed">
              {result.summaryFeedbackMl}
            </p>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--t-canvas)] border border-[var(--t-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--t-ink)]">Polished English version</p>
              <div className="flex items-center gap-2">
                <SpeakButton
                  id={`prac-fix-${lesson.id}-${index}`}
                  text={result.correctedText}
                  lang="en"
                  label="Listen"
                  speech={speech}
                  variant="soft"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-xs font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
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
              </div>
            </div>
            <p className="text-[15px] text-[var(--t-ink)] leading-relaxed">{result.correctedText}</p>
          </div>

          {result.mistakes.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[var(--t-ink-muted)]">
                Grammar corrections explained in Malayalam
              </p>
              <div className="divide-y divide-[var(--t-border-subtle)] border border-[var(--t-border)] rounded-2xl overflow-hidden">
                {result.mistakes.map((m, mi) => (
                  <div key={`${m.original}-${mi}`} className="p-4 bg-[var(--t-surface)] space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                      <span className="text-[var(--t-ink-faint)] line-through">{m.original}</span>
                      <span aria-hidden="true" className="text-[var(--t-ink-faint)]">
                        →
                      </span>
                      <span className="text-[var(--t-accent)] font-medium">{m.correction}</span>
                    </div>
                    <p className="font-ml text-xs sm:text-[13px] text-[var(--t-ink-secondary)] leading-relaxed">
                      {m.explanationMl}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--t-accent)] font-medium">
              Great job — no grammar corrections needed!
            </p>
          )}
        </div>
      )}
    </article>
  );
}

export function PracticeCoachView({
  lessons,
  selectedLessonId,
  speech,
  onSelectLesson,
  onGoToAddNews,
}: PracticeCoachViewProps) {
  const activeLesson = useMemo(() => {
    if (selectedLessonId) {
      const found = lessons.find((l) => l.id === selectedLessonId);
      if (found) return found;
    }
    return lessons.find((l) => l.isTodayLesson) || lessons[0] || null;
  }, [lessons, selectedLessonId]);

  const prompts = useMemo<PracticeItem[]>(() => {
    if (!activeLesson) return [];
    const parsed = parsePracticeItems(activeLesson.practiceItems);
    if (parsed.length > 0) return parsed;
    return [
      {
        type: 'reporting',
        label: 'Be the reporter',
        questionEn: `Write a 4–5 line English news report in your own words based on: "${activeLesson.titleEn}".`,
        questionMl: 'നിങ്ങളുടെ സ്വന്തം വാക്കുകളിൽ 4–5 വരികളിൽ ഈ വാർത്ത ഇംഗ്ലീഷിൽ എഴുതൂ.',
        modelAnswerEn: activeLesson.svoEn
          ? activeLesson.svoEn.replace(/\n+/g, ' ')
          : activeLesson.bodyEn.split('\n').slice(0, 4).join(' '),
      },
      {
        type: 'speaking',
        label: 'Speak for 1 minute',
        questionEn: 'Summarize the main fact, who was involved, and what happens next in simple SVO sentences.',
        questionMl: 'പ്രധാന കാര്യം, ആരാണ് ഉൾപ്പെട്ടത്, ഇനി എന്ത് സംഭവിക്കും എന്ന് ലളിത വാക്യങ്ങളിൽ പറയൂ.',
        modelAnswerEn: activeLesson.summaryEn || activeLesson.titleEn,
      },
    ];
  }, [activeLesson]);

  if (!activeLesson) {
    return (
      <section className="animate-panel py-16 text-center max-w-md mx-auto">
        <h1 className="font-display text-2xl font-semibold text-[var(--t-ink)]">
          No lessons ready for practice
        </h1>
        <p className="mt-2 text-sm text-[var(--t-ink-muted)]">
          Upload your first lesson pages to unlock speaking and writing coaching.
        </p>
        <button
          type="button"
          onClick={onGoToAddNews}
          className="mt-6 min-h-[46px] px-5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-medium cursor-pointer"
        >
          Add news lesson
        </button>
      </section>
    );
  }

  return (
    <div className="animate-panel space-y-6">
      <div className="flex flex-col gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--t-ink)]">
            Practice Area &amp; AI Coach
          </h1>
          <p className="mt-1 text-sm text-[var(--t-ink-muted)]">
            Answer Speaking and Writing prompts from your book, check your English with gentle
            Malayalam explanations, and compare with the Answer Key.
          </p>
        </div>

        <select
          aria-label="Choose lesson to practice"
          value={activeLesson.id}
          onChange={(e) => onSelectLesson(e.target.value)}
          className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-sm font-medium text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
        >
          {lessons.map((l) => (
            <option key={l.id} value={l.id}>
              {getLessonDisplayLabel(l)}
            </option>
          ))}
        </select>
      </div>

      {/* Active Lesson Reference Strip */}
      <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[var(--t-ink-muted)]">
            {activeLesson.lessonNumber && activeLesson.lessonNumber > 0
              ? `Lesson ${activeLesson.lessonNumber} · `
              : ''}
            {activeLesson.source}
          </p>
          <p className="font-display text-base sm:text-lg font-semibold text-[var(--t-ink)] truncate">
            {activeLesson.titleEn}
          </p>
          <p className="font-ml text-xs text-[var(--t-ink-muted)] truncate">{activeLesson.titleMl}</p>
        </div>
        <SpeakButton
          id={`prac-head-${activeLesson.id}`}
          text={activeLesson.titleEn}
          lang="en"
          label="Hear headline"
          speech={speech}
          variant="soft"
        />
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

      <div className="space-y-5">
        {prompts.map((item, idx) => (
          <PracticePromptCard
            key={`${activeLesson.id}-p-${idx}`}
            item={item}
            lesson={activeLesson}
            index={idx}
            speech={speech}
          />
        ))}
      </div>
    </div>
  );
}
