import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  ImageUp,
  Loader2,
  ScanText,
  SplitSquareHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildParallelSentences,
  FIELD_LIMITS,
  formatLessonBadge,
  formatReadableDate,
  type GrammarInsight,
  LESSON_CATEGORIES,
  type LessonCategory,
  type LessonVisibility,
  type NewsLesson,
  type PracticeItem,
  READING_LEVELS,
  type ReadingLevel,
  serializeGrammarInsights,
  serializePracticeItems,
  splitParagraphIntoSentences,
  type VocabularyWord,
} from '../types';
import { extractNewsFromImages, type ExtractedVocabItem } from '../lib/aiApi';

interface AddNewsViewProps {
  isSignedIn: boolean;
  isAdmin?: boolean;
  onRequireAuth: () => void;
  onCreateLesson: (
    lesson: Omit<NewsLesson, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extraVocabulary?: Omit<VocabularyWord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[]
  ) => Promise<void>;
}

interface QueuedPage {
  id: string;
  file: File;
  previewUrl: string;
}

const MAX_PAGES = 6;

export function AddNewsView({
  isSignedIn,
  isAdmin = false,
  onRequireAuth,
  onCreateLesson,
}: AddNewsViewProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [pages, setPages] = useState<QueuedPage[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractedPageCount, setExtractedPageCount] = useState<number | null>(null);
  const [extractedVocab, setExtractedVocab] = useState<
    (ExtractedVocabItem & { selected: boolean })[]
  >([]);
  const [grammarInsights, setGrammarInsights] = useState<GrammarInsight[]>([]);
  const [practiceItems, setPracticeItems] = useState<PracticeItem[]>([]);

  const [lessonNumber, setLessonNumber] = useState('');
  const [lessonLabel, setLessonLabel] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [titleMl, setTitleMl] = useState('');
  const [source, setSource] = useState('');
  const [category, setCategory] = useState<LessonCategory>('Kerala');
  const [level, setLevel] = useState<ReadingLevel>('Intermediate');
  const [publishedDate, setPublishedDate] = useState(todayIso);
  const [readMinutes, setReadMinutes] = useState(4);
  const [summaryEn, setSummaryEn] = useState('');
  const [svoEn, setSvoEn] = useState('');
  const [svoMl, setSvoMl] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyMl, setBodyMl] = useState('');
  const [vocabTip, setVocabTip] = useState('');
  const [grammarNote, setGrammarNote] = useState('');
  const [isSaved, setIsSaved] = useState(true);
  const [isTodayLesson, setIsTodayLesson] = useState(true);
  const [visibility, setVisibility] = useState<LessonVisibility>(
    isAdmin ? 'public' : 'personal'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setVisibility(isAdmin ? 'public' : 'personal');
  }, [isAdmin]);

  // Clean up object URLs on unmount
  const pagesRef = useRef<QueuedPage[]>([]);
  pagesRef.current = pages;
  useEffect(() => {
    return () => {
      for (const p of pagesRef.current) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, []);

  const previewPairs = useMemo(
    () => buildParallelSentences(bodyMl, bodyEn),
    [bodyMl, bodyEn]
  );

  const svoPreviewPairs = useMemo(
    () => buildParallelSentences(svoMl, svoEn).slice(0, 4),
    [svoMl, svoEn]
  );

  const selectedVocabCount = extractedVocab.filter((v) => v.selected).length;

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setExtractError(null);
    setExtractedPageCount(null);

    const incoming: QueuedPage[] = [];
    const remainingSlots = Math.max(0, MAX_PAGES - pages.length);
    if (remainingSlots === 0) {
      setExtractError(`You can upload up to ${MAX_PAGES} book pages per lesson.`);
      return;
    }

    for (let i = 0; i < fileList.length && incoming.length < remainingSlots; i += 1) {
      const file = fileList[i];
      if (!file.type.startsWith('image/')) continue;
      incoming.push({
        id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (incoming.length === 0) {
      setExtractError('Please choose JPEG, PNG, WebP, or GIF image files.');
      return;
    }

    if (fileList.length > remainingSlots) {
      setExtractError(`Added the first ${remainingSlots} photos (max ${MAX_PAGES} pages per lesson).`);
    }

    setPages((prev) => [...prev, ...incoming]);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const removePage = (id: string) => {
    setPages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
    setExtractedPageCount(null);
  };

  const clearAllPages = () => {
    for (const p of pages) URL.revokeObjectURL(p.previewUrl);
    setPages([]);
    setExtractError(null);
    setExtractedPageCount(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const runExtraction = async () => {
    if (pages.length === 0) return;
    setExtracting(true);
    setExtractError(null);
    setExtractedPageCount(null);
    setError(null);

    try {
      const result = await extractNewsFromImages(pages.map((p) => p.file));
      if (result.lessonNumber && result.lessonNumber > 0) {
        setLessonNumber(String(result.lessonNumber));
      }
      setLessonLabel(result.lessonLabel || '');
      setTitleEn(result.titleEn || '');
      setTitleMl(result.titleMl || '');
      setSource(result.source || '');
      setCategory(result.category);
      setLevel(result.level);
      setSummaryEn(result.summaryEn || '');
      setVocabTip(result.vocabTip || '');
      setGrammarNote(result.grammarNote || '');
      setGrammarInsights(Array.isArray(result.grammarInsights) ? result.grammarInsights : []);
      setPracticeItems(Array.isArray(result.practiceItems) ? result.practiceItems : []);

      const svoList = Array.isArray(result.svoSentences) ? result.svoSentences : [];
      setSvoEn(svoList.map((s) => s.en).filter(Boolean).join('\n'));
      setSvoMl(svoList.map((s) => s.ml).filter(Boolean).join('\n'));
      setBodyEn(result.sentences.map((s) => s.en).filter(Boolean).join('\n'));
      setBodyMl(result.sentences.map((s) => s.ml).filter(Boolean).join('\n'));
      setReadMinutes(Math.max(2, Math.min(12, Math.ceil(result.sentences.length * 0.7))));
      setExtractedVocab(result.vocabulary.map((item) => ({ ...item, selected: true })));
      setExtractedPageCount(result.pagesScanned || pages.length);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not read text from those photos.';
      setExtractError(message);
    } finally {
      setExtracting(false);
    }
  };

  const handleSplitSentences = () => {
    setBodyEn((prev) => splitParagraphIntoSentences(prev));
    setBodyMl((prev) => splitParagraphIntoSentences(prev));
  };

  const handleLoadQuickDraft = () => {
    setLessonNumber('5');
    setLessonLabel('Lesson 5: Bikes Recovered');
    setTitleEn('Police recover twelve stolen bikes in overnight city drive');
    setTitleMl('രാത്രികാല പരിശോധനയിൽ മോഷണം പോയ പന്ത്രണ്ട് ബൈക്കുകൾ പോലീസ് കണ്ടെടുത്തു');
    setSource('English-Malayalam Study Book');
    setCategory('Kerala');
    setLevel('Beginner');
    setReadMinutes(3);
    setSummaryEn(
      'City police recovered twelve stolen motorcycles during a coordinated inspection and returned them to owners.'
    );
    setSvoEn(
      'Police started an overnight inspection.\nOfficers found twelve stolen bikes.\nPolice arrested two suspects.\nOwners received their bikes back.'
    );
    setSvoMl(
      'പോലീസ് രാത്രികാല പരിശോധന ആരംഭിച്ചു.\nഉദ്യോഗസ്ഥർ മോഷണം പോയ 12 ബൈക്കുകൾ കണ്ടെത്തി.\nപോലീസ് രണ്ട് പ്രതികളെ അറസ്റ്റ് ചെയ്തു.\nഉടമകൾക്ക് അവരുടെ ബൈക്കുകൾ തിരികെ ലഭിച്ചു.'
    );
    setBodyEn(
      'City police recovered twelve stolen motorcycles during a special overnight drive.\nOfficers checked parking lots and repair shops after receiving several complaints.\nTwo suspects were arrested in connection with the thefts.\nPolice returned the bikes to their rightful owners after verifying documents.'
    );
    setBodyMl(
      'പ്രത്യേക രാത്രികാല പരിശോധനയ്ക്കിടെ നഗര പോലീസ് മോഷണം പോയ പന്ത്രണ്ട് ബൈക്കുകൾ കണ്ടെടുത്തു.\nനിരവധി പരാതികൾ ലഭിച്ചതിനെ തുടർന്ന് ഉദ്യോഗസ്ഥർ പാർക്കിംഗ് സ്ഥലങ്ങളും വർക്ക്ഷോപ്പുകളും പരിശോധിച്ചു.\nമോഷണവുമായി ബന്ധപ്പെട്ട് രണ്ട് പ്രതികളെ അറസ്റ്റ് ചെയ്തു.\nരേഖകൾ പരിശോധിച്ച ശേഷം പോലീസ് ബൈക്കുകൾ യഥാർത്ഥ ഉടമകൾക്ക് തിരികെ നൽകി.'
    );
    setVocabTip(
      'Pair action verbs with their news nouns: "recover bikes", "arrest suspects", "verify documents".'
    );
    setGrammarNote(
      '"were arrested" is Simple Past Passive (was/were + V3). Use it when the focus is on who received the action.'
    );
    setGrammarInsights([
      {
        title: 'Simple Past Tense',
        pattern: 'Subject + V2 + Object',
        explanationMl: 'കഴിഞ്ഞുപോയ വാർത്താ സംഭവങ്ങൾ പറയാൻ recovered (കണ്ടെടുത്തു), checked (പരിശോധിച്ചു), returned (തിരികെ നൽകി) തുടങ്ങിയ V2 രൂപങ്ങൾ ഉപയോഗിക്കുന്നു.',
        exampleEn: 'City police recovered twelve stolen motorcycles.',
        exampleMl: 'നഗര പോലീസ് മോഷണം പോയ പന്ത്രണ്ട് ബൈക്കുകൾ കണ്ടെടുത്തു.',
      },
      {
        title: 'Simple Past Passive',
        pattern: 'Object + was/were + V3',
        explanationMl: 'ചെയ്യപ്പെട്ട പ്രവൃത്തിക്ക് പ്രാധാന്യം നൽകാൻ "were arrested" (അറസ്റ്റ് ചെയ്യപ്പെട്ടു) എന്ന Passive രൂപം ഉപയോഗിക്കുന്നു.',
        exampleEn: 'Two suspects were arrested in connection with the thefts.',
        exampleMl: 'മോഷണവുമായി ബന്ധപ്പെട്ട് രണ്ട് പ്രതികളെ അറസ്റ്റ് ചെയ്തു.',
      },
    ]);
    setPracticeItems([
      {
        type: 'reporting',
        label: 'Be the reporter',
        questionEn: 'Write a 4-line news report about how the police recovered the stolen bikes.',
        questionMl: 'പോലീസ് ബൈക്കുകൾ കണ്ടെടുത്തത് 4 വരികളിൽ ഒരു വാർത്തയായി എഴുതൂ.',
        modelAnswerEn:
          'City police recovered twelve stolen bikes during a night drive. Officers inspected parking areas after public complaints. Two suspects were arrested. The bikes were returned to their owners after checking documents.',
      },
      {
        type: 'speaking',
        label: 'Speak for 1 minute',
        questionEn: 'Explain why verifying documents is important before returning recovered items.',
        questionMl: 'കണ്ടെടുത്ത സാധനങ്ങൾ തിരികെ നൽകും മുൻപ് രേഖകൾ പരിശോധിക്കുന്നത് എന്തിനാണ്?',
        modelAnswerEn:
          'Verifying documents helps police confirm the real owner. It prevents mistakes and ensures justice. Owners feel safe when the process is fair and careful.',
      },
    ]);
    setExtractedVocab([
      {
        wordEn: 'recover',
        definitionEn: 'To find and get back something that was lost or stolen.',
        meaningMl: 'കണ്ടെടുക്കുക / തിരികെ ലഭിക്കുക',
        wordMl: 'കണ്ടെടുക്കുക',
        transliteration: 'kaṇṭeṭukkuka',
        meaningEn: 'to recover',
        partOfSpeech: 'Verb',
        exampleEn: 'Police recovered twelve stolen bikes.',
        exampleMl: 'പോലീസ് മോഷണം പോയ പന്ത്രണ്ട് ബൈക്കുകൾ കണ്ടെടുത്തു.',
        selected: true,
      },
      {
        wordEn: 'suspect',
        definitionEn: 'A person believed to have possibly committed a crime.',
        meaningMl: 'പ്രതി / സംശയിക്കപ്പെടുന്ന വ്യക്തി',
        wordMl: 'പ്രതി',
        transliteration: 'prathi',
        meaningEn: 'suspect',
        partOfSpeech: 'Noun',
        exampleEn: 'Two suspects were arrested in connection with the thefts.',
        exampleMl: 'മോഷണവുമായി ബന്ധപ്പെട്ട് രണ്ട് പ്രതികളെ അറസ്റ്റ് ചെയ്തു.',
        selected: true,
      },
    ]);
    setExtractedPageCount(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim() || !titleMl.trim() || !bodyEn.trim() || !bodyMl.trim()) {
      setError('Please enter both English and Malayalam headlines and news sentences.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const parsedNum = Number(lessonNumber);
      const safeLessonNum =
        Number.isFinite(parsedNum) && parsedNum >= 1 && parsedNum <= 100
          ? Math.round(parsedNum)
          : 0;
      const cleanTitleEn = titleEn.trim().slice(0, FIELD_LIMITS.titleMax);
      const finalLabel =
        lessonLabel.trim() ||
        (safeLessonNum > 0 ? `Lesson ${safeLessonNum}: ${cleanTitleEn.slice(0, 42)}` : '');

      const selectedVocab: Omit<VocabularyWord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[] =
        extractedVocab
          .filter((v) => v.selected && (v.wordEn.trim() || v.wordMl.trim()))
          .slice(0, 25)
          .map((v) => {
            const wordEn = v.wordEn.trim().slice(0, FIELD_LIMITS.wordEnMax);
            const meaningMl = (v.meaningMl || v.wordMl).trim().slice(0, FIELD_LIMITS.meaningMlMax);
            const wordMl = (v.wordMl || v.meaningMl).trim().slice(0, FIELD_LIMITS.wordMlMax);
            const defEn = (v.definitionEn || v.meaningEn || wordEn)
              .trim()
              .slice(0, FIELD_LIMITS.definitionEnMax);
            return {
              wordEn,
              definitionEn: defEn,
              meaningMl,
              wordMl: wordMl || meaningMl.slice(0, FIELD_LIMITS.wordMlMax),
              transliteration:
                v.transliteration.trim().slice(0, FIELD_LIMITS.transliterationMax) ||
                wordEn ||
                wordMl,
              meaningEn: defEn.slice(0, FIELD_LIMITS.meaningEnMax) || wordEn,
              partOfSpeech: v.partOfSpeech,
              exampleMl: v.exampleMl.trim().slice(0, FIELD_LIMITS.exampleMax),
              exampleEn: v.exampleEn.trim().slice(0, FIELD_LIMITS.exampleMax),
              sourceLessonId: '',
              sourceLabel: (finalLabel || cleanTitleEn).slice(0, FIELD_LIMITS.sourceLabelMax),
              mastery: 'new',
              reviewCount: 0,
            };
          });

      await onCreateLesson(
        {
          lessonNumber: safeLessonNum,
          lessonLabel: finalLabel.slice(0, FIELD_LIMITS.lessonLabelMax),
          titleEn: cleanTitleEn,
          titleMl: titleMl.trim().slice(0, FIELD_LIMITS.titleMax),
          source: (source.trim() || 'News Study Book').slice(0, FIELD_LIMITS.sourceMax),
          category,
          level,
          publishedDate: publishedDate.slice(0, FIELD_LIMITS.publishedDateMax),
          readMinutes: Math.min(FIELD_LIMITS.readMinutesMax, Math.max(1, Number(readMinutes) || 4)),
          imageKey: 'none',
          summaryEn: summaryEn.trim().slice(0, FIELD_LIMITS.summaryMax),
          bodyEn: bodyEn.trim().slice(0, FIELD_LIMITS.bodyMax),
          bodyMl: bodyMl.trim().slice(0, FIELD_LIMITS.bodyMax),
          svoEn: svoEn.trim().slice(0, FIELD_LIMITS.svoMax),
          svoMl: svoMl.trim().slice(0, FIELD_LIMITS.svoMax),
          grammarInsights: serializeGrammarInsights(grammarInsights),
          practiceItems: serializePracticeItems(practiceItems),
          vocabTip: vocabTip.trim().slice(0, FIELD_LIMITS.vocabTipMax),
          grammarNote: grammarNote.trim().slice(0, FIELD_LIMITS.grammarNoteMax),
          readingDays: 0,
          isMemorized: false,
          isSaved,
          isTodayLesson,
          completedSentences: 0,
          status: 'unread',
          visibility: isAdmin ? visibility : 'personal',
        },
        selectedVocab
      );

      setLessonNumber('');
      setLessonLabel('');
      setTitleEn('');
      setTitleMl('');
      setSource('');
      setSummaryEn('');
      setSvoEn('');
      setSvoMl('');
      setBodyEn('');
      setBodyMl('');
      setVocabTip('');
      setGrammarNote('');
      setGrammarInsights([]);
      setPracticeItems([]);
      setExtractedVocab([]);
      clearAllPages();
    } catch {
      setError('Could not save your news lesson. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-panel space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--t-ink)]">
            Add news lesson
          </h1>
          <p className="mt-1.5 text-sm text-[var(--t-ink-muted)] max-w-[64ch]">
            Upload 1 to 6 pages from your book (News, Malayalam translation, Vocabulary, Practice
            Area, and Answer Key). All photos are scanned together in one step.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadQuickDraft}
          className="min-h-[42px] px-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-xs font-medium text-[var(--t-ink)] whitespace-nowrap self-start sm:self-auto transition-colors cursor-pointer"
        >
          Fill example lesson
        </button>
      </div>

      {!isSignedIn && (
        <div className="p-4 rounded-2xl bg-[var(--t-accent-soft)] border border-[var(--t-accent-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[var(--t-accent-ink)]">
            Lessons you add right now stay in this session. Sign in to sync all 100 lessons and
            flashcards permanently to your cloud library.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--t-accent)] text-[var(--t-accent-on)] text-xs font-medium whitespace-nowrap self-start sm:self-auto hover:bg-[var(--t-accent-hover)] transition-colors cursor-pointer"
          >
            Sign in
          </button>
        </div>
      )}

      {/* Multi-Page Book Scanner Card */}
      <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
              Scan multi-page book lesson
            </h2>
            <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">
              Add up to {MAX_PAGES} pages together so AI reads the article, vocabulary, practice
              questions, and answer key. Photos stay in temporary memory only and are never saved.
            </p>
          </div>
          {pages.length > 0 && (
            <button
              type="button"
              onClick={clearAllPages}
              className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-[var(--t-ink-muted)] hover:bg-[var(--t-canvas)] hover:text-[var(--t-ink)] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear all
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />

        {pages.length === 0 ? (
          <div className="border border-dashed border-[var(--t-border-strong)] bg-[var(--t-surface-subtle)] rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-5">
            <div className="flex items-center gap-4 text-left">
              <div className="w-12 h-12 rounded-2xl bg-[var(--t-accent-soft)] text-[var(--t-accent)] flex items-center justify-center shrink-0">
                <ImageUp className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--t-ink)]">
                  Select multiple photos or take page shots one by one
                </p>
                <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">
                  Auto-extracts Lesson #, Headline, 4 SVO sentences, Vocabulary, Grammar Insights,
                  and Practice Area + Answer Key.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex-1 sm:flex-none min-h-[46px] px-4 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Take photo
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 sm:flex-none min-h-[46px] px-4 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] text-[var(--t-ink)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4 text-[var(--t-accent)]" />
                Select pages
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Numbered Page Tray */}
            <div className="grid grid-cols-3 gap-2.5">
              {pages.map((page, idx) => (
                <div
                  key={page.id}
                  className="relative group rounded-xl overflow-hidden border border-[var(--t-border)] bg-[var(--t-surface-track)] aspect-[3/4]"
                >
                  <img
                    src={page.previewUrl}
                    alt={`Lesson page ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#0F172A]/80 text-white text-[11px] font-mono tabular-nums">
                    Page {idx + 1}
                  </span>
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => removePage(page.id)}
                    aria-label={`Remove page ${idx + 1}`}
                    className="absolute top-2 right-2 min-w-[28px] min-h-[28px] rounded-md bg-[var(--t-surface)]/90 hover:bg-[var(--t-danger-soft)] text-[var(--t-ink)] hover:text-[var(--t-danger-ink)] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {pages.length < MAX_PAGES && (
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-[3/4] rounded-xl border border-dashed border-[var(--t-border-strong)] bg-[var(--t-surface-subtle)] hover:bg-[var(--t-surface-track)] flex flex-col items-center justify-center gap-1.5 text-xs font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)] transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-5 h-5 text-[var(--t-accent)]" />
                  Add page
                </button>
              )}
            </div>

            {extracting && (
              <div className="p-3.5 rounded-xl bg-[var(--t-accent-soft)] text-[var(--t-accent-ink)] text-sm font-medium flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                Reading all {pages.length} {pages.length === 1 ? 'page' : 'pages'} together — extracting article, vocabulary, grammar rules, and practice answers...
              </div>
            )}

            {extractedPageCount !== null && !extracting && (
              <div className="p-3.5 rounded-xl bg-[var(--t-accent-soft)] text-[var(--t-accent-ink)] space-y-1">
                <div className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Check className="w-4 h-4" />
                  Scanned {extractedPageCount} {extractedPageCount === 1 ? 'page' : 'pages'} successfully
                </div>
                <p className="text-xs text-[var(--t-accent-ink)]">
                  {previewPairs.length} parallel lines · 4 SVO sentences · {extractedVocab.length} words · {grammarInsights.length} grammar rules · {practiceItems.length} practice prompts
                </p>
              </div>
            )}

            {extractError && !extracting && (
              <p className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-xs leading-relaxed">
                {extractError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {pages.length < MAX_PAGES && (
                  <>
                    <button
                      type="button"
                      disabled={extracting}
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-[42px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] disabled:opacity-50 text-xs font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-[var(--t-accent)]" />
                      Snap another page
                    </button>
                    <button
                      type="button"
                      disabled={extracting}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[42px] px-3.5 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] hover:bg-[var(--t-canvas)] disabled:opacity-50 text-xs font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[var(--t-accent)]" />
                      Add images
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={extracting}
                onClick={runExtraction}
                className="min-h-[46px] px-5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 text-[var(--t-accent-on)] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {extracting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ScanText className="w-4 h-4" />
                )}
                {extracting
                  ? 'Scanning pages...'
                  : `Scan all ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`}
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="space-y-6">
        <form
          onSubmit={handleSubmit}
          className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 space-y-5"
        >
          {error && (
            <p className="p-3 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] text-sm">{error}</p>
          )}

          {/* Lesson Number & Label */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="lesson-num" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Lesson # (1–100)
              </label>
              <input
                id="lesson-num"
                type="number"
                min={0}
                max={100}
                value={lessonNumber}
                onChange={(e) => setLessonNumber(e.target.value)}
                placeholder="e.g. 1"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm font-mono tabular-nums text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="lesson-label" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Book lesson label (optional)
              </label>
              <input
                id="lesson-label"
                type="text"
                maxLength={FIELD_LIMITS.lessonLabelMax}
                value={lessonLabel}
                onChange={(e) => setLessonLabel(e.target.value)}
                placeholder="e.g. Lesson 1: Bikes Recovered"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="news-title-en" className="text-xs font-medium text-[var(--t-ink-muted)]">
                  English headline (primary)
                </label>
                <span className="font-mono text-[11px] text-[var(--t-ink-faint)] tabular-nums">
                  {titleEn.length}/{FIELD_LIMITS.titleMax}
                </span>
              </div>
              <input
                id="news-title-en"
                type="text"
                required
                maxLength={FIELD_LIMITS.titleMax}
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="English news headline"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[var(--t-border)] text-[15px] text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="news-title-ml" className="text-xs font-medium text-[var(--t-ink-muted)]">
                  Malayalam headline translation
                </label>
                <span className="font-mono text-[11px] text-[var(--t-ink-faint)] tabular-nums">
                  {titleMl.length}/{FIELD_LIMITS.titleMax}
                </span>
              </div>
              <input
                id="news-title-ml"
                type="text"
                required
                maxLength={FIELD_LIMITS.titleMax}
                value={titleMl}
                onChange={(e) => setTitleMl(e.target.value)}
                placeholder="മലയാളം തലക്കെട്ട് ഇവിടെ എഴുതുക"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm font-ml text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="news-source" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Book / Newspaper source
              </label>
              <input
                id="news-source"
                type="text"
                maxLength={FIELD_LIMITS.sourceMax}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. English-Malayalam Study Book"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>

            <div>
              <label htmlFor="news-date" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Date
              </label>
              <input
                id="news-date"
                type="date"
                value={publishedDate}
                onChange={(e) => setPublishedDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] font-mono focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="news-cat" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Section
              </label>
              <select
                id="news-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as LessonCategory)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              >
                {LESSON_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="news-level" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Difficulty
              </label>
              <select
                id="news-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as ReadingLevel)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              >
                {READING_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="news-min" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Read minutes
              </label>
              <input
                id="news-min"
                type="number"
                min={FIELD_LIMITS.readMinutesMin}
                max={FIELD_LIMITS.readMinutesMax}
                value={readMinutes}
                onChange={(e) => setReadMinutes(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm font-mono tabular-nums text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>
          </div>

          {/* 4 Key Sentences (SVO Summary) */}
          <div className="space-y-4 pt-3 border-t border-[var(--t-border-subtle)]">
            <div>
              <p className="text-xs font-semibold text-[var(--t-ink)]">
                4 key sentences (SVO summary)
              </p>
              <p className="text-xs text-[var(--t-ink-muted)] mt-0.5">
                Short Subject + Verb + Object lines for fast memorization (one per line).
              </p>
            </div>

            <div>
              <label htmlFor="news-svo-en" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Short English sentences (SVO)
              </label>
              <textarea
                id="news-svo-en"
                rows={4}
                maxLength={FIELD_LIMITS.svoMax}
                value={svoEn}
                onChange={(e) => setSvoEn(e.target.value)}
                placeholder={'Kochi started a solar ferry.\nBoats carry daily commuters.'}
                className="w-full p-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] leading-relaxed focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>

            <div>
              <label htmlFor="news-svo-ml" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Simple Malayalam meanings
              </label>
              <textarea
                id="news-svo-ml"
                rows={4}
                maxLength={FIELD_LIMITS.svoMax}
                value={svoMl}
                onChange={(e) => setSvoMl(e.target.value)}
                placeholder={'കൊച്ചി സൗരോർജ്ജ ബോട്ട് തുടങ്ങി.\nബോട്ടുകൾ യാത്രക്കാരെ കൊണ്ടുപോകുന്നു.'}
                className="w-full p-3.5 rounded-xl border border-[var(--t-border)] text-sm font-ml text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>
          </div>

          {/* Full Parallel Reader */}
          <div className="space-y-4 pt-3 border-t border-[var(--t-border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--t-ink)]">
                Full parallel reader (one sentence per line)
              </p>
              <button
                type="button"
                onClick={handleSplitSentences}
                className="min-h-[36px] px-3 rounded-lg bg-[var(--t-surface-track)] hover:bg-[var(--t-border)] text-xs font-medium text-[var(--t-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5 text-[var(--t-accent)]" />
                Auto-split sentences
              </button>
            </div>

            <div>
              <label htmlFor="news-body-en" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Full English article
              </label>
              <textarea
                id="news-body-en"
                rows={5}
                required
                maxLength={FIELD_LIMITS.bodyMax}
                value={bodyEn}
                onChange={(e) => setBodyEn(e.target.value)}
                placeholder={'Write the first English sentence here.\nWrite the second sentence on the next line.'}
                className="w-full p-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] leading-relaxed focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>

            <div>
              <label htmlFor="news-body-ml" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Full Malayalam translation
              </label>
              <textarea
                id="news-body-ml"
                rows={5}
                required
                maxLength={FIELD_LIMITS.bodyMax}
                value={bodyMl}
                onChange={(e) => setBodyMl(e.target.value)}
                placeholder={'ആദ്യത്തെ വാക്യം ഇവിടെ എഴുതുക.\nരണ്ടാമത്തെ വാക്യം അടുത്ത വരിയിൽ.'}
                className="w-full p-3.5 rounded-xl border border-[var(--t-border)] text-sm font-ml text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--t-border-subtle)]">
            <div>
              <label htmlFor="news-summary" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                One-line English summary
              </label>
              <input
                id="news-summary"
                type="text"
                maxLength={FIELD_LIMITS.summaryMax}
                value={summaryEn}
                onChange={(e) => setSummaryEn(e.target.value)}
                placeholder="Context shown under headline"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>

            <div>
              <label htmlFor="news-vocab-tip" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
                Vocabulary building technique
              </label>
              <input
                id="news-vocab-tip"
                type="text"
                maxLength={FIELD_LIMITS.vocabTipMax}
                value={vocabTip}
                onChange={(e) => setVocabTip(e.target.value)}
                placeholder="Roots, grouping, or collocation tip"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="news-grammar" className="block text-xs font-medium text-[var(--t-ink-muted)] mb-1.5">
              Quick grammar note (optional)
            </label>
            <textarea
              id="news-grammar"
              rows={2}
              maxLength={FIELD_LIMITS.grammarNoteMax}
              value={grammarNote}
              onChange={(e) => setGrammarNote(e.target.value)}
              placeholder="Helpful suffix, tense, or idiom note from this article"
              className="w-full p-3 rounded-xl border border-[var(--t-border)] text-sm text-[var(--t-ink)] focus:outline-none focus:border-[var(--t-accent)]"
            />
          </div>

          {/* Extracted Vocabulary Selection */}
          {extractedVocab.length > 0 && (
            <div className="pt-3 border-t border-[var(--t-border-subtle)] space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--t-ink)]">
                  Extracted vocabulary ({selectedVocabCount}/{extractedVocab.length} selected)
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setExtractedVocab((prev) =>
                      prev.map((item) => ({
                        ...item,
                        selected: selectedVocabCount < prev.length,
                      }))
                    )
                  }
                  className="text-xs font-medium text-[var(--t-accent)] hover:underline cursor-pointer"
                >
                  {selectedVocabCount < extractedVocab.length ? 'Select all' : 'Clear all'}
                </button>
              </div>
              <div className="divide-y divide-[var(--t-border-subtle)] border border-[var(--t-border)] rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
                {extractedVocab.map((item, idx) => (
                  <label
                    key={`${item.wordEn}-${item.wordMl}-${idx}`}
                    className="flex items-start gap-3 p-3.5 bg-[var(--t-surface)] hover:bg-[var(--t-surface-subtle)] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={() =>
                        setExtractedVocab((prev) =>
                          prev.map((entry, i) =>
                            i === idx ? { ...entry, selected: !entry.selected } : entry
                          )
                        )
                      }
                      className="mt-1 w-4 h-4 accent-[var(--t-accent)] rounded shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-semibold text-[var(--t-ink)]">
                        {item.wordEn || item.meaningEn}{' '}
                        <span className="font-sans text-xs font-normal text-[var(--t-ink-muted)]">
                          · {item.partOfSpeech}
                        </span>
                      </p>
                      <p className="text-xs font-ml text-[var(--t-accent)]">
                        {item.meaningMl || item.wordMl}
                      </p>
                      {item.definitionEn && (
                        <p className="text-xs text-[var(--t-ink-muted)]">{item.definitionEn}</p>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Extracted Grammar Insights Summary */}
          {grammarInsights.length > 0 && (
            <div className="pt-3 border-t border-[var(--t-border-subtle)] space-y-2.5">
              <p className="text-xs font-semibold text-[var(--t-ink)]">
                Grammar insights ({grammarInsights.length} detected)
              </p>
              <div className="space-y-2">
                {grammarInsights.map((item, idx) => (
                  <div
                    key={`${item.title}-${idx}`}
                    className="p-3 rounded-xl bg-[var(--t-canvas)] border border-[var(--t-border-subtle)] space-y-1"
                  >
                    <p className="text-xs font-semibold text-[var(--t-ink)]">
                      {item.title}{' '}
                      {item.pattern && (
                        <span className="font-mono font-normal text-[var(--t-accent)]">
                          · {item.pattern}
                        </span>
                      )}
                    </p>
                    <p className="text-xs font-ml text-[var(--t-ink-secondary)]">{item.explanationMl}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Extracted Practice Area Summary */}
          {practiceItems.length > 0 && (
            <div className="pt-3 border-t border-[var(--t-border-subtle)] space-y-2.5">
              <p className="text-xs font-semibold text-[var(--t-ink)]">
                Practice Area &amp; Answer Key ({practiceItems.length} prompts extracted)
              </p>
              <div className="space-y-2">
                {practiceItems.map((item, idx) => (
                  <div
                    key={`${item.label}-${idx}`}
                    className="p-3 rounded-xl bg-[var(--t-canvas)] border border-[var(--t-border-subtle)] space-y-1"
                  >
                    <p className="text-xs font-semibold text-[var(--t-accent)]">{item.label}</p>
                    <p className="text-xs text-[var(--t-ink)]">{item.questionEn}</p>
                  </div>
                ))}
              </div>
            </div>
          )}


          <div className="pt-2 border-t border-[var(--t-border-subtle)] flex flex-col sm:flex-row gap-4">
            <label className="inline-flex items-center gap-2.5 text-sm text-[var(--t-ink)] cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={isTodayLesson}
                onChange={(e) => setIsTodayLesson(e.target.checked)}
                className="w-4 h-4 accent-[var(--t-accent)] rounded"
              />
              Set as Today&apos;s Lesson
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm text-[var(--t-ink)] cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={isSaved}
                onChange={(e) => setIsSaved(e.target.checked)}
                className="w-4 h-4 accent-[var(--t-accent)] rounded"
              />
              Save in Library
            </label>
          </div>

          {isAdmin && (
            <div className="pt-2 border-t border-[var(--t-border-subtle)] space-y-2">
              <p className="text-xs font-semibold text-[var(--t-ink-secondary)]">
                Lesson Visibility
              </p>
              <div className="flex gap-2 p-1 rounded-xl bg-[var(--t-surface-track)]">
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`flex-1 min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    visibility === 'public'
                      ? 'bg-[var(--t-surface)] text-[var(--t-ink)] shadow-sm'
                      : 'text-[var(--t-ink-muted)]'
                  }`}
                >
                  Public Daily News
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('personal')}
                  className={`flex-1 min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    visibility === 'personal'
                      ? 'bg-[var(--t-surface)] text-[var(--t-ink)] shadow-sm'
                      : 'text-[var(--t-ink-muted)]'
                  }`}
                >
                  Personal Lesson
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || extracting}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 text-[var(--t-accent-on)] text-sm font-medium transition-colors cursor-pointer"
          >
            {submitting
              ? 'Saving complete lesson...'
              : isAdmin && visibility === 'public'
              ? selectedVocabCount > 0
                ? `Publish public lesson & ${selectedVocabCount} flashcards`
                : 'Publish public Daily News'
              : selectedVocabCount > 0
              ? `Save lesson & ${selectedVocabCount} flashcards`
              : 'Save personal lesson'}
          </button>
        </form>

        {/* Live Preview Card */}
        <aside className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
            Live lesson preview
          </h2>
          <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl overflow-hidden">
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                {formatLessonBadge(Number(lessonNumber)) && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[var(--t-warm-soft)] border border-[var(--t-warm-border)] font-mono text-[10.5px] font-semibold tracking-[0.06em] text-[var(--t-warm-ink)] tabular-nums whitespace-nowrap shrink-0">
                    {formatLessonBadge(Number(lessonNumber))}
                  </span>
                )}
                <p className="text-xs text-[var(--t-ink-muted)] leading-snug">
                  <span className="font-medium text-[var(--t-ink-secondary)]">{category}</span>
                  <span aria-hidden="true"> · </span>
                  {formatReadableDate(publishedDate)}
                  <span aria-hidden="true"> · </span>
                  {level}
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">{readMinutes || 4} min</span>
                </p>
              </div>
              <p className="font-display text-[19px] font-semibold text-[var(--t-ink)] leading-snug [text-wrap:balance]">
                {titleEn || 'Your English headline appears here'}
              </p>
              <p className="font-ml text-[15px] font-medium text-[var(--t-ink-secondary)] leading-[1.65]">
                {titleMl || 'മലയാളം തലക്കെട്ട് ഇവിടെ കാണാം'}
              </p>

              {svoPreviewPairs.length > 0 && (
                <div className="pt-3 border-t border-[var(--t-border-subtle)] space-y-2">
                  <p className="text-[11px] font-semibold text-[var(--t-accent)]">
                    4 key sentences (SVO)
                  </p>
                  {svoPreviewPairs.map((pair) => (
                    <div key={`svo-${pair.index}`} className="space-y-0.5">
                      <p className="text-xs font-medium text-[var(--t-ink)]">{pair.en || '—'}</p>
                      <p className="text-[11px] font-ml text-[var(--t-ink-muted)]">{pair.ml || '—'}</p>
                    </div>
                  ))}
                </div>
              )}

              {previewPairs.length > 0 ? (
                <div className="pt-3 border-t border-[var(--t-border-subtle)] space-y-3">
                  {previewPairs.slice(0, 4).map((pair) => (
                    <div key={pair.index} className="space-y-1">
                      <p className="text-sm font-medium text-[var(--t-ink)]">{pair.en || '—'}</p>
                      <p className="text-xs font-ml text-[var(--t-ink-muted)]">{pair.ml || '—'}</p>
                    </div>
                  ))}
                  {previewPairs.length > 4 && (
                    <p className="text-xs text-[var(--t-ink-faint)] font-mono tabular-nums">
                      + {previewPairs.length - 4} more aligned sentences
                    </p>
                  )}
                </div>
              ) : (
                <p className="pt-3 border-t border-[var(--t-border-subtle)] text-xs text-[var(--t-ink-faint)]">
                  Add lesson page photos above or click &ldquo;Fill example lesson&rdquo; to preview.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
