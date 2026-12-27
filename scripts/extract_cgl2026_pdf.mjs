import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const PDF_PATH = path.resolve(
  'public/assets/aistudio/SSC_CGL_Tier_1_2026___All_53_Shifts_Official_Answer_Key_Compilation_c63d9f9b.pdf'
);
const OUT_DIR = path.resolve('data/vault');
const OUT_FILE = path.join(OUT_DIR, 'ssc_cgl_2026.json');
const META_FILE = path.join(OUT_DIR, 'ssc_cgl_2026_meta.json');

const PUA_MAP = {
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

function cleanPua(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (PUA_MAP[ch] !== undefined) {
      out += PUA_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

function cleanHindiArtifacts(str) {
  // Chromium subset PDFs sometimes emit U+0000 for pre-base Devanagari short-i matra (ि)
  // or dropped conjunct/anusvara glyphs. Only convert clear pre-consonant U+0000 -> ि
  // carefully, strip dangling trailing U+0000, and normalize whitespace.
  return str
    .replace(/\u0000([\u0915-\u0939])/g, '$1\u093F')
    .replace(/\u0000/g, '')
    .replace(/\s+([,.;:?।])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function cleanEnglish(str) {
  return cleanPua(str)
    .replace(/\u0000/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+([,.;:?!)])/g, '$1')
    .replace(/(\()\s+/g, '$1')
    .replace(/\s*-\s+/g, (m) => (m.includes(' ') ? m : '-'))
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function hasDevanagari(str) {
  return /[\u0900-\u097F]/.test(str);
}

function normalizeForDedup(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u0900-\u097F]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function subjectFromOffset(num) {
  if (num >= 1 && num <= 25) return 'reasoning';
  if (num >= 26 && num <= 50) return 'gk';
  if (num >= 51 && num <= 75) return 'maths';
  if (num >= 76 && num <= 100) return 'english';
  return 'reasoning';
}

function subjectFromHeader(line) {
  const l = line.toLowerCase();
  if (l.includes('general intelligence') || (l.includes('reasoning') && l.includes('q 1'))) {
    return 'reasoning';
  }
  if (l.includes('general awareness') && /q\s*\d+/i.test(l)) {
    return 'gk';
  }
  if (l.includes('quantitative aptitude') && /q\s*\d+/i.test(l)) {
    return 'maths';
  }
  if (l.includes('english comprehension') && /q\s*\d+/i.test(l)) {
    return 'english';
  }
  return null;
}

function isFooterLine(text, y) {
  if (y < 28) return true;
  if (/Join on Telegram|@mathsbygaganpratap|Download App\s*Selection Way|Watch on YouTube|GaganPratapMaths|Page\s+\d+\s*\/\s*\d+/i.test(text)) {
    return true;
  }
  if (/S\s*E\s*L\s*E\s*C\s*T\s*I\s*O\s*N\s*W\s*A\s*Y/i.test(text)) return true;
  return false;
}

function classifyChapter(subject, text) {
  const t = text.toLowerCase();
  if (subject === 'maths') {
    if (/(sin|cos|tan|cot|sec|cosec|trigono|angle of elevation|depression)/.test(t)) return 'Trigonometry';
    if (/(circle|chord|tangent|triangle|quadrilateral|polygon|parallelogram|trapezium|rhombus|centroid|incentre|circumcentre|secant|arc\b)/.test(t)) return 'Geometry';
    if (/(cylinder|cone|sphere|hemisphere|cuboid|cube|prism|pyramid|volume|surface area|perimeter|area of|circumference|mensuration|radius.*height)/.test(t)) return 'Mensuration';
    if (/(percentage|%|percent|population|election|marks.*scored|failed by)/.test(t)) return 'Percentage';
    if (/(profit|loss|discount|marked price|cost price|selling price|shopkeeper)/.test(t)) return 'Profit & Loss';
    if (/(simple interest|compound interest|per annum|principal|amount.*years.*interest|installment)/.test(t)) return 'SI & CI';
    if (/(ratio|proportion|third proportional|mean proportional|fourth proportional)/.test(t)) return 'Ratio & Proportion';
    if (/(average|mean weight|mean age|mean marks)/.test(t)) return 'Average';
    if (/(time and work|days to complete|together.*work|efficiency|pipes?|cistern|tank.*fill)/.test(t)) return 'Time & Work';
    if (/(speed|km\/h|m\/s|train|boat|stream|downstream|upstream|distance.*time|race)/.test(t)) return 'Time, Speed & Distance';
    if (/(mixture|alligation|milk and water|alloy|concentration|solution)/.test(t)) return 'Mixture & Alligation';
    if (/(hcf|lcm|divisible|remainder|unit digit|prime|factor|natural number|integer|fraction)/.test(t)) return 'Number System';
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
    if (/(calendar|seminar|days after|days before|monday|tuesday|wednesday|thursday|friday|saturday|sunday|leap year|clock|angle between)/.test(t)) return 'Calendar & Clock';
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
  // gk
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

function getLineTokens(items) {
  // Group text items by vertical baseline y
  const rows = [];
  const sorted = items
    .filter((it) => it.str && it.str.length > 0 && it.transform)
    .map((it) => ({
      str: cleanPua(it.str),
      x: it.transform[4],
      y: it.transform[5],
      w: it.width || 0,
      h: Math.abs(it.height || it.transform[3] || 9),
    }))
    .filter((t) => t.str.trim().length > 0);

  sorted.sort((a, b) => b.y - a.y || a.x - b.x);

  for (const tok of sorted) {
    let row = null;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 4); i--) {
      if (Math.abs(rows[i].y - tok.y) <= 3.8) {
        row = rows[i];
        break;
      }
    }
    if (!row) {
      row = { y: tok.y, tokens: [tok] };
      rows.push(row);
    } else {
      row.tokens.push(tok);
      // slight running average keeps multi-word baseline stable
      row.y = (row.y * (row.tokens.length - 1) + tok.y) / row.tokens.length;
    }
  }

  for (const row of rows) {
    row.tokens.sort((a, b) => a.x - b.x);
    let text = '';
    let prevEnd = null;
    for (const tok of row.tokens) {
      const part = tok.str;
      if (prevEnd !== null) {
        const gap = tok.x - prevEnd;
        const needSpace =
          gap > 1.8 &&
          !text.endsWith(' ') &&
          !text.endsWith('(') &&
          !text.endsWith('[') &&
          !part.startsWith(' ') &&
          !part.startsWith(')') &&
          !part.startsWith(']') &&
          !part.startsWith(',') &&
          !part.startsWith('.') &&
          !part.startsWith(':') &&
          !part.startsWith(';');
        if (needSpace) text += ' ';
      }
      text += part;
      prevEnd = tok.x + tok.w;
    }
    row.text = text.replace(/\s{2,}/g, ' ').trim();
    row.minX = row.tokens[0]?.x ?? 0;
  }

  return rows.filter((r) => r.text.length > 0 && !isFooterLine(r.text, r.y));
}

async function getPageRealImages(page) {
  const ops = await page.getOperatorList();
  const realImgs = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === pdfjsLib.OPS.save) {
      stack.push([...ctm]);
    } else if (fn === pdfjsLib.OPS.restore) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (fn === pdfjsLib.OPS.transform) {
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
      // Filter footer icons (y < 24 and tiny) and repeating centered background watermark (298x298 at 149,282)
      if (y < 24 && h <= 20) continue;
      if (Math.abs(w - 298) < 12 && Math.abs(h - 298) < 12 && Math.abs(x - 149) < 12 && Math.abs(y - 282) < 12) {
        continue;
      }
      if (w < 18 && h < 18) continue;
      realImgs.push({
        x,
        yBottom: Math.min(y, y + ctm[3]),
        yTop: Math.max(y, y + ctm[3]),
        w,
        h,
      });
    }
  }
  return realImgs;
}

function parseOptionsFromTokens(rows) {
  // Collect all tokens belonging to the option lines (from first (A) row onwards)
  // Ignore "Correct Ans: X" tokens
  let ansLetter = null;
  let firstOptRowIdx = -1;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (/\(A\)\s*/.test(r.text) && r.minX < 100) {
      // Check if options marker actually appears near left margin
      firstOptRowIdx = i;
      break;
    }
  }

  // Fallback: handle cases where option (A) is rendered as separate tokens or has slight whitespace
  if (firstOptRowIdx === -1) {
    for (let i = 0; i < rows.length; i++) {
      const joined = rows[i].text;
      if (/^\(\s*A\s*\)/.test(joined)) {
        firstOptRowIdx = i;
        break;
      }
    }
  }

  // Extract Correct Ans anywhere in rows
  for (let i = 0; i < rows.length; i++) {
    const m = rows[i].text.match(/Correct\s*Ans\s*:\s*([ABCD])\b/i);
    if (m) {
      ansLetter = m[1].toUpperCase();
    } else if (/Correct\s*Ans\s*:?\s*$/i.test(rows[i].text)) {
      const next = rows[i + 1]?.text?.match(/^\s*([ABCD])\b/i);
      if (next) ansLetter = next[1].toUpperCase();
    }
  }

  if (firstOptRowIdx === -1) {
    return { stemRows: rows, optMap: null, ansLetter };
  }

  const stemRows = rows.slice(0, firstOptRowIdx);
  const optRows = rows.slice(firstOptRowIdx);

  // Strip "Correct Ans: X" tokens on the right side (x > 495) and detect option label starts
  const segments = [];
  for (const r of optRows) {
    let cleanedRowText = r.text
      .replace(/Correct\s*Ans\s*:\s*[ABCD]\b/gi, '')
      .replace(/Correct\s*Ans\s*:?\s*$/gi, '')
      .trim();
    if (!cleanedRowText) continue;

    // Also inspect tokens directly to split (A), (B), (C), (D) cleanly with x position
    const filteredTokens = r.tokens.filter((t) => {
      if (t.x > 495 && /^(Correct|Ans:?|[ABCD])$/i.test(t.str.trim())) return false;
      return true;
    });
    if (filteredTokens.length === 0) continue;

    // Find marker positions in reconstructed line text
    const markerRegex = /\(([ABCD])\)/g;
    const markers = [...cleanedRowText.matchAll(markerRegex)];
    // Check if these are genuine option markers (not inline "(A) and (B)" inside text if already past D)
    const validMarkers = markers.filter((m) => {
      const before = cleanedRowText.slice(0, m.index).trim();
      if (m[1] === 'A' && before.length === 0) return true;
      if (['B', 'C', 'D'].includes(m[1])) {
        // Either starts the line or follows whitespace
        return before.length === 0 || /\s$/.test(cleanedRowText.slice(0, m.index));
      }
      return false;
    });

    if (validMarkers.length > 0) {
      for (let k = 0; k < validMarkers.length; k++) {
        const cur = validMarkers[k];
        const nextIdx = k + 1 < validMarkers.length ? validMarkers[k + 1].index : cleanedRowText.length;
        const val = cleanedRowText.slice(cur.index + cur[0].length, nextIdx).trim();
        segments.push({ letter: cur[1], text: val, y: r.y, x: r.minX, isStart: true });
      }
    } else if (segments.length > 0) {
      // Continuation line of last option (or superscript/denominator/Hindi line)
      // Check if line looks like a separate Hindi line or continuation
      const last = segments[segments.length - 1];
      // If continuation is just a tiny single-letter stray answer badge
      if (/^[ABCD]$/.test(cleanedRowText) && r.minX > 500) continue;
      last.text = `${last.text} ${cleanedRowText}`.trim();
    }
  }

  // Group segments strictly in order A, B, C, D
  const optMap = { A: '', B: '', C: '', D: '' };
  const seenStart = new Set();
  for (const seg of segments) {
    if (!seenStart.has(seg.letter)) {
      seenStart.add(seg.letter);
      optMap[seg.letter] = seg.text;
    } else {
      // Only append if text is short continuation; ignore accidental duplicate labels
      if (seg.text && !optMap[seg.letter].includes(seg.text)) {
        optMap[seg.letter] = `${optMap[seg.letter]} ${seg.text}`.trim();
      }
    }
  }

  return { stemRows, optMap, ansLetter, seenCount: seenStart.size };
}

function splitOptionBilingual(rawOpt, isEnglishSubject) {
  const cleaned = cleanPua(rawOpt).replace(/\s{2,}/g, ' ').trim();
  if (isEnglishSubject || !hasDevanagari(cleaned)) {
    const en = cleanEnglish(cleaned);
    return { en, hi: en };
  }
  // Common format: "Summer (ग्रीष्म)" or "Monsoon (मानसून)"
  const parenMatch = cleaned.match(/^(.*?)\s*\(([^()]*[\u0900-\u097F][^()]*)\)\s*$/);
  if (parenMatch) {
    const en = cleanEnglish(parenMatch[1]) || cleanHindiArtifacts(parenMatch[2]);
    const hi = cleanHindiArtifacts(parenMatch[2]);
    return { en, hi: en && hi && en !== hi ? `${en} (${hi})` : en || hi };
  }
  // Otherwise preserve full text cleaned
  if (/[A-Za-z]{2,}/.test(cleaned)) {
    const hiClean = cleanHindiArtifacts(cleaned);
    // Extract English portion without Devanagari paren chunks
    const enOnly = cleanEnglish(cleaned.replace(/\([^()]*[\u0900-\u097F][^()]*\)/g, ''));
    return {
      en: enOnly || hiClean,
      hi: hiClean,
    };
  }
  const hiOnly = cleanHindiArtifacts(cleaned);
  return { en: hiOnly, hi: hiOnly };
}

function detectTextOnlyFigureDependency(text) {
  const t = text.toLowerCase();
  return /(mirror image|water image|paper is folded|paper folding|when the paper is unfolded|embedded in the given|given figure|following figure|missing part of the figure|figure matrix|dice shown|positions of a dice|cube shown below|which answer figure|complete the pattern|image given below|pie chart given below|bar graph given below|histogram given below|line graph given below|in the given venn|select the option figure)/.test(
    t
  );
}

function finalizeQuestionRecord(rawQ, seenKeys, stats) {
  const { shiftIndex, shiftDate, shiftNum, qNum, subject, chunks } = rawQ;
  const rows = chunks.flatMap((c) => c.rows);
  if (rows.length === 0) {
    stats.skippedMalformed++;
    return null;
  }

  const { stemRows, optMap, ansLetter, seenCount } = parseOptionsFromTokens(rows);
  if (!optMap || !ansLetter || seenCount < 4) {
    stats.skippedMalformed++;
    return null;
  }

  const isEnglishSubject = subject === 'english';
  const enLines = [];
  const hiLines = [];
  for (const r of stemRows) {
    // Strip leading question number from very first line
    let line = r.text;
    if (enLines.length === 0 && hiLines.length === 0) {
      line = line.replace(/^\d{1,4}\.\s*/, '').trim();
    }
    if (!line) continue;
    if (!isEnglishSubject && hasDevanagari(line)) {
      hiLines.push(cleanHindiArtifacts(line));
    } else {
      enLines.push(cleanEnglish(line));
    }
  }

  const enStem = enLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const hiStem = hiLines.length > 0 ? hiLines.join('\n').replace(/\n{3,}/g, '\n\n').trim() : enStem;

  // Reject prompt-leak or obviously corrupt passages (e.g. Q4888-4892 in source PDF)
  const combinedLower = `${enStem} ${hiStem}`.toLowerCase();
  if (
    !enStem ||
    enStem.length < 4 ||
    combinedLower.includes('generate 10 hard mcq') ||
    combinedLower.includes('with solution and description')
  ) {
    stats.skippedMalformed++;
    return null;
  }

  const optA = splitOptionBilingual(optMap.A, isEnglishSubject);
  const optB = splitOptionBilingual(optMap.B, isEnglishSubject);
  const optC = splitOptionBilingual(optMap.C, isEnglishSubject);
  const optD = splitOptionBilingual(optMap.D, isEnglishSubject);

  const options = [optA.en, optB.en, optC.en, optD.en];
  const optionsHi = [optA.hi, optB.hi, optC.hi, optD.hi];

  if (options.some((o) => !o || o.trim().length === 0)) {
    stats.skippedMalformed++;
    return null;
  }

  // Skip questions with mostly identical corrupt options (e.g. source PDF printing bugs)
  const uniqueOptCount = new Set(options.map((o) => o.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, ''))).size;
  if (uniqueOptCount < 3) {
    stats.skippedCorruptOptions++;
    return null;
  }

  const correctIndex = { A: 0, B: 1, C: 2, D: 3 }[ansLetter];
  if (correctIndex === undefined) {
    stats.skippedMalformed++;
    return null;
  }

  // Check if any embedded real diagram overlaps this question's pages/y-spans
  let hasFigure = false;
  for (const ch of chunks) {
    if (!ch.images || ch.images.length === 0 || ch.rows.length === 0) continue;
    const minY = Math.min(...ch.rows.map((r) => r.y)) - 14;
    const maxY = Math.max(...ch.rows.map((r) => r.y)) + 18;
    for (const img of ch.images) {
      // overlaps vertical band of this question
      if (img.yTop >= minY && img.yBottom <= maxY) {
        hasFigure = true;
        break;
      }
    }
    if (hasFigure) break;
  }

  // Fallback text check for vector-only figure questions
  if (!hasFigure && (subject === 'reasoning' || subject === 'maths') && detectTextOnlyFigureDependency(enStem)) {
    hasFigure = true;
  }

  // Strict deduplication by normalized stem + normalized option set (so genuinely distinct questions
  // with similar instructions like "Select the most appropriate synonym" are NOT collapsed!)
  const dedupKey = `${subject}|${normalizeForDedup(enStem)}|${options
    .map((o) => normalizeForDedup(o))
    .sort()
    .join(',')}`;

  if (seenKeys.has(dedupKey)) {
    stats.skippedDuplicates++;
    return null;
  }
  seenKeys.add(dedupKey);

  const chapter = classifyChapter(subject, enStem);
  const shiftId = `cgl26-s${String(shiftIndex).padStart(2, '0')}`;
  const shiftLabel = `${shiftDate} · Shift ${shiftNum}`;
  const id = `${shiftId}-q${String(qNum).padStart(3, '0')}`;
  const pdfPage = chunks[0].page;

  // Also flag Hindi text cleanly if U+0000 was stripped heavily so UI knows if pure Hindi has PDF font loss
  return {
    id,
    exam: 'CGL',
    year: 2026,
    shiftId,
    shiftLabel,
    qNumber: qNum,
    subject,
    chapter,
    topic: chapter,
    difficulty: subject === 'maths' || chapter === 'Reading Comprehension' ? 'moderate' : 'moderate',
    question: enStem,
    questionHi: hiStem,
    options,
    optionsHi,
    correctIndex,
    explanation: `Official SSC CGL Tier-I 2026 (${shiftLabel}, Q${qNum}) Answer Key: Option (${ansLetter}). Tap "AI Step-by-Step Solution" for a full detailed breakdown, shortcut trick, and mistake diagnosis.`,
    explanationHi: `आधिकारिक SSC CGL टियर-I 2026 (${shiftLabel}, प्रश्न ${qNum}) उत्तर कुंजी: विकल्प (${ansLetter})। विस्तृत हल, शॉर्टकट ट्रिक और गलती विश्लेषण के लिए "AI हल देखें" दबाएँ।`,
    hasFigure,
    pdfPage,
    source: 'ssc-cgl-2026-official-pdf',
  };
}

async function main() {
  console.log('Loading PDF:', PDF_PATH);
  const data = new Uint8Array(fs.readFileSync(PDF_PATH));
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  console.log(`Total PDF pages: ${doc.numPages}`);

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const shifts = [];
  const questions = [];
  const seenKeys = new Set();
  const stats = {
    totalPages: doc.numPages,
    totalShifts: 0,
    rawQuestionsSeen: 0,
    skippedMalformed: 0,
    skippedCorruptOptions: 0,
    skippedDuplicates: 0,
    finalUnique: 0,
    textOnly: 0,
    withFigure: 0,
    bySubject: { reasoning: 0, gk: 0, maths: 0, english: 0 },
    textOnlyBySubject: { reasoning: 0, gk: 0, maths: 0, english: 0 },
  };

  let curShift = null;
  let curSubject = 'reasoning';
  let activeQ = null;

  const flushActiveQ = () => {
    if (!activeQ) return;
    stats.rawQuestionsSeen++;
    const rec = finalizeQuestionRecord(activeQ, seenKeys, stats);
    if (rec) {
      questions.push(rec);
      stats.finalUnique++;
      stats.bySubject[rec.subject] = (stats.bySubject[rec.subject] || 0) + 1;
      if (rec.hasFigure) {
        stats.withFigure++;
      } else {
        stats.textOnly++;
        stats.textOnlyBySubject[rec.subject] = (stats.textOnlyBySubject[rec.subject] || 0) + 1;
      }
      if (curShift) {
        curShift.totalQuestions++;
        curShift.subjectCounts[rec.subject] = (curShift.subjectCounts[rec.subject] || 0) + 1;
        if (!rec.hasFigure) curShift.textOnlyCount++;
      }
    }
    activeQ = null;
  };

  for (let p = 4; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const rows = getLineTokens(tc.items);
    const realImgs = await getPageRealImages(page);

    for (const row of rows) {
      // Shift header line near top of page
      if (row.y > 790) {
        const sm = row.text.match(/(\d{1,2}\s+(?:Sep|Oct|Nov|Aug|Dec)\s+2026)\s*[•·\-–]?\s*Shift\s*(\d)/i);
        if (sm) {
          flushActiveQ();
          stats.totalShifts++;
          curShift = {
            shiftId: `cgl26-s${String(stats.totalShifts).padStart(2, '0')}`,
            shiftIndex: stats.totalShifts,
            shiftDate: sm[1].trim(),
            shiftNum: Number(sm[2]),
            label: `${sm[1].trim()} · Shift ${sm[2]}`,
            startPage: p,
            endPage: p,
            totalQuestions: 0,
            textOnlyCount: 0,
            subjectCounts: { reasoning: 0, gk: 0, maths: 0, english: 0 },
          };
          shifts.push(curShift);
          curSubject = 'reasoning';
          continue;
        }
      }

      if (curShift) curShift.endPage = p;

      // Section header line
      const secSubj = subjectFromHeader(row.text);
      if (secSubj && row.minX > 100) {
        flushActiveQ();
        curSubject = secSubj;
        continue;
      }

      // Check start of new question at left margin (pink pill e.g. "1.", "26.", "75.")
      const qm = row.text.match(/^(\d{1,4})\.\s*(.*)$/);
      const isNewQ =
        qm &&
        row.minX < 34 &&
        Number(qm[1]) >= 1 &&
        Number(qm[1]) <= 100 &&
        (!activeQ ||
          Number(qm[1]) !== activeQ.qNum ||
          qm[2].length > 0);

      // Guard against numbered list items inside Reading Comprehension / Para-jumbles ("1. This...", "2. That...")
      const looksLikeSubList =
        activeQ &&
        subjectFromOffset(activeQ.qNum) === 'english' &&
        Number(qm?.[1] || 999) <= 6 &&
        activeQ.qNum > 75 &&
        !rows.some((rr) => rr.y < row.y && rr.y > row.y - 3 && false) &&
        !activeQ.sawCorrectAns;

      if (isNewQ && !looksLikeSubList) {
        const qNum = Number(qm[1]);
        // Also ensure qNum advances reasonably when inside a shift
        const isMonotonic = !activeQ || qNum > activeQ.qNum || (activeQ.qNum >= 95 && qNum <= 5);
        if (isMonotonic || activeQ?.sawCorrectAns) {
          flushActiveQ();
          if (!curShift) continue;
          const mappedSubj = subjectFromOffset(qNum);
          activeQ = {
            shiftIndex: curShift.shiftIndex,
            shiftDate: curShift.shiftDate,
            shiftNum: curShift.shiftNum,
            qNum,
            subject: mappedSubj || curSubject,
            sawCorrectAns: /Correct\s*Ans/i.test(row.text),
            chunks: [{ page: p, rows: [row], images: realImgs }],
          };
          continue;
        }
      }

      if (activeQ) {
        let lastChunk = activeQ.chunks[activeQ.chunks.length - 1];
        if (lastChunk.page !== p) {
          lastChunk = { page: p, rows: [], images: realImgs };
          activeQ.chunks.push(lastChunk);
        }
        lastChunk.rows.push(row);
        if (/Correct\s*Ans/i.test(row.text)) {
          activeQ.sawCorrectAns = true;
        }
      }
    }

    if (p % 100 === 0 || p === doc.numPages) {
      console.log(`Processed ${p}/${doc.numPages} pages | shifts=${stats.totalShifts} | unique=${stats.finalUnique}`);
    }
  }

  flushActiveQ();

  // Compute chapter counts
  const byChapter = {};
  for (const q of questions) {
    const key = `${q.subject}:${q.chapter}`;
    byChapter[key] = (byChapter[key] || 0) + 1;
  }

  const meta = {
    sourceFile: path.basename(PDF_PATH),
    extractedAt: new Date().toISOString(),
    stats: {
      ...stats,
      byChapter,
    },
    shifts,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(questions));
  fs.writeFileSync(META_FILE, JSON.stringify(meta, null, 2));

  const sizeMb = (fs.statSync(OUT_FILE).size / (1024 * 1024)).toFixed(2);
  console.log('\n=== EXTRACTION COMPLETE ===');
  console.log(JSON.stringify({ ...stats, fileSizeMB: sizeMb }, null, 2));
}

main().catch((err) => {
  console.error('Extraction failed:', err);
  process.exit(1);
});
