import { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, Loader2, Send } from 'lucide-react';
import type { NewsLesson } from '../types';
import { checkEnglishRecall, type EnglishCheckResult } from '../lib/aiApi';
import type { SpeechController } from '../hooks/useSpeechPlayer';
import { SpeakButton } from './SpeakButton';

interface PracticeCheckSectionProps {
  lesson: NewsLesson;
  speech: SpeechController;
}

const MAX_RECALL_CHARS = 1600;

export function PracticeCheckSection({ lesson, speech }: PracticeCheckSectionProps) {
  const [recalledText, setRecalledText] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnglishCheckResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setRecalledText('');
    setResult(null);
    setError(null);
    setShowHint(false);
    setCopied(false);
  }, [lesson.id]);

  const handleCheck = async () => {
    const trimmed = recalledText.trim();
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
      });
      setResult(feedback);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not check your English right now.'
      );
    } finally {
      setChecking(false);
    }
  };

  const handleCopyCorrected = async () => {
    if (!result?.correctedText) return;
    try {
      await navigator.clipboard.writeText(result.correctedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      id="practice-check"
      className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--t-ink)]">
            Practice &amp; Check
          </h2>
          <p className="mt-1 text-sm text-[var(--t-ink-muted)] max-w-[60ch]">
            Type what you remember from today&apos;s news in English. We&apos;ll correct your
            grammar and explain each change gently in Malayalam.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowHint((h) => !h)}
          className="min-h-[40px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-xs font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap transition-colors cursor-pointer"
        >
          {showHint ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {showHint ? 'Hide Malayalam hint' : 'Show Malayalam hint'}
        </button>
      </div>

      {showHint && (
        <div className="p-4 rounded-xl bg-[var(--t-canvas)] border border-[var(--t-border-subtle)]">
          <p className="text-xs font-medium text-[var(--t-ink-muted)]">Malayalam headline hint</p>
          <p className="mt-1 font-ml text-[15px] text-[var(--t-ink)]">{lesson.titleMl}</p>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[var(--t-ink-muted)]">
          <label htmlFor="recall-input" className="font-medium">
            Your English summary from memory
          </label>
          <span className="font-mono tabular-nums text-[var(--t-ink-faint)]">
            {recalledText.length}/{MAX_RECALL_CHARS}
          </span>
        </div>
        <textarea
          id="recall-input"
          rows={4}
          maxLength={MAX_RECALL_CHARS}
          value={recalledText}
          onChange={(e) => setRecalledText(e.target.value)}
          placeholder="Example: Today Kochi started a solar boat service. It helps daily passengers save money and reduce noise..."
          className="w-full p-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface-subtle)] text-[15px] text-[var(--t-ink)] leading-relaxed focus:outline-none focus:bg-[var(--t-surface)] focus:border-[var(--t-accent)]"
        />

        {error && (
          <p className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-xs">{error}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={!recalledText && !result}
            onClick={() => {
              setRecalledText('');
              setResult(null);
              setError(null);
            }}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] disabled:opacity-40 text-sm font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] transition-colors cursor-pointer"
          >
            Clear
          </button>

          <button
            type="button"
            disabled={checking || recalledText.trim().length < 4}
            onClick={handleCheck}
            className="min-h-[46px] px-5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-50 text-[var(--t-accent-on)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            {checking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Checking your English...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Check my English
              </>
            )}
          </button>
        </div>
      </div>

      {result && (
        <div className="animate-panel pt-5 border-t border-[var(--t-border-subtle)] space-y-5">
          {/* Gentle Malayalam Overview */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--t-accent)]">{result.accuracyLabel}</p>
            <p className="font-ml text-[15px] text-[var(--t-ink)] leading-relaxed">
              {result.summaryFeedbackMl}
            </p>
          </div>

          {/* Corrected English Version */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--t-canvas)] border border-[var(--t-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--t-ink)]">Corrected version</p>
              <div className="flex items-center gap-2">
                <SpeakButton
                  id={`practice-corr-${lesson.id}`}
                  text={result.correctedText}
                  lang="en"
                  label="Listen"
                  speech={speech}
                  variant="soft"
                />
                <button
                  type="button"
                  onClick={handleCopyCorrected}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-xs font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 cursor-pointer"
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
            <p className="text-[15px] sm:text-base text-[var(--t-ink)] leading-relaxed">
              {result.correctedText}
            </p>
          </div>

          {/* Gentle Line-by-Line Explanations in Malayalam */}
          {result.mistakes.length > 0 ? (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[var(--t-ink-muted)]">
                Corrections explained in Malayalam
              </h3>
              <div className="divide-y divide-[var(--t-border-subtle)] border border-[var(--t-border)] rounded-2xl overflow-hidden">
                {result.mistakes.map((item, idx) => (
                  <div key={`${item.original}-${idx}`} className="p-4 bg-[var(--t-surface)] space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                      <span className="text-[var(--t-ink-faint)] line-through">{item.original}</span>
                      <span aria-hidden="true" className="text-[var(--t-ink-faint)]">
                        →
                      </span>
                      <span className="text-[var(--t-accent)] font-medium">{item.correction}</span>
                    </div>
                    <p className="font-ml text-xs sm:text-[13px] text-[var(--t-ink-secondary)] leading-relaxed">
                      {item.explanationMl}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--t-accent)] font-medium">
              No grammar corrections needed — your English sentence structure looks great!
            </p>
          )}
        </div>
      )}
    </section>
  );
}
