import { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Pin,
  Search,
  Trash2,
} from 'lucide-react';
import {
  buildParallelSentences,
  formatLessonBadge,
  formatReadableDate,
  isPublicLesson,
  LESSON_CATEGORIES,
  LESSON_GOAL_TOTAL,
  type LessonCategory,
  type NewsLesson,
  READING_BOX_TOTAL,
} from '../types';
import { MilestonesBadgesSection } from './MilestonesBadgesSection';
import type { StreakState } from '../lib/streak';

type LibraryFilter = 'all' | 'memorized' | 'in-progress' | 'completed' | 'saved';
type SortMode = 'number' | 'recent';

interface SavedLibraryViewProps {
  lessons: NewsLesson[];
  isSignedIn: boolean;
  isAdmin?: boolean;
  streak: StreakState;
  onOpenLesson: (lesson: NewsLesson) => void;
  onToggleSave: (lesson: NewsLesson) => Promise<void>;
  onToggleMemorized: (lesson: NewsLesson) => Promise<void>;
  onUpdateReadingDays: (lesson: NewsLesson, days: number) => Promise<void>;
  onPinToday: (lesson: NewsLesson) => Promise<void>;
  onDeleteLesson: (lesson: NewsLesson) => Promise<void>;
  onLoadStarterPack: () => Promise<void>;
  onGoToAddNews: () => void;
}

export function SavedLibraryView({
  lessons,
  isSignedIn,
  isAdmin = false,
  streak,
  onOpenLesson,
  onToggleSave,
  onToggleMemorized,
  onUpdateReadingDays,
  onPinToday,
  onDeleteLesson,
  onLoadStarterPack,
  onGoToAddNews,
}: SavedLibraryViewProps) {
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [category, setCategory] = useState<'all' | LessonCategory>('all');
  const [sortMode, setSortMode] = useState<SortMode>('number');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedGridId, setExpandedGridId] = useState<string | null>(null);

  const completedCount = lessons.filter(
    (l) => l.status === 'completed' || l.isMemorized
  ).length;
  const memorizedCount = lessons.filter((l) => l.isMemorized).length;
  const inProgressCount = lessons.filter(
    (l) => !l.isMemorized && l.status !== 'completed'
  ).length;
  const goalPercent = Math.min(
    100,
    Math.round((completedCount / LESSON_GOAL_TOTAL) * 100)
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const numericQuery = /^\d+$/.test(q) ? Number(q) : null;

    const list = lessons.filter((item) => {
      if (filter === 'memorized' && !item.isMemorized) return false;
      if (filter === 'in-progress' && (item.isMemorized || item.status === 'completed')) {
        return false;
      }
      if (filter === 'completed' && item.status !== 'completed' && !item.isMemorized) {
        return false;
      }
      if (filter === 'saved' && !item.isSaved) return false;
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;

      if (numericQuery !== null && item.lessonNumber === numericQuery) return true;
      return (
        item.titleEn.toLowerCase().includes(q) ||
        item.titleMl.toLowerCase().includes(q) ||
        (item.lessonLabel || '').toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        (item.lessonNumber ? `lesson ${item.lessonNumber}`.includes(q) : false)
      );
    });

    if (sortMode === 'number') {
      return [...list].sort((a, b) => {
        const na = a.lessonNumber && a.lessonNumber > 0 ? a.lessonNumber : 999;
        const nb = b.lessonNumber && b.lessonNumber > 0 ? b.lessonNumber : 999;
        return na - nb;
      });
    }
    return list;
  }, [lessons, filter, category, search, sortMode]);

  return (
    <div className="animate-panel space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--t-ink)]">
            Saved library
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--t-ink-muted)] font-mono tabular-nums">
            {lessons.length} lessons · {memorizedCount} memorized · {inProgressCount} in progress
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToAddNews}
          className="min-h-[44px] px-4 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-medium self-start sm:self-auto whitespace-nowrap transition-colors cursor-pointer"
        >
          Add news lesson
        </button>
      </div>

      {/* 100-Lesson Progress Tracker */}
      <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
              100-Lesson reading goal
            </h2>
            <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">
              Track your journey through all 100 book lessons and tick the 30-box reading record
              inside each card.
            </p>
          </div>
          <p className="font-mono text-base sm:text-lg font-semibold text-[var(--t-accent)] tabular-nums">
            {completedCount} / {LESSON_GOAL_TOTAL} Lessons Completed
          </p>
        </div>

        <div className="h-2.5 w-full bg-[var(--t-surface-track)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--t-warm-accent)] rounded-full transition-all duration-300"
            style={{ width: `${Math.max(goalPercent, completedCount > 0 ? 2 : 0)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--t-ink-muted)] font-mono tabular-nums">
          <span>{goalPercent}% complete</span>
          <span>
            {memorizedCount} memorized · {inProgressCount} in progress · {Math.max(0, LESSON_GOAL_TOTAL - lessons.length)} lessons left to add
          </span>
        </div>
      </section>

      {/* Milestones & Badges */}
      <MilestonesBadgesSection
        streak={streak}
        completedLessonsCount={completedCount}
      />

      {/* Search & Filters */}
      <div className="flex flex-col gap-3">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-[var(--t-ink-faint)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lesson # (1–100), headline, or book"
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center p-1 bg-[var(--t-surface-track)] rounded-xl">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'memorized', label: 'Memorized' },
                { id: 'in-progress', label: 'In Progress' },
                { id: 'completed', label: 'Completed' },
                { id: 'saved', label: 'Saved' },
              ] as { id: LibraryFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[var(--t-surface)] text-[var(--t-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by section"
            value={category}
            onChange={(e) => setCategory(e.target.value as 'all' | LessonCategory)}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-xs font-medium text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          >
            <option value="all">All sections</option>
            {LESSON_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort lessons"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-xs font-medium text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          >
            <option value="number">Sort: Lesson #</option>
            <option value="recent">Sort: Recent</option>
          </select>
        </div>
      </div>

      {lessons.length === 0 && isSignedIn ? (
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-10 text-center space-y-4">
          <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
            Your 100-lesson library is ready
          </h2>
          <p className="text-sm text-[var(--t-ink-muted)] max-w-md mx-auto leading-relaxed">
            Scan your first multi-page book lesson or import starter lessons with flashcards,
            grammar rules, and practice prompts.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onLoadStarterPack}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-medium transition-colors cursor-pointer"
            >
              Load starter lessons
            </button>
            <button
              type="button"
              onClick={onGoToAddNews}
              className="min-h-[44px] px-5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-sm font-medium text-[var(--t-ink)] transition-colors cursor-pointer"
            >
              Scan book lesson
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-10 text-center">
          <p className="font-display text-lg font-semibold text-[var(--t-ink)]">
            No lessons match your filter
          </p>
          <p className="mt-1.5 text-sm text-[var(--t-ink-muted)]">
            Switch back to &ldquo;All&rdquo; or clear your search query.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((item) => {
            const total = buildParallelSentences(item.bodyMl, item.bodyEn).length;
            const done = Math.min(total, Math.max(0, item.completedSentences));
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const readingDays = Math.min(READING_BOX_TOTAL, Math.max(0, item.readingDays || 0));
            const confirming = confirmDeleteId === item.id;
            const gridOpen = expandedGridId === item.id;

            return (
              <article
                key={item.id}
                className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 pb-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                    {formatLessonBadge(item.lessonNumber) && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] font-mono text-[10.5px] font-semibold tracking-[0.06em] text-[var(--t-warm-ink)] tabular-nums whitespace-nowrap shrink-0">
                        {formatLessonBadge(item.lessonNumber)}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold tracking-[0.04em] whitespace-nowrap shrink-0 ${
                        isPublicLesson(item)
                          ? 'bg-[var(--t-accent-soft)] border-[var(--t-accent)]/25 text-[var(--t-accent)]'
                          : 'bg-[var(--t-surface-track)] border-[var(--t-border)] text-[var(--t-ink-muted)]'
                      }`}
                    >
                      {isPublicLesson(item) ? 'Daily News' : 'Personal'}
                    </span>
                    <p className="text-xs text-[var(--t-ink-muted)] leading-snug">
                      <span className="font-medium text-[var(--t-ink-secondary)]">
                        {item.category}
                      </span>
                      <span aria-hidden="true"> · </span>
                      {formatReadableDate(item.publishedDate)}
                      {item.isTodayLesson && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-[var(--t-accent)] font-medium">Today&apos;s</span>
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenLesson(item)}
                    className="text-left block w-full group cursor-pointer"
                  >
                    <h2 className="font-display text-[17px] font-semibold text-[var(--t-ink)] leading-snug group-hover:text-[var(--t-accent)] transition-colors line-clamp-2 [text-wrap:balance]">
                      {item.titleEn}
                    </h2>
                    <p className="mt-1 font-ml text-[14px] text-[var(--t-ink-muted)] leading-[1.6] line-clamp-2">
                      {item.titleMl}
                    </p>
                  </button>
                </div>

                <div className="px-5 pb-5 space-y-3">
                  {/* Sentence Reading Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[var(--t-ink-muted)]">
                      <span>{item.isMemorized ? 'Memorized' : item.source}</span>
                      <span className="font-mono tabular-nums">
                        {done}/{total} · {pct}%
                      </span>
                    </div>
                    <div className="h-1 w-full bg-[var(--t-surface-track)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[var(--t-accent)] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* 30-Box Reading Record Toggle */}
                  <div className="pt-2 border-t border-[var(--t-border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setExpandedGridId(gridOpen ? null : item.id)}
                      className="w-full min-h-[34px] flex items-center justify-between text-xs font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] cursor-pointer"
                    >
                      <span className="font-mono tabular-nums">
                        30-box record: {readingDays}/{READING_BOX_TOTAL}
                      </span>
                      {gridOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {gridOpen && (
                      <div className="mt-2.5 grid grid-cols-10 gap-1">
                        {Array.from({ length: READING_BOX_TOTAL }, (_, i) => {
                          const boxNum = i + 1;
                          const filled = boxNum <= readingDays;
                          return (
                            <button
                              key={boxNum}
                              type="button"
                              aria-label={`Mark reading repeat ${boxNum}`}
                              onClick={() =>
                                onUpdateReadingDays(
                                  item,
                                  boxNum === readingDays ? boxNum - 1 : boxNum
                                )
                              }
                              className={`h-6 rounded-md text-[10px] font-mono tabular-nums transition-colors cursor-pointer ${
                                filled
                                  ? 'bg-[var(--t-accent)] text-[var(--t-accent-on)]'
                                  : 'bg-[var(--t-surface-track)] text-[var(--t-ink-faint)] hover:bg-[var(--t-accent-soft-hover)]'
                              }`}
                            >
                              {boxNum}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {confirming ? (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--t-border-subtle)]">
                      <span className="text-xs text-[var(--t-danger-ink)] font-medium">Remove lesson?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteLesson(item);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[var(--t-danger-solid)] text-white text-xs font-medium hover:bg-[var(--t-danger-solid)]/90 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1 pt-2 border-t border-[var(--t-border-subtle)]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenLesson(item)}
                          className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-[var(--t-accent)] hover:bg-[var(--t-accent-soft)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Read
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleMemorized(item)}
                          className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            item.isMemorized
                              ? 'bg-[var(--t-accent-soft)] text-[var(--t-accent)]'
                              : 'text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {item.isMemorized ? 'Memorized' : 'Mark memorized'}
                        </button>
                      </div>

                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => onPinToday(item)}
                          aria-label="Pin as Today's Lesson"
                          title="Set as Today's Lesson"
                          className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                            item.isTodayLesson
                              ? 'text-[var(--t-accent)]'
                              : 'text-[var(--t-ink-faint)] hover:text-[var(--t-ink)] hover:bg-[var(--t-canvas)]'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleSave(item)}
                          aria-label={item.isSaved ? 'Remove bookmark' : 'Save lesson'}
                          title={item.isSaved ? 'Remove bookmark' : 'Save lesson'}
                          className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                            item.isSaved
                              ? 'text-[var(--t-accent)]'
                              : 'text-[var(--t-ink-faint)] hover:text-[var(--t-ink)] hover:bg-[var(--t-canvas)]'
                          }`}
                        >
                          <Bookmark
                            className="w-4 h-4"
                            fill={item.isSaved ? 'currentColor' : 'none'}
                          />
                        </button>

                        {(!isPublicLesson(item) || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Delete lesson"
                            title="Delete lesson"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--t-ink-faint)] hover:text-[var(--t-danger-ink)] hover:bg-[var(--t-danger-soft)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
