import { Bookmark, BookOpen, Layers, PlusCircle } from 'lucide-react';
import type { AppTab } from '../types';

interface BottomTabBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_TABS: {
  id: AppTab;
  label: string;
  Icon: typeof BookOpen;
}[] = [
  { id: 'today', label: 'Today', Icon: BookOpen },
  { id: 'add', label: 'Add News', Icon: PlusCircle },
  { id: 'vocab', label: 'Flashcards', Icon: Layers },
  { id: 'library', label: 'Library', Icon: Bookmark },
];

export function BottomTabBar({ activeTab, onSelectTab }: BottomTabBarProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] z-40 bg-[var(--t-surface-header)] backdrop-blur-md border-t border-[var(--t-border)] sm:border-x pb-safe"
    >
      <div className="grid grid-cols-4 h-[68px] items-stretch px-1">
        {NAV_TABS.map(({ id, label, Icon }) => {
          const isActive =
            activeTab === id || (id === 'today' && activeTab === 'practice');
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl mx-0.5 my-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--t-accent)] ${
                isActive
                  ? 'text-[var(--t-accent)] bg-[var(--t-accent-soft)]'
                  : 'text-[var(--t-ink-faint)] hover:text-[var(--t-ink)] hover:bg-[var(--t-canvas)]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="w-5 h-[2.5px] rounded-full bg-[var(--t-warm-accent)] absolute top-1"
                />
              )}
              <Icon
                className="w-[21px] h-[21px]"
                strokeWidth={isActive ? 2.25 : 1.8}
              />
              <span
                className={`text-[11px] leading-none whitespace-nowrap ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
