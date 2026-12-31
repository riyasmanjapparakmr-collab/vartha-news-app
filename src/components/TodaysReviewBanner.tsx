import { CalendarCheck2, ChevronRight, RotateCcw } from 'lucide-react';

interface TodaysReviewBannerProps {
  dueVocabCount: number;
  dueSentenceCount: number;
  onStartReview: () => void;
}

export function TodaysReviewBanner({
  dueVocabCount,
  dueSentenceCount,
  onStartReview,
}: TodaysReviewBannerProps) {
  const totalDue = dueVocabCount + dueSentenceCount;

  if (totalDue === 0) {
    return (
      <section className="rounded-2xl border border-[var(--t-border)] bg-[var(--t-surface)] px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--t-accent-soft)] text-[var(--t-accent)] flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--t-ink)] leading-snug">
              Today&apos;s Review · All caught up
            </p>
            <p className="text-xs text-[var(--t-ink-muted)] leading-snug">
              Every word and key sentence is scheduled for later review.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <button
      type="button"
      onClick={onStartReview}
      className="w-full text-left rounded-2xl border border-[var(--t-warm-border)] bg-[var(--t-warm-soft)] hover:opacity-95 p-4 flex items-center justify-between gap-3 transition-opacity cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-11 h-11 rounded-xl bg-[var(--t-surface)] border border-[var(--t-warm-border)] text-[var(--t-warm-accent)] flex items-center justify-center shrink-0">
          <RotateCcw className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-warm-ink)]">
            Today&apos;s Review
          </p>
          <p className="text-sm font-semibold text-[var(--t-ink)] leading-snug mt-0.5">
            <span className="font-mono tabular-nums">{totalDue}</span>{' '}
            {totalDue === 1 ? 'item' : 'items'} due for review
          </p>
          <p className="text-xs text-[var(--t-ink-secondary)] mt-0.5 font-mono tabular-nums">
            {dueVocabCount} {dueVocabCount === 1 ? 'word' : 'words'} · {dueSentenceCount}{' '}
            {dueSentenceCount === 1 ? 'sentence' : 'sentences'}
          </p>
        </div>
      </div>

      <span className="min-h-[38px] px-3 rounded-xl bg-[var(--t-accent)] text-[var(--t-accent-on)] text-xs font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
        Review
        <ChevronRight className="w-3.5 h-3.5" />
      </span>
    </button>
  );
}
