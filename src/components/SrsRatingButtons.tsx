import { formatNextReviewLabel, type SrsRating, type SrsReviewRecord } from '../lib/srs';

interface SrsRatingButtonsProps {
  record?: SrsReviewRecord;
  onRate: (rating: SrsRating) => void;
  compact?: boolean;
}

export function SrsRatingButtons({
  record,
  onRate,
  compact = false,
}: SrsRatingButtonsProps) {
  const statusLabel = formatNextReviewLabel(record);

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--t-ink-muted)]">
        <span className="font-medium">How well did you recall?</span>
        <span className="font-mono tabular-nums text-[var(--t-ink-faint)]">
          {statusLabel}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onRate('hard')}
          className={`${
            compact ? 'min-h-[38px]' : 'min-h-[44px]'
          } px-2 rounded-xl border border-[var(--t-warm-border)] bg-[var(--t-warm-soft)] hover:opacity-90 text-[var(--t-warm-ink)] flex flex-col items-center justify-center transition-opacity cursor-pointer`}
        >
          <span className="text-xs font-semibold leading-tight">Hard</span>
          <span className="font-mono text-[10px] opacity-80 leading-tight">1 day</span>
        </button>

        <button
          type="button"
          onClick={() => onRate('good')}
          className={`${
            compact ? 'min-h-[38px]' : 'min-h-[44px]'
          } px-2 rounded-xl border border-[var(--t-accent-border)] bg-[var(--t-accent-soft)] hover:bg-[var(--t-accent-soft-hover)] text-[var(--t-accent-ink)] flex flex-col items-center justify-center transition-colors cursor-pointer`}
        >
          <span className="text-xs font-semibold leading-tight">Good</span>
          <span className="font-mono text-[10px] opacity-80 leading-tight">3 days</span>
        </button>

        <button
          type="button"
          onClick={() => onRate('easy')}
          className={`${
            compact ? 'min-h-[38px]' : 'min-h-[44px]'
          } px-2 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] flex flex-col items-center justify-center transition-colors cursor-pointer`}
        >
          <span className="text-xs font-semibold leading-tight">Easy</span>
          <span className="font-mono text-[10px] opacity-85 leading-tight">7 days</span>
        </button>
      </div>
    </div>
  );
}
