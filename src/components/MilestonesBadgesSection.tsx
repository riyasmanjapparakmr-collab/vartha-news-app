import { Award, Check, Crown, Flame, Footprints, Lock, Star } from 'lucide-react';
import {
  BADGE_DEFINITIONS,
  type BadgeId,
  getEffectiveStreak,
  type StreakState,
} from '../lib/streak';

interface MilestonesBadgesSectionProps {
  streak: StreakState;
  completedLessonsCount: number;
}

function BadgeIcon({ id, unlocked }: { id: BadgeId; unlocked: boolean }) {
  const cls = `w-5 h-5 ${
    unlocked ? 'text-[var(--t-warm-accent)]' : 'text-[var(--t-ink-faint)]'
  }`;
  switch (id) {
    case 'first_step':
      return <Footprints className={cls} />;
    case 'getting_consistent':
      return <Flame className={cls} />;
    case 'quarter_century':
      return <Award className={cls} />;
    case 'halfway_hero':
      return <Star className={cls} />;
    case 'vartha_master':
      return <Crown className={cls} />;
  }
}

export function MilestonesBadgesSection({
  streak,
  completedLessonsCount,
}: MilestonesBadgesSectionProps) {
  const activeStreak = getEffectiveStreak(streak);
  const unlockedSet = new Set<BadgeId>(streak.unlockedBadges);
  const unlockedCount = BADGE_DEFINITIONS.filter((b) => unlockedSet.has(b.id)).length;

  return (
    <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
            Milestones &amp; Badges
          </h2>
          <p className="text-xs text-[var(--t-ink-muted)] mt-0.5 font-mono tabular-nums">
            {unlockedCount}/{BADGE_DEFINITIONS.length} unlocked · Best streak: {streak.longestStreak}d
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] text-xs font-semibold text-[var(--t-warm-ink)] tabular-nums whitespace-nowrap">
          <Flame className="w-3.5 h-3.5 text-[var(--t-warm-accent)] fill-[var(--t-warm-accent)]" />
          {activeStreak} Day Streak
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {BADGE_DEFINITIONS.map((badge, idx) => {
          const unlocked = unlockedSet.has(badge.id);
          const isLastOdd =
            idx === BADGE_DEFINITIONS.length - 1 && BADGE_DEFINITIONS.length % 2 === 1;
          const progressText = badge.targetStreak
            ? `${Math.min(completedLessonsCount, badge.targetLessons)}/${badge.targetLessons} lessons · ${Math.min(
                streak.longestStreak,
                badge.targetStreak
              )}/${badge.targetStreak}d`
            : `${Math.min(completedLessonsCount, badge.targetLessons)}/${badge.targetLessons} lessons`;

          return (
            <div
              key={badge.id}
              className={`${
                isLastOdd ? 'col-span-2' : ''
              } p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 transition-colors ${
                unlocked
                  ? 'bg-[var(--t-warm-soft)] border-[var(--t-warm-border)]'
                  : 'bg-[var(--t-canvas)] border-[var(--t-border-subtle)] opacity-85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    unlocked
                      ? 'bg-[var(--t-surface)] border border-[var(--t-warm-border)]'
                      : 'bg-[var(--t-surface-track)]'
                  }`}
                >
                  <BadgeIcon id={badge.id} unlocked={unlocked} />
                </div>
                {unlocked ? (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--t-success-ink)] bg-[var(--t-success-soft)] border border-[var(--t-success-border)] px-1.5 py-0.5 rounded-md">
                    <Check className="w-3 h-3" />
                    Unlocked
                  </span>
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[var(--t-ink-faint)] mt-0.5" />
                )}
              </div>

              <div className="space-y-0.5">
                <p
                  className={`text-xs font-semibold leading-snug ${
                    unlocked ? 'text-[var(--t-ink)]' : 'text-[var(--t-ink-muted)]'
                  }`}
                >
                  {badge.title}
                </p>
                <p className="text-[11px] text-[var(--t-ink-muted)] leading-snug">
                  {badge.requirementLabel}
                </p>
                {!unlocked && (
                  <p className="font-mono text-[10px] text-[var(--t-ink-faint)] tabular-nums pt-0.5">
                    {progressText}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
