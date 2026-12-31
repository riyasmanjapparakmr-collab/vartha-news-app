import { useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sheet';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isStandalone, isIOS, canPrompt, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Hide once installed / launched in standalone mode
  if (isStandalone) return null;

  // Show only when browser provides native install prompt or on iOS Safari
  if (!canPrompt && !isIOS) return null;

  const handleClick = async () => {
    if (canPrompt) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install Vartha app"
          title="Add to Home Screen"
          className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-[var(--t-accent)] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[44px] px-4 rounded-xl border border-[var(--t-accent-border)] bg-[var(--t-accent-soft)] hover:bg-[var(--t-accent-soft-hover)] text-[var(--t-accent-ink)] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Add Vartha to Home Screen
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--t-scrim)] backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Vartha on iPhone or iPad"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet w-full max-w-[460px] bg-[var(--t-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--t-border)] p-6 pb-8 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
                Install Vartha on iOS
              </h2>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-[var(--t-ink-secondary)]">
              <li className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-lg bg-[var(--t-accent-soft)] text-[var(--t-accent)] flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </span>
                <p className="pt-1 leading-relaxed">
                  Tap the <strong className="text-[var(--t-ink)]">Share</strong> button in Safari&apos;s
                  toolbar at the bottom of your screen.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-lg bg-[var(--t-accent-soft)] text-[var(--t-accent)] flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </span>
                <p className="pt-1 leading-relaxed">
                  Scroll down and tap{' '}
                  <strong className="text-[var(--t-ink)]">Add to Home Screen</strong>, then confirm.
                </p>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-medium cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
