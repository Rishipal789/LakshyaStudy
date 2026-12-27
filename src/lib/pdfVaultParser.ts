import * as pdfjsLib from 'pdfjs-dist';
import type {
  MockExamId,
  MockQuestion,
  MockSubjectId,
  MockYear,
  VaultShiftSummary,
} from '../data/sscMockTypes';

// Configure pdf.js worker cleanly for Vite bundling
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const PUA_MAP: Record<string, string> = {
  '\uE072': '1',
  '\uE073': '2',
  '\uE074': '3',
  '\uE075': '4',
  '\uE076': '5',
  '\uE081': '(',
  '\uE082': ')',
  '\uE083': '[',
  '\uE084': ']',
  '\uE087': '@',
  '\uE088': '-',
  '\uE089': '–',
  '\uE08B': '',
  '\uE092': ':',
  '\uE094': '.',
  '\uE097': '<',
  '\uE098': '>',
  '\uE09B': '=',
  '\uE09D': '+',
  '\uE09F': '×',
  '\uE0A4': '÷',
  '\uE1D7': '→',
};

function cleanPua(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    out += PUA_MAP[ch] !== undefined ? PUA_MAP[ch] : ch;
  }
  return out;
}

function cleanHindi(str: string): string {
  return str
    .replace(/\u0000([\u0915-\u0939])/g, '$1\u093F')
    .replace(/\u0000/g, '')
    .replace(/\s+([,.;:?।])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function cleanEnglish(str: string): string {
  return cleanPua(str)
    .replace(/\u0000/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+([,.;:?!)])/g, '$1')
    .replace(/(\()\s+/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function hasDevanagari(str: string): boolean {
  return /[\u0900-\u097F]/.test(str);
}

function normKey(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u0900-\u097F]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function subjectFromOffset(localQNum: number, exam: MockExamId): MockSubjectId {
  if (exam === 'CPO') {
    if (localQNum <= 50) return 'reasoning';
    if (localQNum <= 100) return 'gk';
    if (localQNum <= 150) return 'maths';
    return 'english';
  }
  if (exam === 'MTS') {
    if (localQNum <= 20) return 'maths';
    if (localQNum <= 40) return 'reasoning';
    if (localQNum <= 65) return 'gk';
    return 'english';
  }
  // CGL / CHSL 100Q pattern
  if (localQNum <= 25) return 'reasoning';
  if (localQNum <= 50) return 'gk';
  if (localQNum <= 75) return 'maths';
  return 'english';
}

function subjectFromHeader(line: string): MockSubjectId | null {
  const l = line.toLowerCase();
  if (l.includes('general intelligence') || (l.includes('reasoning') && /q\s*\d+/i.test(l))) return 'reasoning';
  if (l.includes('general awareness') && /q\s*\d+/i.test(l)) return 'gk';
  if (l.includes('quantitative aptitude') && /q\s*\d+/i.test(l)) return 'maths';
  if (l.includes('english comprehension') && /q\s*\d+/i.test(l)) return 'english';
  return null;
}

function isFooterLine(text: string, y: number): boolean {
  if (y < 28) return true;
  if (/Join on Telegram|@mathsbygaganpratap|Download App\s*Selection Way|Watch on YouTube|GaganPratapMaths|Page\s+\d+\s*\/\s*\d+/i.test(text)) {
    return true;
  }
  if (/S\s*E\s*L\s*E\s*C\s*T\s*I\s*O\s*N\s*W\s*A\s*Y/i.test(text)) return true;
  return false;
}

function classifyChapter(subject: MockSubjectId, text: string): string {
  const t = text.toLowerCase();
  if (subject === 'maths') {
    if (/(sin|cos|tan|cot|sec|cosec|trigono|angle of elevation|depression)/.test(t)) return 'Trigonometry';
    if (/(circle|chord|tangent|triangle|quadrilateral|polygon|parallelogram|trapezium|rhombus|centroid|incentre|circumcentre|secant|arc\b)/.test(t)) return 'Geometry';
    if (/(cylinder|cone|sphere|hemisphere|cuboid|cube|prism|pyramid|volume|surface area|perimeter|area of|circumference|mensuration)/.test(t)) return 'Mensuration';
    if (/(percentage|%|percent|population|election|marks.*scored|failed by)/.test(t)) return 'Percentage';
    if (/(profit|loss|discount|marked price|cost price|selling price|shopkeeper)/.test(t)) return 'Profit & Loss';
    if (/(simple interest|compound interest|per annum|principal|installment)/.test(t)) return 'SI & CI';
    if (/(ratio|proportion|third proportional|mean proportional|fourth proportional)/.test(t)) return 'Ratio & Proportion';
    if (/(average|mean weight|mean age|mean marks)/.test(t)) return 'Average';
    if (/(time and work|days to complete|together.*work|efficiency|pipes?|cistern|tank.*fill)/.test(t)) return 'Time & Work';
    if (/(speed|km\/h|m\/s|train|boat|stream|downstream|upstream|distance.*time|race)/.test(t)) return 'Time, Speed & Distance';
    if (/(mixture|alligation|milk and water|alloy|concentration)/.test(t)) return 'Mixture & Alligation';
    if (/(hcf|lcm|divisible|remainder|unit digit|prime|factor|natural number|integer)/.test(t)) return 'Number System';
    if (/(pie chart|bar graph|histogram|line graph|frequency|table.*shows|data interpretation|distribution of)/.test(t)) return 'Data Interpretation';
    if (/(algebra|x\s*\+\s*1\/x|polynomial|quadratic|equation|find the value of|roots|identity)/.test(t)) return 'Algebra';
    if (/(simplify|simplification|√|sqrt|surd|indices|exponent|bodmas)/.test(t)) return 'Simplification';
    return 'Arithmetic & Misc';
  }
  if (subject === 'reasoning') {
    if (/(mirror image|water image|embedded|paper.*fold|unfold|rotate|figure series|missing figure|figure matrix|dice|cube.*opposite|counting.*triangle|count.*square)/.test(t)) return 'Non-Verbal & Spatial';
    if (/(statement|conclusion|syllogism|some .* are |all .* are |no .* is )/.test(t)) return 'Syllogism';
    if (/(blood relation|brother|sister|father|mother|uncle|daughter|husband|wife|maternal|paternal)/.test(t)) return 'Blood Relations';
    if (/(code language|coded as|written as|coding)/.test(t)) return 'Coding-Decoding';
    if (/(direction|north|south|east|west|clockwise|anticlockwise|turns right|turns left)/.test(t)) return 'Direction Sense';
    if (/(seating|sitting in a row|circular table|facing centre|facing north|floor|box.*numbered|older than|taller than|heavier than)/.test(t)) return 'Seating & Puzzle';
    if (/(number series|missing number|wrong number|next term|letter series|alphabetical series|complete the series)/.test(t)) return 'Series';
    if (/(analogy|related to|same way as|odd one out|different from the rest|odd letter|odd number)/.test(t)) return 'Analogy & Odd One Out';
    if (/(interchange|mathematical operation|correct equation|signs|bodmas|implies|means)/.test(t)) return 'Mathematical Operations';
    if (/(venn diagram|relationship among|classes)/.test(t)) return 'Venn Diagram';
    if (/(calendar|seminar|days after|days before|monday|tuesday|wednesday|thursday|friday|saturday|sunday|leap year|clock)/.test(t)) return 'Calendar & Clock';
    if (/(dictionary|logical order|meaningful order|arrangement of words)/.test(t)) return 'Word Order';
    return 'Verbal Reasoning';
  }
  if (subject === 'english') {
    if (/(read the passage|according to the passage|author implies|passage suggests|inferred from the passage|main idea of the passage)/.test(t)) return 'Reading Comprehension';
    if (/(cloze|blank\s*\d+|fill in the blank|most appropriate word|most appropriate option to fill)/.test(t)) return 'Fill in the Blanks & Cloze';
    if (/(synonym|similar in meaning|nearest in meaning)/.test(t)) return 'Synonyms';
    if (/(antonym|opposite in meaning)/.test(t)) return 'Antonyms';
    if (/(idiom|phrase.*meaning|meaning of the given idiom)/.test(t)) return 'Idioms & Phrases';
    if (/(one word|substitute for|group of words)/.test(t)) return 'One-Word Substitution';
    if (/(incorrectly spelt|correctly spelt|spelling|misspelt)/.test(t)) return 'Spelling';
    if (/(passive voice|active voice)/.test(t)) return 'Active & Passive Voice';
    if (/(indirect speech|direct speech|reported speech|narration)/.test(t)) return 'Direct & Indirect Speech';
    if (/(grammatical error|segment.*error|contains an error|spot the error|no error)/.test(t)) return 'Error Spotting';
    if (/(sentence improvement|improve the underlined|substitute the underlined|no substitution)/.test(t)) return 'Sentence Improvement';
    if (/(jumbled|rearrange|correct order|para-?jumble|pqrs|abcd|meaningful paragraph|sentences of a paragraph)/.test(t)) return 'Para Jumbles';
    return 'Grammar & Vocab';
  }
  if (/(article\s+\d+|constitution|amendment|parliament|president|governor|lok sabha|rajya sabha|supreme court|high court|fundamental right|directive principle|panchayat|election commission|attorney general|writ)/.test(t)) return 'Polity & Constitution';
  if (/(harappa|indus valley|maurya|gupta|mughal|delhi sultanate|dynasty|battle of|revolt of 1857|gandhi|congress|viceroy|governor-general|independence|vedic|buddhis|jainis|ashoka|akbar|history|ancient|medieval)/.test(t)) return 'History';
  if (/(river|mountain|plateau|pass\b|monsoon|soil|climate|national park|biosphere|wildlife|tiger reserve|strait|latitude|longitude|volcano|earthquake|ocean|continent|forest|crop|lake|dam\b|glacier|tributary)/.test(t)) return 'Geography';
  if (/(gdp|inflation|five-year plan|rbi|reserve bank|repo rate|fiscal|budget|tax|gst|monetary|balance of payment|poverty|unemployment|banking|niti aayog|economics|subsidy|export|import|sebi)/.test(t)) return 'Economics';
  if (/(vitamin|cell|dna|rna|protein|blood|hormone|enzyme|disease|bacteria|virus|plant|photosynthesis|organ|human body|biology|gene|deficiency|chromosome|species)/.test(t)) return 'Biology';
  if (/(acid|base|ph\b|element|atomic|periodic table|compound|chemical|reaction|metal|alloy|gas|carbon|oxygen|hydrogen|polymer|isotope|oxide|salt)/.test(t)) return 'Chemistry';
  if (/(velocity|acceleration|force|newton|energy|power|watt|ohm|voltage|current|lens|mirror|reflection|refraction|sound|frequency|wave|gravity|pressure|magnetic|unit of|si unit|thermodynamics)/.test(t)) return 'Physics';
  if (/(dance|festival|music|instrument|gharana|painting|temple|architecture|unesco|award|padma|bharat ratna|book|author|novel|autobiography|sports|olympic|cricket|hockey|chess|badminton|trophy|medal|scheme|yojana|programme|minister|summit|index|2024|2025|2026)/.test(t)) return 'Static GK & Current Affairs';
  return 'General Awareness Misc';
}

interface TextTok {
  str: string;
  x: number;
  y: number;
  w: number;
}
interface ParsedRow {
  y: number;
  minX: number;
  text: string;
  tokens: TextTok[];
}
interface ImgBox {
  yBottom: number;
  yTop: number;
}

function getLineTokens(items: Array<{ str?: string; transform?: number[]; width?: number }>): ParsedRow[] {
  const sorted: TextTok[] = [];
  for (const it of items) {
    if (!it.str || !it.transform) continue;
    const s = cleanPua(it.str);
    if (!s.trim()) continue;
    sorted.push({ str: s, x: it.transform[4], y: it.transform[5], w: it.width || 0 });
  }
  sorted.sort((a, b) => b.y - a.y || a.x - b.x);

  const rows: Array<{ y: number; tokens: TextTok[] }> = [];
  for (const tok of sorted) {
    let row: { y: number; tokens: TextTok[] } | null = null;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 4); i--) {
      if (Math.abs(rows[i].y - tok.y) <= 3.8) {
        row = rows[i];
        break;
      }
    }
    if (!row) rows.push({ y: tok.y, tokens: [tok] });
    else {
      row.tokens.push(tok);
      row.y = (row.y * (row.tokens.length - 1) + tok.y) / row.tokens.length;
    }
  }

  return rows
    .map((row) => {
      row.tokens.sort((a, b) => a.x - b.x);
      let text = '';
      let prevEnd: number | null = null;
      for (const tok of row.tokens) {
        if (prevEnd !== null) {
          const gap = tok.x - prevEnd;
          if (
            gap > 1.8 &&
            !text.endsWith(' ') &&
            !text.endsWith('(') &&
            !text.endsWith('[') &&
            !tok.str.startsWith(' ') &&
            !tok.str.startsWith(')') &&
            !tok.str.startsWith(']') &&
            !tok.str.startsWith(',') &&
            !tok.str.startsWith('.') &&
            !tok.str.startsWith(':') &&
            !tok.str.startsWith(';')
          ) {
            text += ' ';
          }
        }
        text += tok.str;
        prevEnd = tok.x + tok.w;
      }
      return {
        y: row.y,
        minX: row.tokens[0]?.x ?? 0,
        tokens: row.tokens,
        text: text.replace(/\s{2,}/g, ' ').trim(),
      };
    })
    .filter((r) => r.text.length > 0 && !isFooterLine(r.text, r.y));
}

async function getPageRealImages(page: pdfjsLib.PDFPageProxy): Promise<ImgBox[]> {
  try {
    const ops = await page.getOperatorList();
    const realImgs: ImgBox[] = [];
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack: number[][] = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      if (fn === pdfjsLib.OPS.save) {
        stack.push([...ctm]);
      } else if (fn === pdfjsLib.OPS.restore) {
        ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      } else if (fn === pdfjsLib.OPS.transform && Array.isArray(args)) {
        const [a, b, c, d, e, f] = ctm;
        const [a2, b2, c2, d2, e2, f2] = args;
        ctm = [
          a * a2 + c * b2,
          b * a2 + d * b2,
          a * c2 + c * d2,
          b * c2 + d * d2,
          a * e2 + c * f2 + e,
          b * e2 + d * f2 + f,
        ];
      } else if (
        fn === pdfjsLib.OPS.paintImageXObject ||
        fn === pdfjsLib.OPS.paintInlineImageXObject
      ) {
        const w = Math.abs(ctm[0]);
        const h = Math.abs(ctm[3]);
        const x = ctm[4];
        const y = ctm[5];
        if (y < 24 && h <= 20) continue;
        if (Math.abs(w - 298) < 14 && Math.abs(h - 298) < 14 && Math.abs(x - 149) < 14 && Math.abs(y - 282) < 14) {
          continue;
        }
        if (w < 18 && h < 18) continue;
        realImgs.push({
          yBottom: Math.min(y, y + ctm[3]),
          yTop: Math.max(y, y + ctm[3]),
        });
      }
    }
    return realImgs;
  } catch {
    return [];
  }
}

function detectFigureText(text: string): boolean {
  return /(mirror image|water image|paper is folded|paper folding|when the paper is unfolded|embedded in the given|given figure|following figure|missing part of the figure|figure matrix|dice shown|positions of a dice|cube shown below|which answer figure|complete the pattern|image given below|pie chart given below|bar graph given below|histogram given below|line graph given below|in the given venn|select the option figure)/i.test(
    text
  );
}

function splitOptionBilingual(rawOpt: string, isEng: boolean): { en: string; hi: string } {
  const cleaned = cleanPua(rawOpt).replace(/\s{2,}/g, ' ').trim();
  if (isEng || !hasDevanagari(cleaned)) {
    const en = cleanEnglish(cleaned);
    return { en, hi: en };
  }
  const parenMatch = cleaned.match(/^(.*?)\s*\(([^()]*[\u0900-\u097F][^()]*)\)\s*$/);
  if (parenMatch) {
    const en = cleanEnglish(parenMatch[1]) || cleanHindi(parenMatch[2]);
    const hi = cleanHindi(parenMatch[2]);
    return { en, hi: en && hi && en !== hi ? `${en} (${hi})` : en || hi };
  }
  if (/[A-Za-z]{2,}/.test(cleaned)) {
    const hiClean = cleanHindi(cleaned);
    const enOnly = cleanEnglish(cleaned.replace(/\([^()]*[\u0900-\u097F][^()]*\)/g, ''));
    return { en: enOnly || hiClean, hi: hiClean };
  }
  const hiOnly = cleanHindi(cleaned);
  return { en: hiOnly, hi: hiOnly };
}

interface RawChunk {
  page: number;
  rows: ParsedRow[];
  images: ImgBox[];
}
interface RawQ {
  shiftIndex: number;
  shiftDate: string;
  shiftNum: number;
  qNum: number;
  subject: MockSubjectId;
  sawCorrectAns: boolean;
  chunks: RawChunk[];
}

function finalizeQuestion(
  rawQ: RawQ,
  exam: MockExamId,
  year: MockYear,
  seenKeys: Set<string>
): { question?: MockQuestion; status: 'ok' | 'dup' | 'skip' } {
  const rows = rawQ.chunks.flatMap((c) => c.rows);
  if (rows.length === 0) return { status: 'skip' };

  let ansLetter: string | null = null;
  let firstOptIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    const text = rows[i].text;
    const am = text.match(/Correct\s*Ans\s*:\s*([ABCD])\b/i);
    if (am) ansLetter = am[1].toUpperCase();
    else if (/Correct\s*Ans\s*:?\s*$/i.test(text)) {
      const next = rows[i + 1]?.text?.match(/^\s*([ABCD])\b/i);
      if (next) ansLetter = next[1].toUpperCase();
    }
    if (firstOptIdx === -1 && /\(\s*A\s*\)/.test(text) && rows[i].minX < 105) {
      firstOptIdx = i;
    }
  }

  if (firstOptIdx === -1 || !ansLetter) return { status: 'skip' };

  const stemRows = rows.slice(0, firstOptIdx);
  const optRows = rows.slice(firstOptIdx);

  const segments: Array<{ letter: string; text: string }> = [];
  for (const r of optRows) {
    const cleaned = r.text
      .replace(/Correct\s*Ans\s*:\s*[ABCD]\b/gi, '')
      .replace(/Correct\s*Ans\s*:?\s*$/gi, '')
      .trim();
    if (!cleaned) continue;
    const markers = [...cleaned.matchAll(/\(([ABCD])\)/g)].filter((m) => {
      const idx = m.index ?? 0;
      const before = cleaned.slice(0, idx);
      if (m[1] === 'A' && before.trim().length === 0) return true;
      return before.length === 0 || /\s$/.test(before);
    });
    if (markers.length > 0) {
      for (let k = 0; k < markers.length; k++) {
        const cur = markers[k];
        const start = (cur.index ?? 0) + cur[0].length;
        const end = k + 1 < markers.length ? markers[k + 1].index ?? cleaned.length : cleaned.length;
        segments.push({ letter: cur[1], text: cleaned.slice(start, end).trim() });
      }
    } else if (segments.length > 0) {
      if (/^[ABCD]$/.test(cleaned) && r.minX > 500) continue;
      segments[segments.length - 1].text = `${segments[segments.length - 1].text} ${cleaned}`.trim();
    }
  }

  const optMap: Record<string, string> = { A: '', B: '', C: '', D: '' };
  const seenStart = new Set<string>();
  for (const seg of segments) {
    if (!seenStart.has(seg.letter)) {
      seenStart.add(seg.letter);
      optMap[seg.letter] = seg.text;
    } else if (seg.text && !optMap[seg.letter].includes(seg.text)) {
      optMap[seg.letter] = `${optMap[seg.letter]} ${seg.text}`.trim();
    }
  }

  if (seenStart.size < 4) return { status: 'skip' };

  const isEng = rawQ.subject === 'english';
  const enLines: string[] = [];
  const hiLines: string[] = [];
  for (const r of stemRows) {
    let line = r.text;
    if (enLines.length === 0 && hiLines.length === 0) {
      line = line.replace(/^\d{1,5}\.\s*/, '').trim();
    }
    if (!line) continue;
    if (!isEng && hasDevanagari(line)) hiLines.push(cleanHindi(line));
    else enLines.push(cleanEnglish(line));
  }

  const enStem = enLines.join('\n').trim();
  const hiStem = hiLines.length > 0 ? hiLines.join('\n').trim() : enStem;
  const lower = `${enStem} ${hiStem}`.toLowerCase();
  if (!enStem || enStem.length < 4 || lower.includes('generate 10 hard mcq') || lower.includes('with solution and description')) {
    return { status: 'skip' };
  }

  const oA = splitOptionBilingual(optMap.A, isEng);
  const oB = splitOptionBilingual(optMap.B, isEng);
  const oC = splitOptionBilingual(optMap.C, isEng);
  const oD = splitOptionBilingual(optMap.D, isEng);
  const options: [string, string, string, string] = [oA.en, oB.en, oC.en, oD.en];
  const optionsHi: [string, string, string, string] = [oA.hi, oB.hi, oC.hi, oD.hi];

  if (options.some((o) => !o)) return { status: 'skip' };
  const uniqueOpts = new Set(options.map((o) => o.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, ''))).size;
  if (uniqueOpts < 3) return { status: 'skip' };

  const correctIndex = { A: 0, B: 1, C: 2, D: 3 }[ansLetter];
  if (correctIndex === undefined) return { status: 'skip' };

  let hasFigure = false;
  for (const ch of rawQ.chunks) {
    if (ch.images.length === 0 || ch.rows.length === 0) continue;
    const minY = Math.min(...ch.rows.map((r) => r.y)) - 14;
    const maxY = Math.max(...ch.rows.map((r) => r.y)) + 18;
    if (ch.images.some((img) => img.yTop >= minY && img.yBottom <= maxY)) {
      hasFigure = true;
      break;
    }
  }
  if (!hasFigure && (rawQ.subject === 'reasoning' || rawQ.subject === 'maths') && detectFigureText(enStem)) {
    hasFigure = true;
  }

  const dk = `${rawQ.subject}|${normKey(enStem)}|${options.map(normKey).sort().join(',')}`;
  if (seenKeys.has(dk)) return { status: 'dup' };
  seenKeys.add(dk);

  const chapter = classifyChapter(rawQ.subject, enStem);
  const prefix = `${exam.toLowerCase()}${String(year).slice(-2)}`;
  const shiftId = `${prefix}-s${String(rawQ.shiftIndex).padStart(2, '0')}`;
  const shiftLabel = `${rawQ.shiftDate} · Shift ${rawQ.shiftNum}`;

  return {
    status: 'ok',
    question: {
      id: `${shiftId}-q${String(rawQ.qNum).padStart(3, '0')}`,
      exam,
      year,
      shiftId,
      shiftLabel,
      qNumber: rawQ.qNum,
      subject: rawQ.subject,
      chapter,
      topic: chapter,
      difficulty: 'moderate',
      question: enStem,
      questionHi: hiStem,
      options,
      optionsHi,
      correctIndex,
      explanation: `Official SSC ${exam} ${year} (${shiftLabel}, Q${rawQ.qNum}) Answer Key: Option (${ansLetter}). Tap "AI Step-by-Step Solution" for a detailed breakdown and shortcut trick.`,
      explanationHi: `आधिकारिक SSC ${exam} ${year} (${shiftLabel}, प्रश्न ${rawQ.qNum}) उत्तर कुंजी: विकल्प (${ansLetter})। विस्तृत हल के लिए "AI हल देखें" दबाएँ।`,
      hasFigure,
      pdfPage: rawQ.chunks[0]?.page,
      source: 'uploaded-pdf-vault',
    },
  };
}

export interface PdfParseProgress {
  currentPage: number;
  totalPages: number;
  shiftsFound: number;
  extractedCount: number;
  duplicatesSkipped: number;
  figuresFlagged: number;
  phase: 'parsing' | 'uploading' | 'done';
}

export async function parseSscPdfIntoVault(
  file: File,
  options: {
    exam: MockExamId;
    year: MockYear;
    onProgress?: (p: PdfParseProgress) => void;
    signal?: AbortSignal;
  }
): Promise<{
  questions: MockQuestion[];
  shifts: VaultShiftSummary[];
  duplicatesSkipped: number;
  figuresFlagged: number;
  skippedInvalid: number;
}> {
  const buffer = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer), verbosity: 0 }).promise;

  const questions: MockQuestion[] = [];
  const shifts: VaultShiftSummary[] = [];
  const seenKeys = new Set<string>();
  let duplicatesSkipped = 0;
  let figuresFlagged = 0;
  let skippedInvalid = 0;

  let curShift: VaultShiftSummary | null = null;
  let curSubject: MockSubjectId = options.exam === 'MTS' ? 'maths' : 'reasoning';
  let activeQ: RawQ | null = null;
  let localQCounter = 0;

  const flush = () => {
    if (!activeQ) return;
    const res = finalizeQuestion(activeQ, options.exam, options.year, seenKeys);
    if (res.status === 'ok' && res.question) {
      questions.push(res.question);
      if (res.question.hasFigure) figuresFlagged++;
      if (curShift) {
        curShift.totalQuestions++;
        curShift.subjectCounts[res.question.subject] = (curShift.subjectCounts[res.question.subject] || 0) + 1;
        if (!res.question.hasFigure) curShift.textOnlyCount++;
      }
    } else if (res.status === 'dup') {
      duplicatesSkipped++;
    } else {
      skippedInvalid++;
    }
    activeQ = null;
  };

  for (let p = 1; p <= doc.numPages; p++) {
    if (options.signal?.aborted) break;
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const rows = getLineTokens(tc.items as Array<{ str?: string; transform?: number[]; width?: number }>);
    const realImgs = await getPageRealImages(page);

    for (const row of rows) {
      // Skip Table of Contents pages
      if (/Table of Contents|Click Here\s*›/i.test(row.text)) continue;

      if (row.y > 785) {
        const sm = row.text.match(
          /(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+20\d{2})\s*[•·\-–]?\s*Shift\s*(\d)/i
        );
        if (sm) {
          flush();
          const idx = shifts.length + 1;
          const prefix = `${options.exam.toLowerCase()}${String(options.year).slice(-2)}`;
          curShift = {
            shiftId: `${prefix}-s${String(idx).padStart(2, '0')}`,
            shiftIndex: idx,
            shiftDate: sm[1].trim(),
            shiftNum: Number(sm[2]),
            label: `${sm[1].trim()} · Shift ${sm[2]}`,
            exam: options.exam,
            year: options.year,
            totalQuestions: 0,
            textOnlyCount: 0,
            subjectCounts: { reasoning: 0, gk: 0, maths: 0, english: 0 },
            source: 'uploaded-pdf-vault',
          };
          shifts.push(curShift);
          localQCounter = 0;
          curSubject = options.exam === 'MTS' ? 'maths' : 'reasoning';
          continue;
        }
      }

      const sec = subjectFromHeader(row.text);
      if (sec && row.minX > 90) {
        flush();
        curSubject = sec;
        continue;
      }

      const qm = row.text.match(/^(\d{1,5})\.\s*(.*)$/);
      if (qm && row.minX < 38) {
        const rawNum = Number(qm[1]);
        const expectedMin = activeQ ? activeQ.qNum : 0;
        const looksLikeParaItem =
          activeQ &&
          activeQ.subject === 'english' &&
          rawNum <= 6 &&
          activeQ.qNum > 60 &&
          !activeQ.sawCorrectAns;
        const isValidJump = !activeQ || rawNum > expectedMin || activeQ.sawCorrectAns || rawNum === 1;

        if (!looksLikeParaItem && isValidJump && rawNum >= 1 && rawNum <= 10000) {
          flush();
          if (!curShift) {
            const prefix = `${options.exam.toLowerCase()}${String(options.year).slice(-2)}`;
            curShift = {
              shiftId: `${prefix}-s01`,
              shiftIndex: 1,
              shiftDate: `${options.exam} ${options.year}`,
              shiftNum: 1,
              label: `${options.exam} ${options.year} · PDF Set`,
              exam: options.exam,
              year: options.year,
              totalQuestions: 0,
              textOnlyCount: 0,
              subjectCounts: { reasoning: 0, gk: 0, maths: 0, english: 0 },
              source: 'uploaded-pdf-vault',
            };
            shifts.push(curShift);
          }
          localQCounter++;
          const offsetInShift = rawNum <= 200 ? rawNum : ((rawNum - 1) % (options.exam === 'CPO' ? 200 : 100)) + 1;
          const mappedSubj = curSubject || subjectFromOffset(offsetInShift || localQCounter, options.exam);
          activeQ = {
            shiftIndex: curShift.shiftIndex,
            shiftDate: curShift.shiftDate,
            shiftNum: curShift.shiftNum,
            qNum: rawNum,
            subject: mappedSubj,
            sawCorrectAns: /Correct\s*Ans/i.test(row.text),
            chunks: [{ page: p, rows: [row], images: realImgs }],
          };
          continue;
        }
      }

      if (activeQ) {
        let last = activeQ.chunks[activeQ.chunks.length - 1];
        if (last.page !== p) {
          last = { page: p, rows: [], images: realImgs };
          activeQ.chunks.push(last);
        }
        last.rows.push(row);
        if (/Correct\s*Ans/i.test(row.text)) activeQ.sawCorrectAns = true;
      }
    }

    if (p % 10 === 0 || p === doc.numPages) {
      options.onProgress?.({
        currentPage: p,
        totalPages: doc.numPages,
        shiftsFound: shifts.length,
        extractedCount: questions.length,
        duplicatesSkipped,
        figuresFlagged,
        phase: 'parsing',
      });
      // Yield back to browser paint thread so progress bar updates smoothly
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  flush();
  return {
    questions,
    shifts: shifts.filter((s) => s.totalQuestions > 0),
    duplicatesSkipped,
    figuresFlagged,
    skippedInvalid,
  };
}
