import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, NotebookPen, Save } from 'lucide-react';
import { PERSONAL_NOTE_MAX_LEN } from '../lib/notesAndFavorites';

interface MyNotesSectionProps {
  lessonId: string;
  savedNote: string;
  onSaveNote: (lessonId: string, note: string) => Promise<void>;
}

export function MyNotesSection({
  lessonId,
  savedNote,
  onSaveNote,
}: MyNotesSectionProps) {
  const [expanded, setExpanded] = useState(Boolean(savedNote.trim()));
  const [draft, setDraft] = useState(savedNote);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    setDraft(savedNote);
    setJustSaved(false);
  }, [lessonId, savedNote]);

  const isDirty = draft.trim() !== savedNote.trim();

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveNote(lessonId, draft);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--t-surface-subtle)] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--t-accent-soft)] text-[var(--t-accent)] flex items-center justify-center shrink-0">
            <NotebookPen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[var(--t-ink)] leading-tight">
              My Notes
            </h2>
            <p className="text-xs text-[var(--t-ink-muted)] truncate mt-0.5">
              {savedNote.trim()
                ? savedNote.trim()
                : 'Write your own notes, doubts, or extra sentences for this lesson.'}
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-[var(--t-ink-faint)] shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[var(--t-ink-faint)] shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="animate-panel px-5 pb-5 pt-1 border-t border-[var(--t-border-subtle)] space-y-3">
          <div className="flex items-center justify-between text-[11px] text-[var(--t-ink-faint)] pt-2">
            <span>Saved locally &amp; synced to cloud when signed in</span>
            <span className="font-mono tabular-nums">
              {draft.length}/{PERSONAL_NOTE_MAX_LEN}
            </span>
          </div>
          <textarea
            rows={4}
            maxLength={PERSONAL_NOTE_MAX_LEN}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write down your doubts, extra English sentences, or Malayalam reminders for this lesson..."
            className="w-full p-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface-subtle)] text-sm text-[var(--t-ink)] leading-relaxed focus:outline-none focus:bg-[var(--t-surface)] focus:border-[var(--t-accent)]"
          />
          <button
            type="button"
            disabled={saving || (!isDirty && !justSaved)}
            onClick={() => void handleSave()}
            className="w-full min-h-[44px] rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-55 text-[var(--t-accent-on)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : justSaved ? 'Note saved!' : 'Save Note'}
          </button>
        </div>
      )}
    </section>
  );
}
