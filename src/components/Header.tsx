import { ArrowLeft } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppTab, UserProfile } from '../types';
import type { AppTheme } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSwitcher } from './ThemeSwitcher';
import { StreakBadge } from './StreakBadge';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  theme: AppTheme;
  onChangeTheme: (next: AppTheme) => void;
  onOpenAccount: () => void;
  streakCount: number;
}

export function Header({
  activeTab,
  onSelectTab,
  user,
  profile,
  authReady,
  theme,
  onChangeTheme,
  onOpenAccount,
  streakCount,
}: HeaderProps) {
  const displayName = profile?.displayName || user?.displayName || 'Account';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-14 bg-[var(--t-surface-header)] backdrop-blur-md border-b border-[var(--t-border)]">
      <div className="h-full px-4 flex items-center justify-between gap-3">
        {/* Left: Brand or compact back arrow from Practice Coach */}
        <div className="flex items-center gap-2 min-w-0">
          {activeTab === 'practice' && (
            <button
              type="button"
              onClick={() => onSelectTab('today')}
              aria-label="Back to Today's Lesson"
              className="min-w-[40px] min-h-[40px] -ml-2 rounded-xl flex items-center justify-center text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)] hover:text-[var(--t-ink)] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            className="flex items-center gap-2 min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--t-accent)] rounded-sm"
          >
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt=""
              width={26}
              height={26}
              className="w-[26px] h-[26px] rounded-md shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[var(--t-ink)] whitespace-nowrap">
              Vartha
            </span>
          </button>
        </div>

        {/* Right: Streak + Theme Switcher + Install PWA + Account */}
        <div className="flex items-center gap-1.5 shrink-0">
          <StreakBadge
            streakCount={streakCount}
            compact
            onClick={() => onSelectTab('library')}
          />
          <ThemeSwitcher theme={theme} onChange={onChangeTheme} variant="header" />
          <PWAInstallButton variant="header" />

          {!authReady ? (
            <div className="h-10 w-16 rounded-xl bg-[var(--t-surface-track)]" aria-hidden="true" />
          ) : user ? (
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label="Open account settings"
              className="min-w-[40px] min-h-[40px] px-2 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-sm font-medium text-[var(--t-ink)] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-[var(--t-accent-soft)] text-[var(--t-accent)] text-xs font-semibold flex items-center justify-center">
                  {initials || 'A'}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAccount}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
