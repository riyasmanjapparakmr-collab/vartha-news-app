import { useState } from 'react';
import { X } from 'lucide-react';
import {
  FIELD_LIMITS,
  PARTS_OF_SPEECH,
  type PartOfSpeech,
  type VocabularyWord,
} from '../types';

interface QuickAddWordSheetProps {
  open: boolean;
  onClose: () => void;
  defaultExampleMl?: string;
  defaultExampleEn?: string;
  defaultSourceLessonId?: string;
  defaultSourceLabel?: string;
  onCreate: (
    word: Omit<VocabularyWord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
}

export function QuickAddWordSheet({
  open,
  onClose,
  defaultExampleMl = '',
  defaultExampleEn = '',
  defaultSourceLessonId = '',
  defaultSourceLabel = '',
  onCreate,
}: QuickAddWordSheetProps) {
  const [wordEn, setWordEn] = useState('');
  const [definitionEn, setDefinitionEn] = useState('');
  const [meaningMl, setMeaningMl] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState<PartOfSpeech>('Noun');
  const [exampleEn, setExampleEn] = useState(defaultExampleEn);
  const [exampleMl, setExampleMl] = useState(defaultExampleMl);
  const [sourceLabel, setSourceLabel] = useState(defaultSourceLabel);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wordEn.trim() || !meaningMl.trim()) {
      setError('Enter the English word and its Malayalam meaning.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const cleanEn = wordEn.trim().slice(0, FIELD_LIMITS.wordEnMax);
      const cleanDef = (definitionEn.trim() || cleanEn).slice(0, FIELD_LIMITS.definitionEnMax);
      const cleanMl = meaningMl.trim().slice(0, FIELD_LIMITS.meaningMlMax);
      await onCreate({
        wordEn: cleanEn,
        definitionEn: cleanDef,
        meaningMl: cleanMl,
        wordMl: cleanMl.slice(0, FIELD_LIMITS.wordMlMax),
        transliteration: cleanEn.slice(0, FIELD_LIMITS.transliterationMax),
        meaningEn: cleanDef.slice(0, FIELD_LIMITS.meaningEnMax),
        partOfSpeech,
        exampleEn: exampleEn.trim().slice(0, FIELD_LIMITS.exampleMax),
        exampleMl: exampleMl.trim().slice(0, FIELD_LIMITS.exampleMax),
        sourceLessonId: defaultSourceLessonId,
        sourceLabel: sourceLabel.trim().slice(0, FIELD_LIMITS.sourceLabelMax),
        mastery: 'new',
        reviewCount: 0,
      });
      setWordEn('');
      setDefinitionEn('');
      setMeaningMl('');
      setPartOfSpeech('Noun');
      onClose();
    } catch {
      setError('Could not save this vocabulary card. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--t-scrim)] backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Add vocabulary word"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet w-full sm:max-w-lg bg-[var(--t-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--t-border)] p-6 pb-8 sm:pb-6 max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="sm:hidden w-10 h-1.5 bg-[var(--t-border-strong)] rounded-full mx-auto mb-2" />

        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
            Add vocabulary word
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
          <p className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-sm">{error}</p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label htmlFor="qv-en" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1">
              English word / phrase
            </label>
            <input
              id="qv-en"
              type="text"
              required
              maxLength={FIELD_LIMITS.wordEnMax}
              value={wordEn}
              onChange={(e) => setWordEn(e.target.value)}
              placeholder="e.g. recover"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
            />
          </div>
          <div>
            <label htmlFor="qv-pos" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1">
              Type
            </label>
            <select
              id="qv-pos"
              value={partOfSpeech}
              onChange={(e) => setPartOfSpeech(e.target.value as PartOfSpeech)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
            >
              {PARTS_OF_SPEECH.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="qv-ml" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1">
            Malayalam meaning
          </label>
          <input
            id="qv-ml"
            type="text"
            required
            maxLength={FIELD_LIMITS.meaningMlMax}
            value={meaningMl}
            onChange={(e) => setMeaningMl(e.target.value)}
            placeholder="e.g. കണ്ടെടുക്കുക"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm font-ml text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          />
        </div>

        <div>
          <label htmlFor="qv-def" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1">
            Simple English definition (optional)
          </label>
          <input
            id="qv-def"
            type="text"
            maxLength={FIELD_LIMITS.definitionEnMax}
            value={definitionEn}
            onChange={(e) => setDefinitionEn(e.target.value)}
            placeholder="e.g. To find and get back something lost or stolen"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          />
        </div>

        <div>
          <label htmlFor="qv-ex-en" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1">
            Example sentence (English)
          </label>
          <textarea
            id="qv-ex-en"
            rows={2}
            maxLength={FIELD_LIMITS.exampleMax}
            value={exampleEn}
            onChange={(e) => setExampleEn(e.target.value)}
            placeholder="Optional news sentence in English"
            className="w-full p-3 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          />
        </div>

        <div>
          <label htmlFor="qv-ex-ml" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1">
            Example translation (Malayalam)
          </label>
          <textarea
            id="qv-ex-ml"
            rows={2}
            maxLength={FIELD_LIMITS.exampleMax}
            value={exampleMl}
            onChange={(e) => setExampleMl(e.target.value)}
            placeholder="Optional Malayalam translation"
            className="w-full p-3 rounded-xl border border-[var(--t-border)] text-sm font-ml text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          />
        </div>

        <div>
          <label htmlFor="qv-src" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1">
            Lesson / Source label
          </label>
          <input
            id="qv-src"
            type="text"
            maxLength={FIELD_LIMITS.sourceLabelMax}
            value={sourceLabel}
            onChange={(e) => setSourceLabel(e.target.value)}
            placeholder="e.g. Lesson 1: Solar Ferry Service"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--t-border)] text-sm font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 text-[var(--t-accent-on)] text-sm font-medium transition-colors cursor-pointer"
          >
            {submitting ? 'Saving...' : 'Save word'}
          </button>
        </div>
      </form>
    </div>
  );
}
