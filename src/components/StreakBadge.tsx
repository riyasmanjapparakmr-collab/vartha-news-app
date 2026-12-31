import { Flame } from 'lucide-react';

interface StreakBadgeProps {
  streakCount: number;
  compact?: boolean;
  onClick?: () => void;
}

export function StreakBadge({
  streakCount,
  compact = false,
  onClick,
}: StreakBadgeProps) {
  const active = streakCount > 0;
  const label = compact
    ? `${streakCount}`
    : `${streakCount} Day Streak`;

  const classes = `min-h-[34px] ${
    compact ? 'px-2.5 text-xs' : 'px-3 text-xs'
  } rounded-xl border font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums transition-colors ${
    active
      ? 'bg-[var(--t-warm-soft)] border-[var(--t-warm-border)] text-[var(--t-warm-ink)]'
      : 'bg-[var(--t-surface)] border-[var(--t-border)] text-[var(--t-ink-muted)]'
  } ${onClick ? 'cursor-pointer hover:opacity-90' : ''}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${streakCount} day learning streak`}
        title={`${streakCount} Day Streak`}
        className={classes}
      >
        <Flame
          className={`w-3.5 h-3.5 ${
            active ? 'text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]' : 'text-[var(--t-ink-faint)]'
          }`}
        />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span
      aria-label={`${streakCount} day learning streak`}
      title={`${streakCount} Day Streak`}
      className={classes}
    >
      <Flame
        className={`w-3.5 h-3.5 ${
          active ? 'text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]' : 'text-[var(--t-ink-faint)]'
        }`}
      />
      <span>{label}</span>
    </span>
  );
}
