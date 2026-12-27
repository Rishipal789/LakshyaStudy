import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Flashcard, FlashcardDeck, FlashcardStatus, Language, StudyNote } from '../types';
import { getSubjectLabel, UI_TEXT } from '../i18n';
import { createId } from '../lib/studyStorage';

interface FlashcardsPanelProps {
  lang: Language;
  note: StudyNote;
  deck: FlashcardDeck | null;
  onUpdateDeckCards: (cards: Flashcard[]) => void;
  onBackToNote: () => void;
}

type DeckStudyFilter = 'all' | 'review';
type CardCountOption = 5 | 8 | 12;

export function FlashcardsPanel({
  lang,
  note,
  deck,
  onUpdateDeckCards,
  onBackToNote,
}: FlashcardsPanelProps) {
  const t = UI_TEXT[lang];

  const [cardCount, setCardCount] = useState<CardCountOption>(8);
  const [genLang, setGenLang] = useState<Language>(lang);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [studyFilter, setStudyFilter] = useState<DeckStudyFilter>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [deckListOpen, setDeckListOpen] = useState(false);

  // Add / Edit custom flashcard inline form state
  const [cardEditorOpen, setCardEditorOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [qInput, setQInput] = useState('');
  const [aInput, setAInput] = useState('');
  const [hintInput, setHintInput] = useState('');

  const cards = deck?.cards || [];

  // Reset local navigation state whenever user switches to a different note
  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setShowHint(false);
    setStudyFilter('all');
    setGenError(null);
    setCardEditorOpen(false);
    setEditingCardId(null);
    setGenLang(lang);
  }, [note.id, lang]);

  const visibleCards = useMemo(() => {
    if (studyFilter === 'review') {
      return cards.filter((c) => c.status !== 'mastered');
    }
    return cards;
  }, [cards, studyFilter]);

  // Clamp index safely when filter or cards change
  useEffect(() => {
    if (visibleCards.length === 0) {
      setCurrentIndex(0);
    } else if (currentIndex >= visibleCards.length) {
      setCurrentIndex(visibleCards.length - 1);
    }
  }, [visibleCards.length, currentIndex]);

  const activeCard = visibleCards[currentIndex] || null;

  const stats = useMemo(() => {
    let mastered = 0;
    let learning = 0;
    let unseen = 0;
    for (const c of cards) {
      if (c.status === 'mastered') mastered += 1;
      else if (c.status === 'learning') learning += 1;
      else unseen += 1;
    }
    const total = cards.length;
    const masteryPct = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return { total, mastered, learning, unseen, masteryPct };
  }, [cards]);

  const allMastered = stats.total > 0 && stats.mastered === stats.total;

  // Combine note content and any attached .txt content for AI flashcard extraction
  const buildNoteSourceText = () => {
    const attachedTexts = (note.attachments || [])
      .filter((att) => att.kind === 'text' && att.textContent)
      .map((att) => `--- ${att.name} ---\n${att.textContent}`)
      .join('\n\n');
    return [note.content?.trim(), attachedTexts].filter(Boolean).join('\n\n');
  };

  const handleGenerateFlashcards = async () => {
    setGenError(null);
    const sourceText = buildNoteSourceText();
    if (!note.title.trim() && !sourceText) {
      setGenError(
        lang === 'hi'
          ? 'फ्लैशकार्ड बनाने के लिए नोट में कुछ टेक्स्ट होना ज़रूरी है।'
          : 'This note needs text content before generating flashcards.'
      );
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch('/api/note-flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: note.title,
          content: sourceText,
          subject: getSubjectLabel(note.subject, genLang),
          language: genLang,
          cardCount,
        }),
      });
      const data = (await res.json()) as {
        cards?: Array<{ question: string; answer: string; hint?: string }>;
        error?: string;
      };

      if (!res.ok || !Array.isArray(data.cards) || data.cards.length === 0) {
        setGenError(
          data.error ||
            (lang === 'hi'
              ? 'फ्लैशकार्ड तैयार नहीं हो सके। कृपया फिर से प्रयास करें।'
              : 'Could not generate flashcards. Please try again.')
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const createdCards: Flashcard[] = data.cards.map((raw) => ({
        id: createId('fc'),
        question: raw.question.trim(),
        answer: raw.answer.trim(),
        hint: raw.hint?.trim() || undefined,
        status: 'unseen',
        createdAt: nowIso,
      }));

      onUpdateDeckCards(createdCards);
      setStudyFilter('all');
      setCurrentIndex(0);
      setIsFlipped(false);
      setShowHint(false);
    } catch {
      setGenError(
        lang === 'hi'
          ? 'नेटवर्क या सर्वर से जुड़ने में समस्या आई। कृपया इंटरनेट कनेक्शन जांचकर फिर प्रयास करें।'
          : 'Network error while generating flashcards. Please check your connection and try again.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleGoPrev = useCallback(() => {
    if (visibleCards.length <= 1) return;
    setIsFlipped(false);
    setShowHint(false);
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : visibleCards.length - 1));
  }, [visibleCards.length]);

  const handleGoNext = useCallback(() => {
    if (visibleCards.length <= 1) return;
    setIsFlipped(false);
    setShowHint(false);
    setCurrentIndex((prev) => (prev < visibleCards.length - 1 ? prev + 1 : 0));
  }, [visibleCards.length]);

  const handleGradeCard = useCallback(
    (status: FlashcardStatus) => {
      if (!activeCard) return;
      const updated = cards.map((c) => (c.id === activeCard.id ? { ...c, status } : c));
      onUpdateDeckCards(updated);
      setIsFlipped(false);
      setShowHint(false);

      // Smoothly advance in 'all' view; in 'review' view, removing a mastered card naturally shifts next card into place
      if (studyFilter === 'all' && visibleCards.length > 1) {
        setCurrentIndex((prev) => (prev < visibleCards.length - 1 ? prev + 1 : 0));
      } else if (studyFilter === 'review' && status === 'learning' && visibleCards.length > 1) {
        setCurrentIndex((prev) => (prev < visibleCards.length - 1 ? prev + 1 : 0));
      }
    },
    [activeCard, cards, onUpdateDeckCards, studyFilter, visibleCards.length]
  );

  const handleShuffleDeck = () => {
    if (cards.length <= 1) return;
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    onUpdateDeckCards(copy);
    setCurrentIndex(0);
    setIsFlipped(false);
    setShowHint(false);
  };

  const handleResetProgress = () => {
    if (cards.length === 0) return;
    const reset = cards.map((c) => ({ ...c, status: 'unseen' as FlashcardStatus }));
    onUpdateDeckCards(reset);
    setStudyFilter('all');
    setCurrentIndex(0);
    setIsFlipped(false);
    setShowHint(false);
  };

  const openAddCardForm = () => {
    setEditingCardId(null);
    setQInput('');
    setAInput('');
    setHintInput('');
    setCardEditorOpen(true);
  };

  const openEditCardForm = (card: Flashcard) => {
    setEditingCardId(card.id);
    setQInput(card.question);
    setAInput(card.answer);
    setHintInput(card.hint || '');
    setCardEditorOpen(true);
  };

  const handleSaveCardForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedQ = qInput.trim();
    const cleanedA = aInput.trim();
    const cleanedHint = hintInput.trim();
    if (!cleanedQ || !cleanedA) return;

    if (editingCardId) {
      const updated = cards.map((c) =>
        c.id === editingCardId
          ? { ...c, question: cleanedQ, answer: cleanedA, hint: cleanedHint || undefined }
          : c
      );
      onUpdateDeckCards(updated);
    } else {
      const newCard: Flashcard = {
        id: createId('fc'),
        question: cleanedQ,
        answer: cleanedA,
        hint: cleanedHint || undefined,
        status: 'unseen',
        createdAt: new Date().toISOString(),
      };
      const updated = [...cards, newCard];
      onUpdateDeckCards(updated);
      setStudyFilter('all');
      setCurrentIndex(updated.length - 1);
      setIsFlipped(false);
      setShowHint(false);
    }

    setCardEditorOpen(false);
    setEditingCardId(null);
    setQInput('');
    setAInput('');
    setHintInput('');
  };

  const handleDeleteCard = (cardId: string) => {
    const updated = cards.filter((c) => c.id !== cardId);
    onUpdateDeckCards(updated);
    setIsFlipped(false);
    setShowHint(false);
  };

  // Keyboard shortcuts for rapid self-testing when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (cardEditorOpen || !activeCard) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleGoPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleGoNext();
      } else if (e.key === '1' && isFlipped) {
        e.preventDefault();
        handleGradeCard('learning');
      } else if (e.key === '2' && isFlipped) {
        e.preventDefault();
        handleGradeCard('mastered');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCard, cardEditorOpen, isFlipped, handleGoPrev, handleGoNext, handleGradeCard]);

  return (
    <div className="mt-5 space-y-5">
      {/* Studio Sub-Header: Back to Note + Deck Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/70 via-blue-50/40 to-white px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToNote}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.flashcardsBackToNoteBtn}
          </button>
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Layers className="h-4 w-4 shrink-0 text-indigo-600" />
              <span className="truncate">{t.flashcardsTitle}</span>
            </h3>
            {stats.total > 0 && (
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                <span className="font-mono-num font-semibold text-emerald-700">
                  {stats.mastered} {t.flashcardsMasteredStat}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-amber-700">
                  {stats.learning} {t.flashcardsLearningStat}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-slate-500">
                  {stats.unseen} {t.flashcardsRemainingStat}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openAddCardForm}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.flashcardsAddCustomBtn}
          </button>
          {stats.total > 0 && (
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateFlashcards}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {generating ? t.flashcardsGeneratingText : t.flashcardsRegenerateBtn}
            </button>
          )}
        </div>
      </div>

      {/* Inline Custom Card Editor Form */}
      {cardEditorOpen && (
        <form
          onSubmit={handleSaveCardForm}
          className="rounded-xl border border-indigo-200 bg-slate-50/80 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">
              {editingCardId ? t.flashcardsEditCardTitle : t.flashcardsNewCardTitle}
            </h4>
            <button
              type="button"
              onClick={() => {
                setCardEditorOpen(false);
                setEditingCardId(null);
              }}
              aria-label={t.cancelBtn}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t.flashcardsQuestionLabel}
              </label>
              <textarea
                rows={3}
                required
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
                placeholder={t.flashcardsQuestionPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t.flashcardsAnswerLabel}
              </label>
              <textarea
                rows={3}
                required
                value={aInput}
                onChange={(e) => setAInput(e.target.value)}
                placeholder={t.flashcardsAnswerPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1">
              <input
                type="text"
                value={hintInput}
                onChange={(e) => setHintInput(e.target.value)}
                placeholder={t.flashcardsHintPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCardEditorOpen(false);
                  setEditingCardId(null);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 whitespace-nowrap"
              >
                {t.flashcardsSaveCardBtn}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Error Notice */}
      {genError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{genError}</span>
        </div>
      )}

      {/* Empty State — Convert Note into Flashcards */}
      {stats.total === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <Layers className="h-6 w-6" />
          </div>
          <h4 className="mt-4 text-base font-semibold text-slate-900">{t.flashcardsTitle}</h4>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
            {t.flashcardsEmptyDesc}
          </p>

          {/* Deck Size + Language Controls */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">{t.flashcardsCountLabel}:</span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                {([5, 8, 12] as CardCountOption[]).map((count) => (
                  <button
                    key={count}
                    type="button"
                    disabled={generating}
                    onClick={() => setCardCount(count)}
                    className={`font-mono-num rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      cardCount === count
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                disabled={generating}
                onClick={() => setGenLang('hi')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  genLang === 'hi'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिन्दी
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={() => setGenLang('en')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  genLang === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateFlashcards}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-60 whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t.flashcardsGeneratingText}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {t.flashcardsGenerateBtn}
                </>
              )}
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={openAddCardForm}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {t.flashcardsAddCustomBtn}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Mastery Progress Bar + Filter & Deck Actions */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setStudyFilter('all');
                    setCurrentIndex(0);
                    setIsFlipped(false);
                    setShowHint(false);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    studyFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.flashcardsFilterAll}{' '}
                  <span className="font-mono-num opacity-75">({stats.total})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudyFilter('review');
                    setCurrentIndex(0);
                    setIsFlipped(false);
                    setShowHint(false);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    studyFilter === 'review'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.flashcardsFilterReview}{' '}
                  <span className="font-mono-num opacity-75">
                    ({stats.total - stats.mastered})
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShuffleDeck}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  {t.flashcardsShuffleBtn}
                </button>
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t.flashcardsResetBtn}
                </button>
              </div>
            </div>

            {/* Clean Linear Mastery Bar */}
            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                <span>
                  {stats.mastered} / {stats.total} {t.flashcardsMasteredStat}
                </span>
                <span className="font-mono-num font-semibold text-indigo-700">
                  {stats.masteryPct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-transform duration-300 origin-left"
                  style={{ transform: `scaleX(${stats.masteryPct / 100})` }}
                />
              </div>
            </div>
          </div>

          {/* All Mastered Celebration Banner */}
          {allMastered && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-950">
                    {t.flashcardsCompleteTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-800">{t.flashcardsCompleteDesc}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetProgress}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.flashcardsPracticeAgainBtn}
              </button>
            </div>
          )}

          {/* Active Interactive Flip Flashcard Stage */}
          {!activeCard ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
              <p className="mt-3 text-sm font-medium text-slate-800">{t.flashcardsNoReviewLeft}</p>
              <button
                type="button"
                onClick={() => setStudyFilter('all')}
                className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {t.flashcardsFilterAll}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 3D Flip Card Surface */}
              <div className="flashcard-scene">
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={isFlipped}
                  aria-label={isFlipped ? t.flashcardsHideAnswerBtn : t.flashcardsRevealBtn}
                  onClick={() => setIsFlipped((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      setIsFlipped((prev) => !prev);
                    }
                  }}
                  className={`flashcard-inner grid cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-2xl ${
                    isFlipped ? 'is-flipped' : ''
                  }`}
                >
                  {/* FRONT FACE — QUESTION */}
                  <div className="flashcard-face col-start-1 row-start-1 flex min-h-[260px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-colors hover:border-indigo-300 sm:min-h-[290px] sm:p-8">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-indigo-700">
                          {t.flashcardsQuestionLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {String(currentIndex + 1).padStart(2, '0')} /{' '}
                          {String(visibleCards.length).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            activeCard.status === 'mastered'
                              ? 'font-medium text-emerald-700'
                              : activeCard.status === 'learning'
                                ? 'font-medium text-amber-700'
                                : 'text-slate-500'
                          }
                        >
                          {activeCard.status === 'mastered'
                            ? t.flashcardsStatusMastered
                            : activeCard.status === 'learning'
                              ? t.flashcardsStatusLearning
                              : t.flashcardsStatusUnseen}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditCardForm(activeCard);
                        }}
                        aria-label={t.editBtn}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="my-5 flex flex-col items-center justify-center text-center">
                      <div className="tutor-prose max-w-xl text-base font-semibold text-slate-900 sm:text-lg">
                        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                          {activeCard.question}
                        </ReactMarkdown>
                      </div>

                      {activeCard.hint && (
                        <div className="mt-4">
                          {showHint ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="mx-auto max-w-lg rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-950"
                            >
                              <div className="flex items-start justify-between gap-2 text-left">
                                <span className="leading-relaxed">{activeCard.hint}</span>
                                <button
                                  type="button"
                                  onClick={() => setShowHint(false)}
                                  className="shrink-0 text-amber-700 underline hover:text-amber-900"
                                >
                                  {t.flashcardsHideHintBtn}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowHint(true);
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 whitespace-nowrap"
                            >
                              <Lightbulb className="h-3.5 w-3.5" />
                              {t.flashcardsShowHintBtn}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>{t.flashcardsFlipHint}</span>
                      <span className="font-semibold text-indigo-700 whitespace-nowrap">
                        {t.flashcardsRevealBtn} →
                      </span>
                    </div>
                  </div>

                  {/* BACK FACE — ANSWER */}
                  <div className="flashcard-face flashcard-back col-start-1 row-start-1 flex min-h-[260px] flex-col justify-between rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/40 p-6 shadow-xs sm:min-h-[290px] sm:p-8">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-emerald-700">
                          {t.flashcardsAnswerLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {String(currentIndex + 1).padStart(2, '0')} /{' '}
                          {String(visibleCards.length).padStart(2, '0')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditCardForm(activeCard);
                        }}
                        aria-label={t.editBtn}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/80 hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="my-5 flex flex-col items-center justify-center text-center">
                      <div className="tutor-prose max-w-xl text-sm text-slate-900 sm:text-base">
                        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                          {activeCard.answer}
                        </ReactMarkdown>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs text-slate-500">
                      <span>{t.flashcardsFlipBackHint}</span>
                      <span className="font-medium text-slate-700 whitespace-nowrap">
                        ← {t.flashcardsHideAnswerBtn}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Self-Testing Grading & Navigation Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={visibleCards.length <= 1}
                  onClick={handleGoPrev}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {t.flashcardsPrevBtn}
                </button>

                {isFlipped ? (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleGradeCard('learning')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t.flashcardsNeedReviewBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGradeCard('mastered')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t.flashcardsMasteredBtn}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsFlipped(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-700 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 whitespace-nowrap"
                  >
                    {t.flashcardsRevealBtn}
                  </button>
                )}

                <button
                  type="button"
                  disabled={visibleCards.length <= 1}
                  onClick={handleGoNext}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  {t.flashcardsNextBtn}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <p className="hidden text-center text-[11px] text-slate-400 sm:block">
                {t.flashcardsKeyboardTip}
              </p>
            </div>
          )}

          {/* Collapsible Deck Card Index (Jump / Edit / Delete) */}
          <div className="border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setDeckListOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <span>
                {t.flashcardsDeckListTitle}{' '}
                <span className="font-mono-num text-slate-400">({cards.length})</span>
              </span>
              <span className="text-indigo-700">
                {deckListOpen ? (lang === 'hi' ? 'छिपाएं' : 'Hide') : lang === 'hi' ? 'देखें' : 'Show'}
              </span>
            </button>

            {deckListOpen && (
              <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {cards.map((card, idx) => {
                  const isCurrent = activeCard?.id === card.id;
                  return (
                    <li
                      key={card.id}
                      className={`flex items-start justify-between gap-3 px-4 py-3 text-xs transition-colors ${
                        isCurrent ? 'bg-indigo-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setStudyFilter('all');
                          setCurrentIndex(idx);
                          setIsFlipped(false);
                          setShowHint(false);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono-num font-semibold text-slate-700">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              card.status === 'mastered'
                                ? 'font-medium text-emerald-700'
                                : card.status === 'learning'
                                  ? 'font-medium text-amber-700'
                                  : 'text-slate-500'
                            }
                          >
                            {card.status === 'mastered'
                              ? t.flashcardsStatusMastered
                              : card.status === 'learning'
                                ? t.flashcardsStatusLearning
                                : t.flashcardsStatusUnseen}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-slate-900 line-clamp-1">
                          {card.question}
                        </p>
                        <p className="mt-0.5 text-slate-500 line-clamp-1">{card.answer}</p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCardForm(card)}
                          aria-label={t.editBtn}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCard(card.id)}
                          aria-label={t.deleteBtn}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
