import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  BookMarked,
  Calculator,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, SubjectId, UserProfile } from '../types';
import { UI_TEXT } from '../i18n';
import { createId } from '../lib/studyStorage';
import {
  CHAPTERWISE_FORMULAS,
  CUBE_UNIT_DIGIT_TRICK,
  CUBES_1_TO_30,
  FRACTION_PERCENTAGES,
  KEY_SQUARE_ROOTS,
  loadCustomFormulas,
  POWERS_QUICK_TABLE,
  PYTHAGOREAN_TRIPLETS,
  saveCustomFormulas,
  SQUARES_1_TO_50,
  type CustomFormulaMap,
  type FormulaItem,
} from '../data/calculationBoosterData';

type BoosterSection = 'tables' | 'squares' | 'cubes' | 'triplets' | 'fractions' | 'formulas';

interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface CalculationBoosterPanelProps {
  lang: Language;
  userProfile?: UserProfile | null;
  onSaveAiNote: (data: { title: string; content: string; subject: SubjectId }) => string;
}

export function CalculationBoosterPanel({
  lang,
  userProfile,
  onSaveAiNote,
}: CalculationBoosterPanelProps) {
  const t = UI_TEXT[lang];
  const [section, setSection] = useState<BoosterSection>('tables');
  const [searchQuery, setSearchQuery] = useState('');
  const [selfTestMode, setSelfTestMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Tables state (1-30 selector + custom number up to 100)
  const [selectedTableNum, setSelectedTableNum] = useState<number>(17);
  const [customTableDraft, setCustomTableDraft] = useState<string>('');

  // Chapterwise Formulas state
  const [activeChapterId, setActiveChapterId] = useState<string>(CHAPTERWISE_FORMULAS[0].id);
  const [customFormulas, setCustomFormulas] = useState<CustomFormulaMap>(loadCustomFormulas);
  const [addFormulaOpen, setAddFormulaOpen] = useState(false);
  const [newFormulaName, setNewFormulaName] = useState('');
  const [newFormulaBody, setNewFormulaBody] = useState('');
  const [newFormulaNote, setNewFormulaNote] = useState('');

  // Inline AI Calculation & Formula Coach state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savedNoteIds, setSavedNoteIds] = useState<Record<string, boolean>>({});
  const aiAnchorRef = useRef<HTMLDivElement | null>(null);
  const aiScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveCustomFormulas(customFormulas);
  }, [customFormulas]);

  useEffect(() => {
    setRevealedIds({});
  }, [section, selfTestMode, selectedTableNum]);

  useEffect(() => {
    if (aiScrollRef.current) {
      aiScrollRef.current.scrollTop = aiScrollRef.current.scrollHeight;
    }
  }, [aiMessages, aiLoading]);

  const toggleReveal = (key: string) => {
    if (!selfTestMode) return;
    setRevealedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeChapter = useMemo(
    () => CHAPTERWISE_FORMULAS.find((c) => c.id === activeChapterId) || CHAPTERWISE_FORMULAS[0],
    [activeChapterId]
  );

  const mergedActiveChapterFormulas = useMemo(() => {
    const customList = customFormulas[activeChapter.id] || [];
    const q = searchQuery.trim().toLowerCase();
    const combined = [...customList, ...activeChapter.formulas];
    if (!q) return combined;
    return combined.filter(
      (f) =>
        f.nameHi.toLowerCase().includes(q) ||
        f.nameEn.toLowerCase().includes(q) ||
        f.latex.toLowerCase().includes(q) ||
        (f.noteHi || '').toLowerCase().includes(q) ||
        (f.noteEn || '').toLowerCase().includes(q)
    );
  }, [activeChapter, customFormulas, searchQuery]);

  const filteredSquares = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return SQUARES_1_TO_50;
    return SQUARES_1_TO_50.filter(
      (item) => String(item.n).includes(q) || String(item.value).includes(q)
    );
  }, [searchQuery]);

  const filteredCubes = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return CUBES_1_TO_30;
    return CUBES_1_TO_30.filter(
      (item) => String(item.n).includes(q) || String(item.value).includes(q)
    );
  }, [searchQuery]);

  const filteredTriplets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PYTHAGOREAN_TRIPLETS;
    return PYTHAGOREAN_TRIPLETS.filter(
      (tr) =>
        `${tr.a},${tr.b},${tr.c}`.includes(q) ||
        String(tr.a).includes(q) ||
        String(tr.b).includes(q) ||
        String(tr.c).includes(q) ||
        tr.scaledExample.includes(q)
    );
  }, [searchQuery]);

  const filteredFractions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return FRACTION_PERCENTAGES;
    return FRACTION_PERCENTAGES.filter(
      (item) =>
        item.fraction.includes(q) ||
        item.percent.toLowerCase().includes(q) ||
        item.decimal.includes(q)
    );
  }, [searchQuery]);

  const buildCurrentContextSummary = (): { title: string; content: string } => {
    if (section === 'formulas') {
      const formulasText = mergedActiveChapterFormulas
        .map((f) => `- ${lang === 'hi' ? f.nameHi : f.nameEn}: ${f.latex}`)
        .join('\n');
      return {
        title: `Calculation Booster — ${lang === 'hi' ? activeChapter.titleHi : activeChapter.titleEn}`,
        content: formulasText,
      };
    }
    if (section === 'tables') {
      return {
        title: `Multiplication Table of ${selectedTableNum} (1–30 Reference)`,
        content: Array.from(
          { length: 10 },
          (_, i) => `${selectedTableNum} × ${i + 1} = ${selectedTableNum * (i + 1)}`
        ).join('\n'),
      };
    }
    if (section === 'squares') {
      return {
        title: 'Squares 1–50 & Square Roots Speed Calculation',
        content: 'Squares from 1² = 1 up to 50² = 2500, plus mental square tricks (ending in 5, base 50, base 100) and √2..√11.',
      };
    }
    if (section === 'cubes') {
      return {
        title: 'Cubes 1–30 & Mental Cube Root Unit-Digit Trick',
        content: 'Cubes from 1³ = 1 up to 30³ = 27000, plus mental cube-root estimation using last digit mapping.',
      };
    }
    if (section === 'triplets') {
      return {
        title: 'Pythagorean Triplets for Competitive Exams',
        content: PYTHAGOREAN_TRIPLETS.map((tr) => `(${tr.a}, ${tr.b}, ${tr.c})`).join(', '),
      };
    }
    return {
      title: 'Fraction to Percentage & Powers Booster',
      content: FRACTION_PERCENTAGES.map((f) => `${f.fraction} = ${f.percent}`).join(', '),
    };
  };

  const askCalculationAi = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || aiLoading) return;

    setAiOpen(true);
    setAiError(null);
    const userMsg: AiChatMessage = {
      id: createId('cb_u'),
      role: 'user',
      text: trimmed,
    };
    const assistantId = createId('cb_a');
    setAiMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', text: '' }]);
    setAiInput('');
    setAiLoading(true);

    window.setTimeout(() => {
      aiAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);

    try {
      const ctx = buildCurrentContextSummary();
      const historyPayload = aiMessages.slice(-6).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const res = await fetch('/api/note-ai-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          question: trimmed,
          noteTitle: ctx.title,
          noteContent: ctx.content,
          subject: 'Mathematics — Calculation Booster & Formulas',
          language: lang,
          detailLevel: 'concise',
          studentName: userProfile?.name,
          targetExam: userProfile?.targetExam,
          history: historyPayload,
          stream: true,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'AI request failed');
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const clean = line.trim();
            if (!clean.startsWith('data:')) continue;
            const jsonStr = clean.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const evt = JSON.parse(jsonStr) as {
                delta?: string;
                error?: string;
                done?: boolean;
              };
              if (evt.error) throw new Error(evt.error);
              if (evt.delta) {
                fullText += evt.delta;
                setAiMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, text: fullText } : m))
                );
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                throw parseErr;
              }
            }
          }
        }
      } else {
        const data = (await res.json()) as { answer?: string; error?: string };
        if (data.error) throw new Error(data.error);
        setAiMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: data.answer || '' } : m))
        );
      }
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : lang === 'hi'
            ? 'AI से उत्तर लाने में समस्या आई। कृपया फिर से प्रयास करें।'
            : 'Could not get an answer from AI. Please try again.'
      );
      setAiMessages((prev) => prev.filter((m) => m.id !== assistantId || m.text.length > 0));
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveCustomFormula = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = newFormulaName.trim();
    const cleanedBody = newFormulaBody.trim();
    if (!cleanedName || !cleanedBody) return;

    const item: FormulaItem = {
      id: createId('cf'),
      nameHi: cleanedName,
      nameEn: cleanedName,
      latex: cleanedBody,
      noteHi: newFormulaNote.trim() || undefined,
      noteEn: newFormulaNote.trim() || undefined,
      isCustom: true,
    };

    setCustomFormulas((prev) => ({
      ...prev,
      [activeChapter.id]: [item, ...(prev[activeChapter.id] || [])],
    }));
    setNewFormulaName('');
    setNewFormulaBody('');
    setNewFormulaNote('');
    setAddFormulaOpen(false);
  };

  const handleDeleteCustomFormula = (chapterId: string, formulaId: string) => {
    setCustomFormulas((prev) => ({
      ...prev,
      [chapterId]: (prev[chapterId] || []).filter((f) => f.id !== formulaId),
    }));
  };

  const handleSaveChapterToNotes = () => {
    const title = lang === 'hi' ? activeChapter.titleHi : activeChapter.titleEn;
    const body = mergedActiveChapterFormulas
      .map(
        (f) =>
          `### ${lang === 'hi' ? f.nameHi : f.nameEn}\n${f.latex}${
            f.noteHi || f.noteEn ? `\n*${lang === 'hi' ? f.noteHi || f.noteEn : f.noteEn || f.noteHi}*` : ''
          }`
      )
      .join('\n\n');
    onSaveAiNote({
      title: `${lang === 'hi' ? 'सूत्र शीट:' : 'Formula Sheet:'} ${title}`,
      content: body,
      subject: 'math',
    });
    setSavedNoteIds((prev) => ({ ...prev, [`chapter_${activeChapter.id}`]: true }));
  };

  const sectionTabs: Array<{ id: BoosterSection; label: string }> = [
    { id: 'tables', label: t.boosterTabTables },
    { id: 'squares', label: t.boosterTabSquares },
    { id: 'cubes', label: t.boosterTabCubes },
    { id: 'triplets', label: t.boosterTabTriplets },
    { id: 'fractions', label: t.boosterTabFractions },
    { id: 'formulas', label: t.boosterTabFormulas },
  ];

  const aiQuickPrompts = useMemo(() => {
    if (section === 'tables') {
      return lang === 'hi'
        ? [
            `${selectedTableNum} के पहाड़े और तेज़ गुणा करने की शॉर्टकट ट्रिक बताओ`,
            '2-अंकीय गुणा (जैसे 78 × 84) सेकंडों में करने की वैदिक ट्रिक समझाओ',
            'मुझसे 5 तेज़ कैलकुलेशन क्विज़ सवाल पूछो',
          ]
        : [
            `Give fast multiplication shortcuts for the table of ${selectedTableNum}`,
            'Teach Vedic shortcut for multiplying two 2-digit numbers like 78 × 84',
            'Give me a 5-question rapid mental math drill',
          ];
    }
    if (section === 'squares') {
      return lang === 'hi'
        ? [
            '50 और 100 के पास की संख्याओं का वर्ग (Square) निकालने की शॉर्टकट ट्रिक बताओ',
            'बिना पेन के किसी भी संख्या का वर्गमूल (Square Root) कैसे निकालें?',
            'वर्ग (1–50) पर आधारित 5 तेज़ अभ्यास सवाल दो',
          ]
        : [
            'Teach shortcuts for squaring numbers near 50 and 100',
            'How to estimate square roots mentally in 5 seconds?',
            'Give 5 speed-practice questions on squares 1–50',
          ];
    }
    if (section === 'cubes') {
      return lang === 'hi'
        ? [
            'इकाई अंक ट्रिक से घनमूल (Cube Root) 3 सेकंड में निकालने के 3 उदाहरण दो',
            'दो-अंकीय संख्या का घन (Cube) निकालने की आसान ट्रिक बताओ',
            'घन (1–30) पर 5 त्वरित सवाल पूछो',
          ]
        : [
            'Show 3 examples of finding cube roots in 3 seconds using unit digits',
            'Easy mental shortcut to cube 2-digit numbers',
            'Quiz me with 5 rapid questions on cubes 1–30',
          ];
    }
    if (section === 'triplets') {
      return lang === 'hi'
        ? [
            'पाइथागोरस त्रिक बनाने का विषम और सम संख्या नियम उदाहरण सहित समझाओ',
            'त्रिकोणमिति में त्रिक (Triplets) से 5 सेकंड में सवाल कैसे हल करें?',
            'त्रिक पर आधारित 4 परीक्षा-स्तरीय सवाल हल सहित दो',
          ]
        : [
            'Explain odd & even number rules to generate Pythagorean triplets',
            'How to solve Trigonometry questions in 5 seconds using triplets?',
            'Give 4 exam-style problems solved using triplets',
          ];
    }
    if (section === 'fractions') {
      return lang === 'hi'
        ? [
            'भिन्न-प्रतिशत तालिका से प्रतिशत के कठिन सवाल तेज़ी से कैसे हल करें?',
            '37.5%, 16.67%, 14.28% और 83.33% के शॉर्टकट उदाहरण समझाओ',
          ]
        : [
            'Show how to solve tricky percentage problems fast using fraction equivalents',
            'Give worked exam examples using 37.5%, 16.67%, 14.28%, and 83.33%',
          ];
    }
    const chName = lang === 'hi' ? activeChapter.shortHi : activeChapter.shortEn;
    return lang === 'hi'
      ? [
          `${chName} के सभी महत्वपूर्ण सूत्रों पर 3 परीक्षा उदाहरण हल करके दिखाओ`,
          `${chName} में सबसे ज़्यादा होने वाली गलतियाँ और तेज़ शॉर्टकट ट्रिक्स बताओ`,
          `${chName} का 5 प्रश्नों का मिनी टेस्ट लो`,
        ]
      : [
          `Show 3 solved exam examples applying key formulas from ${chName}`,
          `Share top exam shortcuts and common traps in ${chName}`,
          `Give me a 5-question quick practice quiz on ${chName}`,
        ];
  }, [section, selectedTableNum, activeChapter, lang]);

  return (
    <div className="space-y-6">
      {/* Top Booster Header & Controls */}
      <section className="overflow-hidden rounded-xl border border-indigo-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-4 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-blue-50/45 to-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              <Calculator className="h-5 w-5 shrink-0 text-indigo-700" />
              <span>{t.boosterTitle}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">{t.boosterSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {section !== 'formulas' && (
              <button
                type="button"
                onClick={() => setSelfTestMode((prev) => !prev)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  selfTestMode
                    ? 'border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {selfTestMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {selfTestMode ? t.boosterShowAnswersBtn : t.boosterHideAnswersBtn}
              </button>
            )}

            <button
              type="button"
              onClick={() => setAiOpen((prev) => !prev)}
              aria-expanded={aiOpen}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                aiOpen
                  ? 'bg-violet-800 text-white hover:bg-violet-900'
                  : 'bg-violet-600 text-white hover:bg-violet-700'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t.boosterAskAiBtn}
            </button>
          </div>
        </div>

        {/* Sub-Tabs + Search Bar */}
        <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
            {sectionTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSection(tab.id);
                  setSearchQuery('');
                }}
                className={`relative z-10 min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  section === tab.id
                    ? 'text-indigo-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {section === tab.id && (
                  <motion.span
                    layoutId="boosterSectionActivePill"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                    className="pointer-events-none absolute inset-0 -z-10 rounded-md bg-white shadow-xs"
                  />
                )}
                {tab.label}
              </button>
            ))}
          </div>

          {section !== 'tables' && (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'hi' ? 'संख्या या सूत्र खोजें...' : 'Search number or formula...'}
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none sm:text-sm"
              />
            </div>
          )}
        </div>
      </section>

      {/* Inline AI Calculation & Formula Coach Drawer */}
      <AnimatePresence>
        {aiOpen && (
          <motion.section
            key="booster-ai-drawer"
            ref={aiAnchorRef}
            initial={{ opacity: 0, y: -10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-label={t.boosterAiTitle}
            className="overflow-hidden rounded-xl border border-violet-200/90 bg-white shadow-xs"
          >
          <div className="flex items-center justify-between gap-3 border-b border-violet-100 bg-gradient-to-r from-violet-50/90 via-indigo-50/50 to-white px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-700 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-slate-900">{t.boosterAiTitle}</h3>
                <p className="truncate text-xs text-slate-600">
                  {lang === 'hi'
                    ? 'तेज़ वैदिक ट्रिक्स, फ़ॉर्मूला उदाहरण और रफ़्तार अभ्यास क्विज़'
                    : 'Fast Vedic shortcuts, worked formula examples & speed quizzes'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {aiMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAiMessages([])}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  {t.noteAiClearChatBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => setAiOpen(false)}
                aria-label={t.closeCameraBtn}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-4 p-5">
            {/* Quick AI Prompt Chips */}
            <div className="flex flex-wrap gap-2">
              {aiQuickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={aiLoading}
                  onClick={() => askCalculationAi(prompt)}
                  className="rounded-lg border border-violet-200 bg-violet-50/60 px-3 py-1.5 text-left text-xs font-medium text-violet-900 transition-colors hover:bg-violet-100 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Chat History */}
            {aiMessages.length > 0 && (
              <div
                ref={aiScrollRef}
                className="max-h-96 space-y-3 overflow-y-auto rounded-lg border border-slate-200/80 bg-slate-50/60 p-4"
              >
                {aiMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg p-3.5 text-sm ${
                      msg.role === 'user'
                        ? 'ml-auto max-w-[85%] bg-indigo-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-xs font-medium sm:text-sm">{msg.text}</p>
                    ) : (
                      <div>
                        {msg.text ? (
                          <div className="prose prose-sm max-w-none prose-slate dark:prose-invert">
                            <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                              {msg.text}
                            </ReactMarkdown>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
                            {t.solvingText}
                          </span>
                        )}
                        {msg.text && !aiLoading && (
                          <div className="mt-3 flex justify-end border-t border-slate-100 pt-2">
                            <button
                              type="button"
                              disabled={Boolean(savedNoteIds[msg.id])}
                              onClick={() => {
                                onSaveAiNote({
                                  title: `${lang === 'hi' ? 'कैलकुलेशन ट्रिक:' : 'Calculation Trick:'} ${
                                    lang === 'hi' ? activeChapter.shortHi : activeChapter.shortEn
                                  }`,
                                  content: msg.text,
                                  subject: 'math',
                                });
                                setSavedNoteIds((prev) => ({ ...prev, [msg.id]: true }));
                              }}
                              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                            >
                              {savedNoteIds[msg.id] ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  {t.noteAiSavedNewNoteBtn}
                                </>
                              ) : (
                                <>
                                  <BookMarked className="h-3.5 w-3.5" />
                                  {t.boosterSaveToNotesBtn}
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {aiError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {aiError}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askCalculationAi(aiInput);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={aiInput}
                disabled={aiLoading}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder={t.boosterAiPlaceholder}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/15 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={aiLoading || !aiInput.trim()}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-800 disabled:opacity-50 whitespace-nowrap sm:text-sm"
              >
                {aiLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {t.sendQuestionBtn}
              </button>
            </form>
          </div>
        </motion.section>
        )}
      </AnimatePresence>

      {/* Animated Booster Section Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={section}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
      {/* ==================== SECTION 1: TABLES (1–30 + Custom up to 100) ==================== */}
      {section === 'tables' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Number Picker Grid 1–30 */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === 'hi' ? 'पहाड़ा चुनें (1 से 30)' : 'Select Table (1 to 30)'}
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(customTableDraft);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
                    setSelectedTableNum(Math.round(parsed));
                    setCustomTableDraft('');
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={customTableDraft}
                  onChange={(e) => setCustomTableDraft(e.target.value)}
                  placeholder="1–100"
                  aria-label="Custom table number"
                  className="font-mono-num w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-md bg-indigo-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-800"
                >
                  {lang === 'hi' ? 'देखें' : 'Go'}
                </button>
              </form>
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6">
              {Array.from({ length: 30 }, (_, i) => i + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSelectedTableNum(num)}
                  className={`font-mono-num min-h-[40px] rounded-lg border text-sm font-semibold transition-colors ${
                    selectedTableNum === num
                      ? 'border-indigo-700 bg-indigo-700 text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          {/* Active Table Card (×1 to ×10 + ×11 to ×20) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {lang === 'hi'
                    ? `${selectedTableNum} का पहाड़ा (Table of ${selectedTableNum})`
                    : `Multiplication Table of ${selectedTableNum}`}
                </h3>
                {selfTestMode && (
                  <p className="mt-0.5 text-xs text-amber-700">
                    {lang === 'hi'
                      ? 'टेस्ट मोड चालू है — उत्तर देखने के लिए किसी भी पंक्ति पर क्लिक करें'
                      : 'Self-test active — tap any row to reveal the product'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  askCalculationAi(
                    lang === 'hi'
                      ? `${selectedTableNum} के पहाड़े को जल्दी याद रखने और तेज़ गुणा करने की ट्रिक बताओ`
                      : `Give quick memory and multiplication tricks for the table of ${selectedTableNum}`
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t.askAiBtn}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Array.from({ length: 10 }, (_, idx) => {
                const mult = idx + 1;
                const key = `tbl_${selectedTableNum}_${mult}`;
                const hidden = selfTestMode && !revealedIds[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleReveal(key)}
                    className={`font-mono-num flex min-h-[46px] items-center justify-between rounded-lg border px-4 py-2.5 text-sm transition-colors ${
                      hidden
                        ? 'cursor-pointer border-amber-200 bg-amber-50/50 hover:bg-amber-50'
                        : 'border-slate-200/80 bg-slate-50/60'
                    }`}
                  >
                    <span className="font-medium text-slate-700">
                      {selectedTableNum} × {mult}
                    </span>
                    <span
                      className={`text-base font-bold ${
                        hidden ? 'text-amber-700' : 'text-indigo-800'
                      }`}
                    >
                      {hidden ? '?' : selectedTableNum * mult}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION 2: SQUARES (1–50) & ROOTS ==================== */}
      {section === 'squares' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === 'hi' ? 'वर्ग तालिका (Squares 1² से 50²)' : 'Squares Table (1² to 50²)'}
              </h3>
              <span className="text-xs text-slate-500">
                {lang === 'hi'
                  ? 'शॉर्टकट: अंत में 5 वाली संख्या (n5)² = n(n+1) | 25'
                  : 'Shortcut: Ending in 5 → (n5)² = n(n+1) | 25'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-5">
              {filteredSquares.map((item) => {
                const key = `sq_${item.n}`;
                const hidden = selfTestMode && !revealedIds[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleReveal(key)}
                    className={`font-mono-num flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                      hidden
                        ? 'cursor-pointer border-amber-200 bg-amber-50/50 hover:bg-amber-50'
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-blue-300'
                    }`}
                  >
                    <span className="font-medium text-slate-600">{item.n}²</span>
                    <span className={`font-bold ${hidden ? 'text-amber-700' : 'text-blue-800'}`}>
                      {hidden ? '?' : item.value}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Standard Square Roots Reference */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'hi' ? 'महत्वपूर्ण वर्गमूल मान (Key Square Roots)' : 'Essential Square Root Values'}
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {KEY_SQUARE_ROOTS.map((r) => (
                <div
                  key={r.expr}
                  className="font-mono-num flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-semibold text-slate-700">{r.expr}</span>
                  <span className="font-bold text-emerald-700">{r.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION 3: CUBES (1–30) & UNIT DIGIT TRICK ==================== */}
      {section === 'cubes' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === 'hi' ? 'घन तालिका (Cubes 1³ से 30³)' : 'Cubes Table (1³ to 30³)'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  askCalculationAi(
                    lang === 'hi'
                      ? 'बड़ी संख्याओं का घनमूल (Cube Root) 3 सेकंड में निकालने की इकाई अंक ट्रिक उदाहरण के साथ समझाओ'
                      : 'Explain how to find cube roots of 6-digit numbers in 3 seconds using unit digits with examples'
                  )
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {lang === 'hi' ? 'घनमूल ट्रिक (AI)' : 'Cube Root Trick (AI)'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
              {filteredCubes.map((item) => {
                const key = `cb_${item.n}`;
                const hidden = selfTestMode && !revealedIds[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleReveal(key)}
                    className={`font-mono-num flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                      hidden
                        ? 'cursor-pointer border-amber-200 bg-amber-50/50 hover:bg-amber-50'
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-teal-300'
                    }`}
                  >
                    <span className="font-medium text-slate-600">{item.n}³</span>
                    <span className={`font-bold ${hidden ? 'text-amber-700' : 'text-teal-800'}`}>
                      {hidden ? '?' : item.value.toLocaleString('en-IN')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cube Unit Digit Mapping */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'hi'
                ? 'घनमूल शॉर्टकट — इकाई अंक चार्ट (2↔8 और 3↔7 बदलते हैं)'
                : 'Mental Cube Root Unit-Digit Chart (Only 2↔8 and 3↔7 swap)'}
            </h3>
            <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
              {CUBE_UNIT_DIGIT_TRICK.map((item) => (
                <div
                  key={item.digit}
                  className="font-mono-num flex flex-col items-center rounded-lg border border-slate-200 bg-slate-50/70 py-2 text-xs"
                >
                  <span className="text-slate-500">{item.digit}³</span>
                  <span className="mt-1 text-sm font-bold text-indigo-800">{item.cubeUnit}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION 4: PYTHAGOREAN TRIPLETS ==================== */}
      {section === 'triplets' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 px-5 py-4 text-xs leading-relaxed text-indigo-950 sm:text-sm">
            <strong>{lang === 'hi' ? 'त्रिक पहचान नियम:' : 'Triplet Generation Rule:'}</strong>{' '}
            {lang === 'hi'
              ? 'विषम संख्या n के लिए: (n, (n²−1)/2, (n²+1)/2) · सम संख्या n के लिए: (n, (n/2)²−1, (n/2)²+1) · किसी भी त्रिक को k से गुणा या भाग करने पर नया त्रिक बनता है।'
              : 'For odd n: (n, (n²−1)/2, (n²+1)/2) · For even n: (n, (n/2)²−1, (n/2)²+1) · Multiplying or dividing any triplet by a constant k gives a valid triplet.'}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTriplets.map((tr) => {
              const key = `tr_${tr.a}_${tr.b}_${tr.c}`;
              const hidden = selfTestMode && !revealedIds[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleReveal(key)}
                  className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                    hidden
                      ? 'cursor-pointer border-amber-200 bg-amber-50/50 hover:bg-amber-50'
                      : 'border-slate-200 bg-white hover:border-indigo-300'
                  }`}
                >
                  <div className="font-mono-num flex w-full items-center justify-between text-base font-bold text-slate-900">
                    <span>
                      ({tr.a}, {tr.b},{' '}
                      <span className={hidden ? 'text-amber-700' : 'text-indigo-700'}>
                        {hidden ? '?' : tr.c}
                      </span>
                      )
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      {tr.a}² + {tr.b}² = {hidden ? '?' : `${tr.c}²`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {lang === 'hi' ? tr.examNoteHi : tr.examNoteEn}
                  </p>
                  <p className="font-mono-num mt-1 text-[11px] text-slate-500">
                    {lang === 'hi' ? 'गुणज:' : 'Multiples:'} {tr.scaledExample}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== SECTION 5: FRACTIONS & POWERS ==================== */}
      {section === 'fractions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
            <h3 className="mb-3.5 text-sm font-semibold text-slate-900">
              {lang === 'hi'
                ? 'महत्वपूर्ण भिन्न ↔ प्रतिशत तालिका (Fraction to Percentage)'
                : 'High-Yield Fraction ↔ Percentage Equivalents'}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {filteredFractions.map((item) => {
                const key = `fr_${item.fraction}`;
                const hidden = selfTestMode && !revealedIds[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleReveal(key)}
                    className={`font-mono-num flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm ${
                      hidden
                        ? 'cursor-pointer border-amber-200 bg-amber-50/50 hover:bg-amber-50'
                        : 'border-slate-200/80 bg-slate-50/50'
                    }`}
                  >
                    <span className="font-bold text-slate-800">{item.fraction}</span>
                    <span className={`font-semibold ${hidden ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {hidden ? '?%' : item.percent}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
            <h3 className="mb-3.5 text-sm font-semibold text-slate-900">
              {lang === 'hi' ? 'महत्वपूर्ण घात (Powers of 2, 3, 5)' : 'Key Powers of 2, 3 & 5'}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {POWERS_QUICK_TABLE.map((p) => (
                <div
                  key={`${p.base}_${p.exp}`}
                  className="font-mono-num flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2 text-xs sm:text-sm"
                >
                  <span className="font-medium text-slate-600">
                    {p.base}
                    <sup>{p.exp}</sup>
                  </span>
                  <span className="font-bold text-indigo-800">{p.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SECTION 6: CHAPTERWISE FORMULAS ==================== */}
      {section === 'formulas' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Chapter List Sidebar (4 cols on desktop, horizontal scroll on mobile) */}
          <div className="lg:col-span-4">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 bg-slate-50/75 px-4 py-3">
                <h3 className="text-xs font-semibold text-slate-700">
                  {lang === 'hi' ? 'अध्याय चुनें (10 अध्याय)' : 'Select Chapter (10 Chapters)'}
                </h3>
              </div>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto p-2 lg:flex-col lg:overflow-x-visible">
                {CHAPTERWISE_FORMULAS.map((chapter) => {
                  const isActive = chapter.id === activeChapter.id;
                  const count =
                    chapter.formulas.length + (customFormulas[chapter.id]?.length || 0);
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => setActiveChapterId(chapter.id)}
                      className={`flex min-h-[40px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 lg:whitespace-normal ${
                        isActive
                          ? 'bg-indigo-700 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate lg:whitespace-normal">
                        {lang === 'hi' ? chapter.titleHi : chapter.titleEn}
                      </span>
                      <span
                        className={`font-mono-num shrink-0 text-[11px] ${
                          isActive ? 'text-indigo-200' : 'text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Active Chapter Formula Sheet (8 cols) */}
          <div className="space-y-4 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-indigo-50/75 via-blue-50/35 to-white px-5 py-4">
                <h3 className="text-base font-bold text-slate-900">
                  {lang === 'hi' ? activeChapter.titleHi : activeChapter.titleEn}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAddFormulaOpen((prev) => !prev)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5 text-indigo-600" />
                    {t.boosterAddFormulaBtn}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(savedNoteIds[`chapter_${activeChapter.id}`])}
                    onClick={handleSaveChapterToNotes}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
                  >
                    {savedNoteIds[`chapter_${activeChapter.id}`] ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        {t.noteAiSavedNewNoteBtn}
                      </>
                    ) : (
                      <>
                        <BookMarked className="h-3.5 w-3.5" />
                        {t.boosterSaveToNotesBtn}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askCalculationAi(
                        lang === 'hi'
                          ? `"${activeChapter.titleHi}" के मुख्य सूत्रों को सरल उदाहरणों और शॉर्टकट ट्रिक्स के साथ समझाओ।`
                          : `Explain the key formulas in "${activeChapter.titleEn}" with worked exam examples and shortcuts.`
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t.askAiBtn}
                  </button>
                </div>
              </div>

              {/* Add Custom Formula Inline Form */}
              {addFormulaOpen && (
                <form
                  onSubmit={handleSaveCustomFormula}
                  className="space-y-3 border-b border-indigo-100 bg-indigo-50/40 p-5"
                >
                  <p className="text-xs font-semibold text-indigo-900">
                    {t.boosterCustomFormulaTitle}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={newFormulaName}
                      onChange={(e) => setNewFormulaName(e.target.value)}
                      placeholder={lang === 'hi' ? 'सूत्र का नाम (जैसे: शंकु का छिन्नक)' : 'Formula name (e.g. Frustum Volume)'}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none sm:text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={newFormulaBody}
                      onChange={(e) => setNewFormulaBody(e.target.value)}
                      placeholder={lang === 'hi' ? 'सूत्र लिखें (जैसे: V = 1/3 πh(R²+r²+Rr))' : 'Formula (supports LaTeX $...$ or plain text)'}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none sm:text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={newFormulaNote}
                      onChange={(e) => setNewFormulaNote(e.target.value)}
                      placeholder={lang === 'hi' ? 'शॉर्टकट नोट (वैकल्पिक)' : 'Shortcut tip (optional)'}
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAddFormulaOpen(false)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        {t.cancelBtn}
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
                      >
                        {t.saveBtn}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Formula Cards List */}
              <ul className="divide-y divide-slate-100">
                {mergedActiveChapterFormulas.map((formula) => (
                  <li key={formula.id} className="p-5 transition-colors hover:bg-slate-50/50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-700 sm:text-sm">
                          {lang === 'hi' ? formula.nameHi : formula.nameEn}
                          {formula.isCustom && (
                            <span className="ml-2 text-[11px] font-medium text-indigo-600">
                              · {lang === 'hi' ? 'मेरा सूत्र' : 'Custom'}
                            </span>
                          )}
                        </p>
                        <div className="mt-2 overflow-x-auto text-sm text-slate-900 sm:text-base">
                          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                            {formula.latex}
                          </ReactMarkdown>
                        </div>
                        {(formula.noteHi || formula.noteEn) && (
                          <p className="mt-1.5 text-xs text-slate-500">
                            {lang === 'hi'
                              ? formula.noteHi || formula.noteEn
                              : formula.noteEn || formula.noteHi}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            askCalculationAi(
                              lang === 'hi'
                                ? `इस सूत्र को एक आसान परीक्षा उदाहरण से समझाओ और इसका शॉर्टकट बताओ: ${formula.nameHi} (${formula.latex})`
                                : `Explain this formula with a worked exam example and shortcut: ${formula.nameEn} (${formula.latex})`
                            )
                          }
                          title={t.askAiBtn}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-violet-200 bg-violet-50/80 px-2.5 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100 whitespace-nowrap"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>AI</span>
                        </button>
                        {formula.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomFormula(activeChapter.id, formula.id)}
                            aria-label={t.deleteBtn}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
