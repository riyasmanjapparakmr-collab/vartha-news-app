import { Loader2, Square, Volume2 } from 'lucide-react';
import type { SpeechController } from '../hooks/useSpeechPlayer';

interface SpeakButtonProps {
  id: string;
  text: string;
  lang: 'ml' | 'en' | 'auto';
  label: string;
  speech: SpeechController;
  variant?: 'inline' | 'soft' | 'outline';
  showSpeedToggle?: boolean;
  className?: string;
}

const SPEED_LABELS: Record<0.75 | 1 | 1.25, string> = {
  0.75: '0.75x',
  1: '1x',
  1.25: '1.25x',
};

const SPEED_TITLE: Record<0.75 | 1 | 1.25, string> = {
  0.75: 'Slow (0.75x) — tap for Normal',
  1: 'Normal (1x) — tap for Fast',
  1.25: 'Fast (1.25x) — tap for Slow',
};

export function SpeakButton({
  id,
  text,
  lang,
  label,
  speech,
  variant = 'inline',
  showSpeedToggle = lang === 'en',
  className = '',
}: SpeakButtonProps) {
  const isPlaying = speech.playingId === id;
  const isLoading = speech.loadingId === id;
  const disabled = !text.trim();

  const variantClasses =
    variant === 'soft'
      ? isPlaying
        ? 'min-h-[40px] px-3.5 rounded-xl bg-[var(--t-accent)] text-[var(--t-accent-on)]'
        : 'min-h-[40px] px-3.5 rounded-xl bg-[var(--t-accent-soft)] hover:bg-[var(--t-accent-soft-hover)] text-[var(--t-accent)]'
      : variant === 'outline'
      ? isPlaying
        ? 'min-h-[40px] px-3.5 rounded-xl border border-[var(--t-accent)] bg-[var(--t-accent)] text-[var(--t-accent-on)]'
        : 'min-h-[40px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-[var(--t-ink)]'
      : isPlaying
      ? 'min-h-[36px] text-[var(--t-accent)] font-medium'
      : 'min-h-[36px] text-[var(--t-ink-muted)] hover:text-[var(--t-accent)]';

  const speedButtonClasses =
    variant === 'soft' || variant === 'outline'
      ? 'min-h-[40px] px-2.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-[var(--t-ink-secondary)]'
      : 'min-h-[28px] px-2 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-accent-soft)] text-[var(--t-ink-muted)] hover:text-[var(--t-accent)]';

  return (
    <span className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          void speech.togglePlay(id, text, lang);
        }}
        aria-label={isPlaying ? `Stop ${label}` : `Listen to ${label}`}
        className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${variantClasses}`}
      >
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : isPlaying ? (
          <Square className="w-3 h-3 fill-current" />
        ) : (
          <Volume2 className="w-3.5 h-3.5" />
        )}
        <span>{isLoading ? 'Loading' : isPlaying ? 'Stop' : label}</span>
      </button>

      {showSpeedToggle && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            speech.cyclePlaybackRate();
          }}
          aria-label={`Audio playback speed: ${SPEED_LABELS[speech.playbackRate]}. Tap to change speed.`}
          title={SPEED_TITLE[speech.playbackRate]}
          className={`font-mono text-[11px] font-medium tabular-nums inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${speedButtonClasses}`}
        >
          {SPEED_LABELS[speech.playbackRate]}
        </button>
      )}
    </span>
  );
}
