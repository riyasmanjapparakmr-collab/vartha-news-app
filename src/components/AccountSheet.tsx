import { useEffect, useState } from 'react';
import { BookMarked, LogOut, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { FIELD_LIMITS, type UserProfile } from '../types';
import type { AppTheme } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSwitcher } from './ThemeSwitcher';

interface AccountSheetProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  profile: UserProfile | null;
  lessonCount: number;
  vocabCount: number;
  busy: boolean;
  error: string | null;
  theme: AppTheme;
  onChangeTheme: (next: AppTheme) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (updates: { displayName: string; dailyGoal: number }) => Promise<void>;
  onLoadStarterPack: () => Promise<void>;
}

export function AccountSheet({
  open,
  onClose,
  user,
  profile,
  lessonCount,
  vocabCount,
  busy,
  error,
  theme,
  onChangeTheme,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onLoadStarterPack,
}: AccountSheetProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [dailyGoal, setDailyGoal] = useState(profile?.dailyGoal || 5);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open) {
      setDisplayName(profile?.displayName || user?.displayName || 'Learner');
      setDailyGoal(profile?.dailyGoal || 5);
      setSavedNotice(false);
    }
  }, [open, profile, user]);

  if (!open) return null;

  const handleSave = async () => {
    if (!displayName.trim()) return;
    await onSaveProfile({
      displayName: displayName.trim().slice(0, FIELD_LIMITS.displayNameMax),
      dailyGoal,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--t-scrim)] backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account and study preferences"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet w-full sm:max-w-md bg-[var(--t-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--t-border)] p-6 pb-8 sm:pb-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="sm:hidden w-10 h-1.5 bg-[var(--t-border-strong)] rounded-full mx-auto mb-5" />

        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
            {user ? 'Reading Account' : 'Sign in to Vartha'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)] hover:text-[var(--t-ink)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <p className="mb-4 p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-sm">
            {error}
          </p>
        )}

        {!user ? (
          <div>
            <p className="text-sm text-[var(--t-ink-muted)] leading-relaxed">
              Sign in with Google to save your custom English-Malayalam news lessons, reading
              progress, and vocabulary flashcards securely across your devices.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={onSignIn}
              className="mt-6 w-full min-h-[48px] px-4 py-3 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 text-[var(--t-accent-on)] text-sm font-medium transition-colors cursor-pointer"
            >
              {busy ? 'Opening Google Sign-In...' : 'Continue with Google'}
            </button>
            <p className="mt-3 text-xs text-[var(--t-ink-faint)] text-center">
              You can also browse and try the sample lessons without signing in.
            </p>
            <div className="mt-5 pt-4 border-t border-[var(--t-border)] space-y-4">
              <ThemeSwitcher theme={theme} onChange={onChangeTheme} variant="sheet" />
              <PWAInstallButton variant="sheet" />
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-[var(--t-border)]">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-[var(--t-accent-soft)] text-[var(--t-accent)] font-semibold flex items-center justify-center">
                  {(displayName[0] || 'L').toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--t-ink)] truncate">{displayName}</p>
                {user.email && (
                  <p className="text-xs text-[var(--t-ink-muted)] truncate">{user.email}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="py-3 px-4 rounded-xl bg-[var(--t-canvas)]">
                <p className="font-mono text-lg font-medium text-[var(--t-ink)] tabular-nums">
                  {lessonCount}
                </p>
                <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">Lessons saved</p>
              </div>
              <div className="py-3 px-4 rounded-xl bg-[var(--t-canvas)]">
                <p className="font-mono text-lg font-medium text-[var(--t-ink)] tabular-nums">
                  {vocabCount}
                </p>
                <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">Words tracked</p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5"
                >
                  Display name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  maxLength={FIELD_LIMITS.displayNameMax}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="daily-goal"
                    className="text-xs font-medium text-[var(--t-ink-muted)]"
                  >
                    Daily goal (sentences / words)
                  </label>
                  <span className="font-mono text-xs text-[var(--t-accent)] tabular-nums">
                    {dailyGoal} / day
                  </span>
                </div>
                <input
                  id="daily-goal"
                  type="range"
                  min={FIELD_LIMITS.dailyGoalMin}
                  max={FIELD_LIMITS.dailyGoalMax}
                  value={dailyGoal}
                  onChange={(e) => setDailyGoal(Number(e.target.value))}
                  className="w-full accent-[var(--t-accent)]"
                />
              </div>

              <button
                type="button"
                disabled={busy || !displayName.trim()}
                onClick={handleSave}
                className="w-full min-h-[44px] rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 text-[var(--t-accent-on)] text-sm font-medium transition-colors cursor-pointer"
              >
                {savedNotice ? 'Preferences saved' : busy ? 'Saving...' : 'Save preferences'}
              </button>
            </div>

            <div className="pt-4 border-t border-[var(--t-border)] space-y-3">
              <ThemeSwitcher theme={theme} onChange={onChangeTheme} variant="sheet" />
              <PWAInstallButton variant="sheet" />
              <button
                type="button"
                disabled={busy}
                onClick={onLoadStarterPack}
                className="w-full min-h-[44px] px-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-[var(--t-ink)] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <BookMarked className="w-4 h-4 text-[var(--t-accent)]" />
                Load 3 starter lessons & 6 words
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onSignOut}
                className="w-full min-h-[44px] px-4 rounded-xl text-[var(--t-danger-ink)] hover:bg-[var(--t-danger-soft)] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
