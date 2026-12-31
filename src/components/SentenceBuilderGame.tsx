import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Puzzle,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { ParallelSentence } from '../types';
import type { SpeechController } from '../hooks/useSpeechPlayer';

interface SentenceBuilderGameProps {
  lessonId: string;
  pairs: ParallelSentence[];
  speech: SpeechController;
  onGameComplete: () => void;
}

interface ChipItem {
  id: string;
  text: string;
}

type CheckState = 'idle' | 'correct' | 'wrong';

const ATTACH_NEXT_WORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'with',
  'from',
  'by',
  'into',
  'about',
  'our',
  'his',
  'her',
  'its',
  'their',
  'my',
  'your',
  'this',
  'that',
  'these',
  'those',
]);

/**
 * Splits a short English SVO sentence into readable word/phrase chips
 * (individual words for short sentences, compact SVO-friendly chunks for longer ones).
 */
function buildSentenceChunks(sentence: string): string[] {
  const words = sentence
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length <= 6) {
    return words;
  }

  const chunks: string[] = [];
  let i = 0;
  while (i < words.length) {
    const raw = words[i];
    const clean = raw.toLowerCase().replace(/[^a-z']/g, '');
    if (ATTACH_NEXT_WORDS.has(clean) && i + 1 < words.length) {
      let combined = `${raw} ${words[i + 1]}`;
      const nextClean = words[i + 1].toLowerCase().replace(/[^a-z']/g, '');
      // Keep short adjective/noun pairs together when starting with an article (e.g. "a baby elephant")
      if (
        (clean === 'a' || clean === 'an' || clean === 'the') &&
        i + 2 < words.length &&
        chunks.length < 4 &&
        nextClean.length <= 6 &&
        !/[.?!,;:]/.test(words[i + 1])
      ) {
        combined = `${combined} ${words[i + 2]}`;
        i += 3;
      } else {
        i += 2;
      }
      chunks.push(combined);
    } else {
      chunks.push(raw);
      i += 1;
    }
  }
  return chunks;
}

function deterministicScramble(items: ChipItem[], seed: number): ChipItem[] {
  if (items.length <= 1) return items;
  const copy = [...items];
  // Simple deterministic Fisher-Yates shuffle
  let s = Math.max(1, seed);
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  // Guarantee the scrambled order differs from the solved order
  const stillSame = copy.every((chip, idx) => chip.text === items[idx].text);
  if (stillSame) {
    return [...copy.slice(1), copy[0]];
  }
  return copy;
}

function normalizeSentence(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .toLowerCase();
}

export function SentenceBuilderGame({
  lessonId,
  pairs,
  speech,
  onGameComplete,
}: SentenceBuilderGameProps) {
  const playablePairs = useMemo(
    () => pairs.filter((p) => p.en.trim().split(/\s+/).length >= 2),
    [pairs]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [roundIndex, setRoundIndex] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [checkState, setCheckState] = useState<CheckState>('idle');
  const [solvedMap, setSolvedMap] = useState<Record<number, boolean>>({});
  const [finished, setFinished] = useState(false);
  const [reportedCompletion, setReportedCompletion] = useState(false);

  // Reset when changing lessons
  useEffect(() => {
    setRoundIndex(0);
    setSelectedIds([]);
    setCheckState('idle');
    setSolvedMap({});
    setFinished(false);
    setReportedCompletion(false);
    setIsOpen(false);
  }, [lessonId]);

  const activePair = playablePairs[roundIndex] ?? null;

  const targetChips = useMemo<ChipItem[]>(() => {
    if (!activePair) return [];
    const chunks = buildSentenceChunks(activePair.en);
    return chunks.map((text, idx) => ({
      id: `${lessonId}-${roundIndex}-${idx}`,
      text,
    }));
  }, [activePair, lessonId, roundIndex]);

  const scrambledChips = useMemo<ChipItem[]>(() => {
    const seed = lessonId.length * 31 + (roundIndex + 1) * 17 + shuffleSeed * 97;
    return deterministicScramble(targetChips, seed);
  }, [targetChips, lessonId, roundIndex, shuffleSeed]);

  if (playablePairs.length === 0) return null;

  const selectedChips = selectedIds
    .map((id) => scrambledChips.find((c) => c.id === id))
    .filter((c): c is ChipItem => Boolean(c));

  const availableChips = scrambledChips.filter((c) => !selectedIds.includes(c.id));
  const solvedCount = playablePairs.filter((_, i) => solvedMap[i]).length;
  const allPlaced = selectedChips.length === targetChips.length && targetChips.length > 0;

  const handleToggleChip = (id: string) => {
    if (checkState === 'correct') return;
    setCheckState('idle');
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleReset = () => {
    setSelectedIds([]);
    setCheckState('idle');
    setShuffleSeed((s) => s + 1);
  };

  const handleCheck = () => {
    if (!activePair || selectedChips.length === 0) return;
    const built = selectedChips.map((c) => c.text).join(' ');
    const isMatch = normalizeSentence(built) === normalizeSentence(activePair.en);

    if (isMatch) {
      setCheckState('correct');
      setSolvedMap((prev) => ({ ...prev, [roundIndex]: true }));
      void speech.togglePlay(`sb-${lessonId}-${roundIndex}`, activePair.en, 'en');
    } else {
      setCheckState('wrong');
    }
  };

  const handleNext = () => {
    if (roundIndex + 1 < playablePairs.length) {
      setRoundIndex((i) => i + 1);
      setSelectedIds([]);
      setCheckState('idle');
    } else {
      setFinished(true);
      if (!reportedCompletion) {
        setReportedCompletion(true);
        onGameComplete();
      }
    }
  };

  const handlePlayAgain = () => {
    setRoundIndex(0);
    setSelectedIds([]);
    setCheckState('idle');
    setSolvedMap({});
    setFinished(false);
    setShuffleSeed((s) => s + 1);
  };

  return (
    <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--t-warm-ink)]">
            <Puzzle className="w-3.5 h-3.5 text-[var(--t-warm-accent)]" />
            <span>Sentence Builder Game</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-[var(--t-ink)] leading-snug">
            Practice SVO word order
          </h3>
          <p className="text-xs text-[var(--t-ink-muted)] leading-relaxed">
            Rebuild each of the {playablePairs.length} key sentences from scrambled word chips.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
            isOpen
              ? 'border border-[var(--t-border)] bg-[var(--t-canvas)] text-[var(--t-ink)]'
              : 'bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)]'
          }`}
        >
          {isOpen ? 'Hide Game' : 'Play Game'}
        </button>
      </div>

      {isOpen && (
        <div className="animate-panel pt-4 border-t border-[var(--t-border-subtle)] space-y-4">
          {finished ? (
            <div className="p-6 rounded-2xl bg-[var(--t-success-soft)] border border-[var(--t-success-border)] text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--t-surface)] text-[var(--t-success-ink)] flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-xl font-semibold text-[var(--t-success-ink)]">
                  All {playablePairs.length} sentences rebuilt!
                </h4>
                <p className="text-xs text-[var(--t-ink-secondary)] leading-relaxed">
                  Great SVO practice. Your daily streak has been updated.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePlayAgain}
                className="min-h-[42px] px-5 rounded-xl bg-[var(--t-success-solid)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 transition-opacity"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Play Again
              </button>
            </div>
          ) : activePair ? (
            <>
              {/* Progress header */}
              <div className="flex items-center justify-between text-xs text-[var(--t-ink-muted)] font-mono tabular-nums">
                <span>
                  Sentence {roundIndex + 1} of {playablePairs.length}
                </span>
                <span className="text-[var(--t-accent)] font-medium">
                  {solvedCount}/{playablePairs.length} solved
                </span>
              </div>

              {/* Malayalam Hint */}
              <div className="p-3.5 rounded-xl bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-warm-ink)]">
                  Malayalam Hint
                </p>
                <p className="font-ml text-[15px] text-[var(--t-ink)] leading-relaxed">
                  {activePair.ml || 'Rebuild the English sentence in Subject + Verb + Object order.'}
                </p>
              </div>

              {/* Answer Tray */}
              <div
                className={`min-h-[84px] p-3 rounded-xl border-2 border-dashed transition-colors ${
                  checkState === 'correct'
                    ? 'border-[var(--t-success-solid)] bg-[var(--t-success-soft)]'
                    : checkState === 'wrong'
                    ? 'border-[var(--t-warm-accent)] bg-[var(--t-warm-soft)]'
                    : 'border-[var(--t-border-strong)] bg-[var(--t-canvas)]'
                }`}
              >
                {selectedChips.length === 0 ? (
                  <p className="text-xs text-[var(--t-ink-faint)] py-3 text-center">
                    Tap word chips below in Subject → Verb → Object order.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {selectedChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => handleToggleChip(chip.id)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                          checkState === 'correct'
                            ? 'bg-[var(--t-surface)] border-[var(--t-success-border)] text-[var(--t-success-ink)]'
                            : checkState === 'wrong'
                            ? 'bg-[var(--t-surface)] border-[var(--t-warm-border)] text-[var(--t-warm-ink)]'
                            : 'bg-[var(--t-accent)] border-[var(--t-accent)] text-[var(--t-accent-on)]'
                        }`}
                      >
                        {chip.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Scrambled Word Bank */}
              {availableChips.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[var(--t-ink-faint)]">
                    Word chips
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {availableChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => handleToggleChip(chip.id)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[var(--t-border-strong)] bg-[var(--t-surface)] hover:border-[var(--t-accent)] hover:bg-[var(--t-accent-soft)] text-sm font-medium text-[var(--t-ink)] transition-colors cursor-pointer"
                      >
                        {chip.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Feedback Banner */}
              {checkState === 'correct' && (
                <div className="animate-panel p-3.5 rounded-xl bg-[var(--t-success-soft)] border border-[var(--t-success-border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--t-success-ink)]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Correct! Great SVO order.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void speech.togglePlay(`sb-${lessonId}-${roundIndex}`, activePair.en, 'en')
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-[var(--t-surface)] border border-[var(--t-success-border)] text-xs font-medium text-[var(--t-success-ink)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Replay
                  </button>
                </div>
              )}

              {checkState === 'wrong' && (
                <div className="animate-panel p-3.5 rounded-xl bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] text-xs text-[var(--t-warm-ink)] leading-relaxed">
                  Almost there! Start with who did the action (Subject), then the action (Verb), then
                  the rest (Object). Tap a placed chip to move it back.
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-xs font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>

                <div className="flex items-center gap-2">
                  {checkState !== 'correct' && (
                    <button
                      type="button"
                      disabled={!allPlaced}
                      onClick={handleCheck}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-45 text-[var(--t-accent-on)] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Check Answer
                    </button>
                  )}

                  {checkState === 'correct' && (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--t-success-solid)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-95 transition-opacity"
                    >
                      <span>
                        {roundIndex + 1 < playablePairs.length ? 'Next Sentence' : 'Finish Game'}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </section>
  );
}
