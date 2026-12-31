import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, X } from 'lucide-react';
import type { SpeechController } from '../hooks/useSpeechPlayer';
import type { DueReviewItem, SrsRating } from '../lib/srs';
import { SpeakButton } from './SpeakButton';
import { SrsRatingButtons } from './SrsRatingButtons';
import { VoiceShadowControls } from './VoiceShadowControls';

interface QuickReviewSessionProps {
  open: boolean;
  items: DueReviewItem[];
  speech: SpeechController;
  onRate: (item: DueReviewItem, rating: SrsRating) => Promise<void>;
  onSessionComplete?: () => void;
  onClose: () => void;
}

export function QuickReviewSession({
  open,
  items,
  speech,
  onRate,
  onSessionComplete,
  onClose,
}: QuickReviewSessionProps) {
  const [queue, setQueue] = useState<DueReviewItem[]>([]);
  const [totalInitial, setTotalInitial] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);

  // Snapshot the due queue cleanly when opened so rating items steps sequentially without index jumps
  useEffect(() => {
    if (open) {
      setQueue(items);
      setTotalInitial(items.length);
      setCompleted(0);
      setRevealed(false);
      setRatingBusy(false);
    } else {
      speech.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const activeItem = queue[0] ?? null;
  const progressPct =
    totalInitial > 0 ? Math.min(100, Math.round((completed / totalInitial) * 100)) : 100;

  const handleRate = async (rating: SrsRating) => {
    if (!activeItem || ratingBusy) return;
    speech.stop();
    setRatingBusy(true);
    try {
      await onRate(activeItem, rating);
      const isLastItem = queue.length <= 1;
      setCompleted((prev) => prev + 1);
      setQueue((prev) => prev.slice(1));
      setRevealed(false);
      if (isLastItem) {
        onSessionComplete?.();
      }
    } finally {
      setRatingBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--t-scrim)] backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Today's quick review session"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet w-full max-w-[460px] h-full sm:h-auto sm:max-h-[90vh] bg-[var(--t-canvas)] sm:rounded-3xl border border-[var(--t-border)] flex flex-col overflow-hidden"
      >
        {/* Top bar */}
        <div className="px-4 py-3 bg-[var(--t-surface)] border-b border-[var(--t-border)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[var(--t-ink)] leading-tight">
              Today&apos;s Review
            </h2>
            <p className="text-xs text-[var(--t-ink-muted)] font-mono tabular-nums">
              {activeItem
                ? `${completed + 1} of ${totalInitial}`
                : `${completed} of ${totalInitial} completed`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review session"
            className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)] hover:text-[var(--t-ink)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="h-1.5 w-full bg-[var(--t-surface-track)]">
          <div
            className="h-full bg-[var(--t-warm-accent)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col justify-center">
          {!activeItem ? (
            <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--t-accent-soft)] text-[var(--t-accent)] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-semibold text-[var(--t-ink)]">
                  Session complete
                </h3>
                <p className="text-sm text-[var(--t-ink-muted)] leading-relaxed">
                  You reviewed {completed} {completed === 1 ? 'item' : 'items'}. Each one is now
                  scheduled to return right when you need a refresher.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-6 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-semibold cursor-pointer"
              >
                Back to Today&apos;s Lesson
              </button>
            </div>
          ) : (
            <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 space-y-5">
              {/* Item metadata */}
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--t-ink-muted)]">
                <span className="font-semibold text-[var(--t-warm-ink)] bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] px-2 py-0.5 rounded-md">
                  {activeItem.itemType === 'vocab' ? 'Vocabulary' : 'Key Sentence'}
                </span>
                <span className="truncate">{activeItem.sourceLabel}</span>
              </div>

              {/* Front: English prompt */}
              <div className="space-y-3 py-2">
                <p
                  className={
                    activeItem.itemType === 'vocab'
                      ? 'font-display text-3xl font-semibold text-[var(--t-ink)] leading-tight text-center'
                      : 'text-lg font-semibold text-[var(--t-ink)] leading-relaxed'
                  }
                >
                  {activeItem.frontEn}
                </p>

                <div
                  className={`flex flex-wrap items-center gap-2 ${
                    activeItem.itemType === 'vocab' ? 'justify-center' : ''
                  }`}
                >
                  <SpeakButton
                    id={`srs-front-en-${activeItem.id}`}
                    text={activeItem.frontEn}
                    lang="en"
                    label="Listen (EN)"
                    speech={speech}
                    variant="soft"
                  />
                </div>

                {/* Listen & Shadow right inside review */}
                <div
                  className={`pt-1 ${
                    activeItem.itemType === 'vocab' ? 'flex justify-center' : ''
                  }`}
                >
                  <VoiceShadowControls
                    id={`srs-mic-${activeItem.id}`}
                    onBeforePlay={() => speech.stop()}
                    compact
                  />
                </div>
              </div>

              {/* Reveal or Answer + Rating */}
              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Eye className="w-4 h-4" />
                  Reveal Malayalam answer
                </button>
              ) : (
                <div className="animate-panel space-y-4 pt-4 border-t border-[var(--t-border-subtle)]">
                  <div className="space-y-1.5">
                    <p
                      className={`font-ml font-semibold text-[var(--t-accent)] leading-relaxed ${
                        activeItem.itemType === 'vocab' ? 'text-2xl text-center' : 'text-base'
                      }`}
                    >
                      {activeItem.backMl}
                    </p>
                    {activeItem.extraEn && (
                      <p className="text-sm text-[var(--t-ink-secondary)] leading-relaxed text-center">
                        {activeItem.extraEn}
                      </p>
                    )}
                    {activeItem.extraMl && (
                      <p className="font-ml text-xs text-[var(--t-ink-muted)] leading-relaxed text-center">
                        {activeItem.extraMl}
                      </p>
                    )}
                    <div
                      className={`pt-1 flex ${
                        activeItem.itemType === 'vocab' ? 'justify-center' : ''
                      }`}
                    >
                      <SpeakButton
                        id={`srs-back-ml-${activeItem.id}`}
                        text={activeItem.backMl}
                        lang="ml"
                        label="Listen (ML)"
                        speech={speech}
                        variant="outline"
                      />
                    </div>
                  </div>

                  <SrsRatingButtons
                    record={activeItem.record}
                    onRate={(rating) => void handleRate(rating)}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
