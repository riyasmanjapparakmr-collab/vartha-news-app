export type BadgeId =
  | 'first_step'
  | 'getting_consistent'
  | 'quarter_century'
  | 'halfway_hero'
  | 'vartha_master';

export interface BadgeDefinition {
  id: BadgeId;
  title: string;
  requirementLabel: string;
  targetLessons: number;
  targetStreak?: number;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first_step',
    title: 'First Step',
    requirementLabel: '1 lesson completed',
    targetLessons: 1,
  },
  {
    id: 'getting_consistent',
    title: 'Getting Consistent',
    requirementLabel: '7-day streak or 10 lessons',
    targetLessons: 10,
    targetStreak: 7,
  },
  {
    id: 'quarter_century',
    title: 'Quarter Century',
    requirementLabel: '25 lessons completed',
    targetLessons: 25,
  },
  {
    id: 'halfway_hero',
    title: 'Halfway Hero',
    requirementLabel: '50 lessons completed',
    targetLessons: 50,
  },
  {
    id: 'vartha_master',
    title: 'Vartha Master',
    requirementLabel: '100 lessons completed',
    targetLessons: 100,
  },
];

const VALID_BADGE_IDS = new Set<string>(BADGE_DEFINITIONS.map((b) => b.id));

export const STREAK_STORAGE_KEY = 'vartha-streak-v1';

export interface StreakState {
  streakCount: number;
  longestStreak: number;
  lastActiveDate: string; // YYYY-MM-DD local calendar date
  unlockedBadges: BadgeId[];
  updatedAtMs: number;
}

export const EMPTY_STREAK_STATE: StreakState = {
  streakCount: 0,
  longestStreak: 0,
  lastActiveDate: '',
  unlockedBadges: [],
  updatedAtMs: 0,
};

export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (offsetDays !== 0) {
    d.setDate(d.getDate() + offsetDays);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function sanitizeBadges(raw?: unknown): BadgeId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<BadgeId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_BADGE_IDS.has(item)) {
      seen.add(item as BadgeId);
    }
  }
  return Array.from(seen);
}

/** Returns the active streak displayed to the learner (resets to 0 if more than 1 calendar day was missed). */
export function getEffectiveStreak(
  state: StreakState,
  todayIso = getLocalIsoDate(0)
): number {
  if (!state.lastActiveDate || state.streakCount <= 0) return 0;
  if (state.lastActiveDate === todayIso) return state.streakCount;
  const yesterdayIso = getLocalIsoDate(-1);
  if (state.lastActiveDate === yesterdayIso) return state.streakCount;
  return 0;
}

export function computeUnlockedBadges(
  existingBadges: BadgeId[],
  longestStreak: number,
  currentStreak: number,
  completedLessonsCount: number
): BadgeId[] {
  const next = new Set<BadgeId>(existingBadges);
  const bestStreak = Math.max(longestStreak, currentStreak);

  if (completedLessonsCount >= 1) next.add('first_step');
  if (bestStreak >= 7 || completedLessonsCount >= 10) next.add('getting_consistent');
  if (completedLessonsCount >= 25) next.add('quarter_century');
  if (completedLessonsCount >= 50) next.add('halfway_hero');
  if (completedLessonsCount >= 100) next.add('vartha_master');

  return BADGE_DEFINITIONS.map((b) => b.id).filter((id) => next.has(id));
}

export function recordDailyActivity(
  current: StreakState,
  completedLessonsCount: number,
  todayIso = getLocalIsoDate(0)
): {
  nextState: StreakState;
  streakIncremented: boolean;
  newlyUnlocked: BadgeDefinition[];
} {
  const yesterdayIso = getLocalIsoDate(-1);
  let nextStreak = current.streakCount;
  let streakIncremented = false;

  if (current.lastActiveDate === todayIso) {
    if (nextStreak <= 0) {
      nextStreak = 1;
      streakIncremented = true;
    }
  } else if (current.lastActiveDate === yesterdayIso) {
    nextStreak = Math.min(10000, Math.max(1, current.streakCount + 1));
    streakIncremented = true;
  } else {
    nextStreak = 1;
    streakIncremented = true;
  }

  const nextLongest = Math.max(current.longestStreak, nextStreak);
  const prevBadgeSet = new Set(current.unlockedBadges);
  const nextBadges = computeUnlockedBadges(
    current.unlockedBadges,
    nextLongest,
    nextStreak,
    completedLessonsCount
  );
  const newlyUnlocked = BADGE_DEFINITIONS.filter(
    (b) => nextBadges.includes(b.id) && !prevBadgeSet.has(b.id)
  );

  return {
    nextState: {
      streakCount: nextStreak,
      longestStreak: nextLongest,
      lastActiveDate: todayIso,
      unlockedBadges: nextBadges,
      updatedAtMs: Date.now(),
    },
    streakIncremented,
    newlyUnlocked,
  };
}

export function loadLocalStreak(): StreakState {
  if (typeof window === 'undefined') return { ...EMPTY_STREAK_STATE };
  try {
    const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return { ...EMPTY_STREAK_STATE };
    const parsed = JSON.parse(raw) as Partial<StreakState>;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_STREAK_STATE };
    return {
      streakCount: Math.max(0, Math.min(10000, Math.round(Number(parsed.streakCount) || 0))),
      longestStreak: Math.max(0, Math.min(10000, Math.round(Number(parsed.longestStreak) || 0))),
      lastActiveDate: typeof parsed.lastActiveDate === 'string' ? parsed.lastActiveDate.slice(0, 16) : '',
      unlockedBadges: sanitizeBadges(parsed.unlockedBadges),
      updatedAtMs: Math.max(0, Number(parsed.updatedAtMs) || 0),
    };
  } catch {
    return { ...EMPTY_STREAK_STATE };
  }
}

export function saveLocalStreak(state: StreakState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function mergeStreakStates(local: StreakState, remote: StreakState): StreakState {
  const badgeSet = new Set<BadgeId>([...local.unlockedBadges, ...remote.unlockedBadges]);
  const unionBadges = BADGE_DEFINITIONS.map((b) => b.id).filter((id) => badgeSet.has(id));
  const longestStreak = Math.max(local.longestStreak, remote.longestStreak);

  // Choose whichever snapshot has the more recent activity date (then updatedAtMs as tie-breaker)
  const localWins =
    local.lastActiveDate > remote.lastActiveDate ||
    (local.lastActiveDate === remote.lastActiveDate && local.updatedAtMs >= remote.updatedAtMs);

  const primary = localWins ? local : remote;
  return {
    streakCount: primary.streakCount,
    longestStreak: Math.max(longestStreak, primary.streakCount),
    lastActiveDate: primary.lastActiveDate,
    unlockedBadges: unionBadges,
    updatedAtMs: Math.max(local.updatedAtMs, remote.updatedAtMs),
  };
}
