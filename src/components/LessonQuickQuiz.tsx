import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  getVocabEnglish,
  getVocabMalayalam,
  type GrammarInsight,
  type NewsLesson,
  type ParallelSentence,
  type VocabularyWord,
} from '../types';

interface LessonQuickQuizProps {
  lesson: NewsLesson;
  svoPairs: ParallelSentence[];
  lessonVocab: VocabularyWord[];
  allVocabulary: VocabularyWord[];
  grammarInsights: GrammarInsight[];
}

interface QuizQuestion {
  id: string;
  categoryLabel: string;
  promptEn: string;
  promptHighlight?: string;
  options: { id: string; label: string; isMalayalam?: boolean }[];
  correctId: string;
  correctLabel: string;
  explanationMl: string;
}

const FALLBACK_GRAMMAR_DISTRACTORS = [
  'Present Continuous Tense',
  'Future Simple Tense',
  'Passive Voice Pattern',
  'Present Perfect Tense',
  'Past Continuous Tense',
];

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = Math.max(1, seed);
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function maskWord(sentence: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}\\w*\\b`, 'i');
  if (regex.test(sentence)) {
    return sentence.replace(regex, '_______');
  }
  return '';
}

function pickBlankFromSentence(sentence: string): { masked: string; answer: string } | null {
  const words = sentence
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, ''))
    .filter((w) => w.length >= 4 && !/^(this|that|with|from|into|have|were|been|they|their|about|which|would|there|under|after|before)$/i.test(w));
  if (words.length === 0) return null;
  const answer = words[Math.min(1, words.length - 1)];
  const masked = maskWord(sentence, answer);
  if (!masked) return null;
  return { masked, answer };
}

function buildLessonQuestions(params: {
  lesson: NewsLesson;
  svoPairs: ParallelSentence[];
  lessonVocab: VocabularyWord[];
  allVocabulary: VocabularyWord[];
  grammarInsights: GrammarInsight[];
  seed: number;
}): QuizQuestion[] {
  const { lesson, svoPairs, lessonVocab, allVocabulary, grammarInsights, seed } = params;
  const questions: QuizQuestion[] = [];
  const vocabPool = lessonVocab.length > 0 ? lessonVocab : allVocabulary;
  const distractorPool = allVocabulary.length >= 4 ? allVocabulary : vocabPool;

  // Q1: Vocabulary English -> Malayalam meaning
  if (vocabPool.length > 0) {
    const target = vocabPool[seed % vocabPool.length];
    const targetMl = getVocabMalayalam(target);
    const targetEn = getVocabEnglish(target);
    const wrongMls = distractorPool
      .filter((w) => w.id !== target.id && getVocabMalayalam(w) !== targetMl)
      .map((w) => getVocabMalayalam(w));
    const uniqueWrong = Array.from(new Set(wrongMls));
    const chosenWrong = deterministicShuffle(uniqueWrong, seed + 11).slice(0, 3);
    if (chosenWrong.length >= 1) {
      const options = deterministicShuffle(
        [
          { id: 'c', label: targetMl, isMalayalam: true },
          ...chosenWrong.map((lbl, idx) => ({ id: `w-${idx}`, label: lbl, isMalayalam: true })),
        ],
        seed + 23
      );
      questions.push({
        id: `${lesson.id}-q-vocab1-${seed}`,
        categoryLabel: 'Vocabulary Meaning',
        promptEn: 'Choose the correct Malayalam meaning for:',
        promptHighlight: targetEn,
        options,
        correctId: 'c',
        correctLabel: targetMl,
        explanationMl: `"${targetEn}" എന്നതിന്റെ മലയാളം അർത്ഥം "${targetMl}" എന്നാണ്.`,
      });
    }
  }

  // Q2: Fill in the blank from a lesson sentence
  const blankCandidate = svoPairs
    .map((p) => {
      const matchedVocab = vocabPool.find((v) => {
        const term = getVocabEnglish(v).split(/\s+/)[0];
        return term.length >= 3 && maskWord(p.en, term) !== '';
      });
      if (matchedVocab) {
        const term = getVocabEnglish(matchedVocab).split(/\s+/)[0];
        const masked = maskWord(p.en, term);
        if (masked) {
          return { pair: p, masked, answer: term, vocab: matchedVocab };
        }
      }
      const fallback = pickBlankFromSentence(p.en);
      if (fallback) {
        return { pair: p, masked: fallback.masked, answer: fallback.answer, vocab: null };
      }
      return null;
    })
    .find((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  if (blankCandidate) {
    const answerLower = blankCandidate.answer.toLowerCase();
    const vocabWrong = distractorPool
      .map((w) => getVocabEnglish(w).split(/\s+/)[0])
      .filter((t) => t.length >= 3 && t.toLowerCase() !== answerLower);
    const sentenceWrong = svoPairs
      .flatMap((p) => p.en.split(/\s+/))
      .map((w) => w.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, ''))
      .filter((w) => w.length >= 4 && w.toLowerCase() !== answerLower);
    const combinedWrong = Array.from(new Set([...vocabWrong, ...sentenceWrong]));
    const chosenWrong = deterministicShuffle(combinedWrong, seed + 37).slice(0, 3);

    if (chosenWrong.length >= 1) {
      const options = deterministicShuffle(
        [
          { id: 'c', label: blankCandidate.answer },
          ...chosenWrong.map((lbl, idx) => ({ id: `w-${idx}`, label: lbl })),
        ],
        seed + 41
      );
      questions.push({
        id: `${lesson.id}-q-blank-${seed}`,
        categoryLabel: 'Fill in the Blank',
        promptEn: 'Pick the word that best completes this news sentence:',
        promptHighlight: blankCandidate.masked,
        options,
        correctId: 'c',
        correctLabel: blankCandidate.answer,
        explanationMl: blankCandidate.pair.ml
          ? `ശരിയായ വാക്ക് "${blankCandidate.answer}" ആണ്. അർത്ഥം: ${blankCandidate.pair.ml}`
          : `ഈ വാക്യത്തിൽ ശരിയായ വാക്ക് "${blankCandidate.answer}" ആണ്.`,
      });
    }
  }

  // Q3: Grammar / Tense pattern (uses lesson grammarInsights when present)
  if (grammarInsights.length > 0) {
    const targetRule = grammarInsights[seed % grammarInsights.length];
    const otherTitles = grammarInsights
      .filter((g) => g.title !== targetRule.title)
      .map((g) => g.title);
    const distractorTitles = Array.from(
      new Set([
        ...otherTitles,
        ...FALLBACK_GRAMMAR_DISTRACTORS.filter((d) => d !== targetRule.title),
      ])
    );
    const chosenWrong = deterministicShuffle(distractorTitles, seed + 53).slice(0, 3);
    const options = deterministicShuffle(
      [
        { id: 'c', label: targetRule.title },
        ...chosenWrong.map((lbl, idx) => ({ id: `w-${idx}`, label: lbl })),
      ],
      seed + 59
    );
    questions.push({
      id: `${lesson.id}-q-grammar-${seed}`,
      categoryLabel: 'Grammar Pattern',
      promptEn: 'Which grammar pattern matches this example from the lesson?',
      promptHighlight: targetRule.exampleEn || targetRule.pattern,
      options,
      correctId: 'c',
      correctLabel: targetRule.title,
      explanationMl:
        targetRule.explanationMl ||
        `ശരിയായ പാറ്റേൺ "${targetRule.title}" (${targetRule.pattern}) ആണ്.`,
    });
  }

  // Q4: Sentence translation comprehension (English -> Malayalam)
  const validPairs = svoPairs.filter((p) => p.en.trim() && p.ml.trim());
  if (validPairs.length >= 2) {
    const targetPair = validPairs[(seed + 1) % validPairs.length];
    const wrongPairs = validPairs
      .filter((p) => p.ml.trim() !== targetPair.ml.trim())
      .map((p) => p.ml.trim());
    const uniqueWrong = Array.from(new Set(wrongPairs)).slice(0, 3);
    if (uniqueWrong.length >= 1) {
      const options = deterministicShuffle(
        [
          { id: 'c', label: targetPair.ml, isMalayalam: true },
          ...uniqueWrong.map((lbl, idx) => ({ id: `w-${idx}`, label: lbl, isMalayalam: true })),
        ],
        seed + 71
      );
      questions.push({
        id: `${lesson.id}-q-sent-${seed}`,
        categoryLabel: 'Sentence Meaning',
        promptEn: 'Choose the Malayalam meaning for this key sentence:',
        promptHighlight: targetPair.en,
        options,
        correctId: 'c',
        correctLabel: targetPair.ml,
        explanationMl: `"${targetPair.en}" എന്നതിന്റെ ശരിയായ അർത്ഥം "${targetPair.ml}" ആണ്.`,
      });
    }
  }

  // If fewer than 3 questions so far and we have another vocab word, add one more MCQ
  if (questions.length < 3 && vocabPool.length >= 2) {
    const second = vocabPool[(seed + 1) % vocabPool.length];
    const targetMl = getVocabMalayalam(second);
    const targetEn = getVocabEnglish(second);
    const wrongMls = Array.from(
      new Set(
        distractorPool
          .filter((w) => w.id !== second.id && getVocabMalayalam(w) !== targetMl)
          .map((w) => getVocabMalayalam(w))
      )
    );
    const chosenWrong = deterministicShuffle(wrongMls, seed + 83).slice(0, 3);
    if (chosenWrong.length >= 1) {
      const options = deterministicShuffle(
        [
          { id: 'c', label: targetMl, isMalayalam: true },
          ...chosenWrong.map((lbl, idx) => ({ id: `w-${idx}`, label: lbl, isMalayalam: true })),
        ],
        seed + 89
      );
      questions.push({
        id: `${lesson.id}-q-vocab2-${seed}`,
        categoryLabel: 'Vocabulary Check',
        promptEn: 'What is the Malayalam meaning of:',
        promptHighlight: targetEn,
        options,
        correctId: 'c',
        correctLabel: targetMl,
        explanationMl: `"${targetEn}" എന്നതിന്റെ അർത്ഥം "${targetMl}" ആണ്.`,
      });
    }
  }

  return questions.slice(0, 4);
}

export function LessonQuickQuiz({
  lesson,
  svoPairs,
  lessonVocab,
  allVocabulary,
  grammarInsights,
}: LessonQuickQuizProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [seed, setSeed] = useState(1);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    setIsOpen(false);
    setCurrentIdx(0);
    setSelectedId(null);
    setScore(0);
    setFinished(false);
  }, [lesson.id]);

  const questions = useMemo(
    () =>
      buildLessonQuestions({
        lesson,
        svoPairs,
        lessonVocab,
        allVocabulary,
        grammarInsights,
        seed,
      }),
    [lesson, svoPairs, lessonVocab, allVocabulary, grammarInsights, seed]
  );

  if (questions.length === 0) return null;

  const activeQ = questions[currentIdx] ?? null;
  const isAnswered = selectedId !== null;
  const isCorrect = activeQ ? selectedId === activeQ.correctId : false;

  const handleSelectOption = (optionId: string) => {
    if (!activeQ || isAnswered) return;
    setSelectedId(optionId);
    if (optionId === activeQ.correctId) {
      setScore((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((i) => i + 1);
      setSelectedId(null);
    } else {
      setFinished(true);
    }
  };

  const handleRetake = () => {
    setSeed((s) => s + 1);
    setCurrentIdx(0);
    setSelectedId(null);
    setScore(0);
    setFinished(false);
  };

  return (
    <section className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--t-accent)]">
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Quick Quiz · 5-Minute Test</span>
          </div>
          <h2 className="font-display text-lg font-semibold text-[var(--t-ink)] leading-snug">
            Test this lesson
          </h2>
          <p className="text-xs text-[var(--t-ink-muted)] leading-relaxed">
            {questions.length} quick multiple-choice questions from this lesson&apos;s words,
            sentences, and grammar.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
            isOpen
              ? 'border border-[var(--t-border)] bg-[var(--t-canvas)] text-[var(--t-ink)]'
              : 'bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)]'
          }`}
        >
          {isOpen ? 'Hide Quiz' : 'Start Quiz'}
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
                <p className="font-mono text-lg font-semibold text-[var(--t-success-ink)] tabular-nums">
                  Score: {score}/{questions.length}
                </p>
                <p className="text-xs text-[var(--t-ink-secondary)] leading-relaxed">
                  {score === questions.length
                    ? 'Perfect score! You know this lesson well.'
                    : score >= Math.ceil(questions.length / 2)
                    ? 'Good work! Review any missed items and try again anytime.'
                    : 'Keep practicing — every quick review builds stronger memory.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetake}
                className="min-h-[42px] px-5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retake Quiz
              </button>
            </div>
          ) : activeQ ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[var(--t-ink-muted)] font-mono tabular-nums">
                <span>
                  Question {currentIdx + 1} of {questions.length}
                </span>
                <span className="text-[var(--t-accent)] font-medium">
                  Score: {score}/{currentIdx + (isAnswered ? 1 : 0)}
                </span>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--t-warm-ink)]">
                  {activeQ.categoryLabel}
                </p>
                <p className="text-xs text-[var(--t-ink-muted)]">{activeQ.promptEn}</p>
                {activeQ.promptHighlight && (
                  <p className="text-[16px] font-semibold text-[var(--t-ink)] leading-relaxed bg-[var(--t-canvas)] p-3.5 rounded-xl border border-[var(--t-border-subtle)]">
                    {activeQ.promptHighlight}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                {activeQ.options.map((opt) => {
                  const chosen = selectedId === opt.id;
                  const right = opt.id === activeQ.correctId;

                  let style =
                    'border-[var(--t-border)] bg-[var(--t-surface-subtle)] text-[var(--t-ink)] hover:border-[var(--t-accent)]';
                  if (isAnswered && right) {
                    style =
                      'border-[var(--t-success-solid)] bg-[var(--t-success-soft)] text-[var(--t-success-ink)] font-semibold';
                  } else if (isAnswered && chosen && !right) {
                    style =
                      'border-[var(--t-warm-accent)] bg-[var(--t-warm-soft)] text-[var(--t-warm-ink)]';
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(opt.id)}
                      className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-left text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:cursor-default ${style}`}
                    >
                      <span className={opt.isMalayalam ? 'font-ml leading-relaxed' : ''}>
                        {opt.label}
                      </span>
                      {isAnswered && right && (
                        <CheckCircle2 className="w-4 h-4 text-[var(--t-success-ink)] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div
                  className={`animate-panel p-3.5 rounded-xl border space-y-2 ${
                    isCorrect
                      ? 'bg-[var(--t-success-soft)] border-[var(--t-success-border)] text-[var(--t-success-ink)]'
                      : 'bg-[var(--t-warm-soft)] border-[var(--t-warm-border)] text-[var(--t-warm-ink)]'
                  }`}
                >
                  <p className="text-xs font-semibold">
                    {isCorrect ? 'Correct!' : `Right answer: ${activeQ.correctLabel}`}
                  </p>
                  <p className="font-ml text-xs text-[var(--t-ink-secondary)] leading-relaxed">
                    {activeQ.explanationMl}
                  </p>
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="min-h-[40px] px-4 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-on)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>
                        {currentIdx + 1 < questions.length ? 'Next Question' : 'See Final Score'}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
