import { useEffect, useRef, useState } from 'react';
import { BookOpenText, Check, Moon, Sun } from 'lucide-react';
import { THEME_OPTIONS, type AppTheme } from '../hooks/useTheme';

interface ThemeSwitcherProps {
  theme: AppTheme;
  onChange: (next: AppTheme) => void;
  variant?: 'header' | 'sheet';
}

function ThemeIcon({ id, className }: { id: AppTheme; className?: string }) {
  if (id === 'dark') return <Moon className={className} />;
  if (id === 'sepia') return <BookOpenText className={className} />;
  return <Sun className={className} />;
}

export function ThemeSwitcher({
  theme,
  onChange,
  variant = 'header',
}: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (variant === 'sheet') {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-[var(--t-ink-muted)]">Reading theme</p>
        <div
          role="radiogroup"
          aria-label="Choose reading theme"
          className="grid grid-cols-3 gap-2"
        >
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange(opt.id)}
                className={`min-h-[60px] px-2.5 py-2.5 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--t-accent)] bg-[var(--t-accent-soft)] text-[var(--t-accent-ink)]'
                    : 'border-[var(--t-border)] bg-[var(--t-surface)] text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]'
                }`}
              >
                <span className="flex items-center gap-1">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15"
                    style={{ backgroundColor: opt.swatchBg }}
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: opt.swatchAccent }}
                  />
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: opt.swatchDot }}
                  />
                </span>
                <span className="text-xs font-semibold leading-none">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const currentOpt = THEME_OPTIONS.find((t) => t.id === theme) || THEME_OPTIONS[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Change theme (current: ${currentOpt.label})`}
        title={`Theme: ${currentOpt.label}`}
        className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-[var(--t-ink)] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
      >
        <ThemeIcon id={theme} className="w-4 h-4 text-[var(--t-warm-accent)] shrink-0" />
        <span className="sr-only whitespace-nowrap">{currentOpt.label}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Theme options"
          className="animate-panel absolute right-0 mt-2 w-56 rounded-2xl border border-[var(--t-border)] bg-[var(--t-surface)] shadow-lg p-1.5 z-50"
        >
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
                className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--t-accent-soft)] text-[var(--t-ink)]'
                    : 'text-[var(--t-ink)] hover:bg-[var(--t-canvas)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-7 h-7 rounded-lg border border-black/15 flex items-center justify-center shrink-0 relative overflow-hidden"
                    style={{ backgroundColor: opt.swatchBg }}
                  >
                    <ThemeIcon id={opt.id} className="w-3.5 h-3.5" />
                    <span
                      className="w-2 h-2 rounded-full absolute bottom-0.5 right-0.5"
                      style={{ backgroundColor: opt.swatchDot }}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--t-ink)] leading-tight">
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-[var(--t-ink-muted)] truncate mt-0.5">
                      {opt.description}
                    </p>
                  </div>
                </div>
                {active && (
                  <Check className="w-4 h-4 text-[var(--t-accent)] shrink-0" strokeWidth={2.5} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
