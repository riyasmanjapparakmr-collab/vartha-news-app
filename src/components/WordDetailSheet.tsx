import { Trash2, X } from 'lucide-react';
import {
  getVocabDefinition,
  getVocabEnglish,
  getVocabMalayalam,
  type MasteryLevel,
  type VocabularyWord,
} from '../types';
import type { SpeechController } from '../hooks/useSpeechPlayer';
import { SpeakButton } from './SpeakButton';

interface WordDetailSheetProps {
  word: VocabularyWord | null;
  speech: SpeechController;
  onClose: () => void;
  onUpdateMastery: (word: VocabularyWord, mastery: MasteryLevel) => Promise<void>;
  onDelete: (word: VocabularyWord) => Promise<void>;
}

const MASTERY_OPTIONS: { value: MasteryLevel; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'learning', label: 'Learning' },
  { value: 'mastered', label: 'Mastered' },
];

export function WordDetailSheet({
  word,
  speech,
  onClose,
  onUpdateMastery,
  onDelete,
}: WordDetailSheetProps) {
  if (!word) return null;

  const englishWord = getVocabEnglish(word);
  const malayalamMeaning = getVocabMalayalam(word);
  const definitionEn = getVocabDefinition(word);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--t-scrim)] backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={englishWord}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet w-full sm:max-w-lg bg-[var(--t-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--t-border)] p-6 pb-8 sm:pb-6 max-h-[88vh] overflow-y-auto"
      >
        <div className="sm:hidden w-10 h-1.5 bg-[var(--t-border-strong)] rounded-full mx-auto mb-5" />

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[var(--t-ink-muted)]">
              {word.partOfSpeech}
              <span aria-hidden="true"> · </span>
              {word.sourceLabel || 'Personal list'}
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{word.reviewCount} reviews</span>
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-[var(--t-ink)]">
              {englishWord}
            </h2>
            <p className="mt-1 font-ml text-lg text-[var(--t-accent)]">{malayalamMeaning}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)] hover:text-[var(--t-ink)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <SpeakButton
            id={`detail-en-${word.id}`}
            text={englishWord}
            lang="en"
            label="Listen (EN)"
            speech={speech}
            variant="soft"
          />
          <SpeakButton
            id={`detail-ml-${word.id}`}
            text={malayalamMeaning}
            lang="ml"
            label="Pronounce (ML)"
            speech={speech}
            variant="outline"
          />
        </div>

        <div className="mt-5 pt-5 border-t border-[var(--t-border)]">
          <p className="text-xs font-medium text-[var(--t-ink-muted)]">Simple English definition</p>
          <p className="mt-1 text-[15px] text-[var(--t-ink)] leading-relaxed">{definitionEn}</p>
        </div>

        {(word.exampleEn || word.exampleMl) && (
          <div className="mt-5 p-4 rounded-xl bg-[var(--t-canvas)] space-y-2">
            <p className="text-xs font-medium text-[var(--t-ink-muted)]">In a news sentence</p>
            {word.exampleEn && (
              <p className="text-sm font-medium text-[var(--t-ink)] leading-relaxed">
                {word.exampleEn}
              </p>
            )}
            {word.exampleMl && (
              <p className="font-ml text-sm text-[var(--t-ink-muted)] leading-relaxed">{word.exampleMl}</p>
            )}
          </div>
        )}

        <div className="mt-5">
          <p className="text-xs font-medium text-[var(--t-ink-muted)] mb-2">Mastery status</p>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--t-surface-track)] rounded-xl">
            {MASTERY_OPTIONS.map((option) => {
              const active = word.mastery === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onUpdateMastery(word, option.value)}
                  className={`min-h-[42px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--t-accent)] text-[var(--t-accent-on)]'
                      : 'text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[var(--t-border)] flex items-center justify-between">
          <button
            type="button"
            onClick={async () => {
              await onDelete(word);
              onClose();
            }}
            className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[var(--t-danger-ink)] hover:bg-[var(--t-danger-soft)] flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Remove word
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl border border-[var(--t-border)] text-sm font-medium text-[var(--t-ink)] hover:bg-[var(--t-canvas)] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
