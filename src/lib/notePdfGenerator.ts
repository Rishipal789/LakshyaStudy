import { jsPDF } from 'jspdf';
import type { Language } from '../types';

export interface NotePdfOptions {
  title: string;
  content: string;
  subjectLabel: string;
  sourceLabel: string;
  dateLabel: string;
  lang: Language;
  attachmentsSummary?: string;
}

export interface MultiNotePdfItem {
  title: string;
  content: string;
  subjectLabel: string;
  sourceLabel: string;
  dateLabel: string;
  attachmentsSummary?: string;
}

export interface MultiNotePdfBundleOptions {
  bundleTitle: string;
  exportedDateLabel: string;
  lang: Language;
}

const PAGE_W = 1240; // Crisp 150-DPI A4 width (210mm)
const PAGE_H = 1754; // Crisp 150-DPI A4 height (297mm)
const MARGIN_X = 88;
const MARGIN_TOP = 92;
const MARGIN_BOTTOM = 96;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FONT_FAMILY = '"Plus Jakarta Sans", "Noto Sans Devanagari", -apple-system, BlinkMacSystemFont, sans-serif';

interface TextSegment {
  text: string;
  bold: boolean;
}

/**
 * Converts common LaTeX math notation and markdown links into clean, human-readable Unicode
 * so mathematical formulas and links render crisply inside generated PDF pages.
 */
function prettifyMarkdownText(raw: string): string {
  let out = raw;
  // Convert markdown links [label](url) -> label (url) or label if identical
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_m, label: string, url: string) => {
    return label.trim() === url.trim() ? url : `${label} (${url})`;
  });
  // Unwrap inline/display math delimiters
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, (_m, expr: string) => cleanLatex(expr));
  out = out.replace(/\$([^$\n]+?)\$/g, (_m, expr: string) => cleanLatex(expr));
  // Inline code backticks
  out = out.replace(/`([^`]+)`/g, '$1');
  return out;
}

function cleanLatex(expr: string): string {
  let s = expr.trim();
  // Nested/simple fractions \frac{a}{b} -> (a)/(b)
  for (let i = 0; i < 3; i++) {
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
  }
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  s = s.replace(/\\sqrt\s+([a-zA-Z0-9])/g, '√$1');

  const replacements: Array<[RegExp, string]> = [
    [/\\pm/g, '±'],
    [/\\mp/g, '∓'],
    [/\\times/g, '×'],
    [/\\cdot/g, '·'],
    [/\\div/g, '÷'],
    [/\\neq|\\ne/g, '≠'],
    [/\\leq|\\le/g, '≤'],
    [/\\geq|\\ge/g, '≥'],
    [/\\approx/g, '≈'],
    [/\\infty/g, '∞'],
    [/\\rightarrow|\\to/g, '→'],
    [/\\leftarrow/g, '←'],
    [/\\Rightarrow/g, '⇒'],
    [/\\Leftrightarrow/g, '⇔'],
    [/\\alpha/g, 'α'],
    [/\\beta/g, 'β'],
    [/\\gamma/g, 'γ'],
    [/\\delta/g, 'δ'],
    [/\\Delta/g, 'Δ'],
    [/\\theta/g, 'θ'],
    [/\\lambda/g, 'λ'],
    [/\\mu/g, 'μ'],
    [/\\pi/g, 'π'],
    [/\\sigma/g, 'σ'],
    [/\\omega/g, 'ω'],
    [/\\Omega/g, 'Ω'],
    [/\\sum/g, '∑'],
    [/\\int/g, '∫'],
    [/\\degree|\^\\circ|\^\{\\circ\}/g, '°'],
    [/\\text\{([^{}]+)\}/g, '$1'],
    [/\\mathrm\{([^{}]+)\}/g, '$1'],
    [/\\mathbf\{([^{}]+)\}/g, '$1'],
    [/\\left|\\right/g, ''],
    [/\^2\b|\^\{2\}/g, '²'],
    [/\^3\b|\^\{3\}/g, '³'],
    [/\^\{([^{}]+)\}/g, '^($1)'],
    [/_\{([^{}]+)\}/g, '_$1'],
    [/\\([a-zA-Z]+)/g, '$1'],
  ];

  for (const [re, rep] of replacements) {
    s = s.replace(re, rep);
  }
  return s.replace(/\s+/g, ' ').trim();
}

function parseBoldSegments(text: string): TextSegment[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  const segments: TextSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      segments.push({ text: part.slice(2, -2), bold: true });
    } else {
      segments.push({ text: part.replace(/\*/g, ''), bold: false });
    }
  }
  return segments;
}

function makeFont(weight: number, sizePx: number): string {
  return `${weight} ${sizePx}px ${FONT_FAMILY}`;
}

interface WrappedLine {
  runs: Array<{ text: string; bold: boolean }>;
}

function wrapRichText(
  ctx: CanvasRenderingContext2D,
  segments: TextSegment[],
  maxWidth: number,
  fontSize: number,
  baseWeight = 400,
  boldWeight = 700
): WrappedLine[] {
  const tokens: Array<{ text: string; bold: boolean }> = [];
  for (const seg of segments) {
    const words = seg.text.split(/(\s+)/);
    for (const w of words) {
      if (w) tokens.push({ text: w, bold: seg.bold });
    }
  }

  const lines: WrappedLine[] = [];
  let currentRuns: Array<{ text: string; bold: boolean }> = [];
  let currentWidth = 0;

  const pushLine = () => {
    while (currentRuns.length > 0 && /^\s+$/.test(currentRuns[currentRuns.length - 1].text)) {
      currentRuns.pop();
    }
    lines.push({ runs: currentRuns });
    currentRuns = [];
    currentWidth = 0;
  };

  for (const tok of tokens) {
    const isSpace = /^\s+$/.test(tok.text);
    if (isSpace && currentRuns.length === 0) continue;

    ctx.font = makeFont(tok.bold ? boldWeight : baseWeight, fontSize);
    const w = ctx.measureText(tok.text).width;

    if (currentWidth + w > maxWidth && currentRuns.length > 0) {
      pushLine();
      if (isSpace) continue;
    }

    if (w > maxWidth && !isSpace) {
      let chunk = '';
      for (const ch of tok.text) {
        const test = chunk + ch;
        if (ctx.measureText(test).width > maxWidth && chunk) {
          currentRuns.push({ text: chunk, bold: tok.bold });
          pushLine();
          chunk = ch;
        } else {
          chunk = test;
        }
      }
      if (chunk) {
        currentRuns.push({ text: chunk, bold: tok.bold });
        currentWidth = ctx.measureText(chunk).width;
      }
      continue;
    }

    currentRuns.push(tok);
    currentWidth += w;
  }

  if (currentRuns.length > 0) {
    pushLine();
  }

  return lines.length > 0 ? lines : [{ runs: [] }];
}

export function makeSafePdfFilename(title: string): string {
  const slug =
    title
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-')
      .slice(0, 56) || 'LakshyaStudy-Notes';
  return `${slug}.pdf`;
}

async function waitForFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }
}

interface PdfPageWriter {
  pages: HTMLCanvasElement[];
  getCtx: () => CanvasRenderingContext2D;
  getY: () => number;
  setY: (nextY: number) => void;
  addY: (delta: number) => void;
  startNewPage: () => void;
  ensureSpace: (neededHeight: number) => void;
  drawWrappedLines: (
    lines: WrappedLine[],
    x: number,
    fontSize: number,
    lineHeight: number,
    color: string,
    baseWeight?: number,
    boldWeight?: number
  ) => void;
  drawDivider: (color?: string, lineWidth?: number) => void;
  renderMarkdownBody: (content: string, attachmentsSummary?: string, lang?: Language) => void;
  finalizePdfBlob: (lang: Language, footerLeftLabel: string) => Blob;
}

function createPdfPageWriter(): PdfPageWriter {
  const pages: HTMLCanvasElement[] = [];

  const createPageCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    const grad = ctx.createLinearGradient(0, 0, PAGE_W, 0);
    grad.addColorStop(0, '#1D4ED8');
    grad.addColorStop(0.55, '#4F46E5');
    grad.addColorStop(1, '#E11D48');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, PAGE_W, 10);

    pages.push(canvas);
    return { canvas, ctx };
  };

  let { ctx } = createPageCanvas();
  let y = MARGIN_TOP;

  const startNewPage = () => {
    ({ ctx } = createPageCanvas());
    y = MARGIN_TOP;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > PAGE_H - MARGIN_BOTTOM) {
      startNewPage();
    }
  };

  const drawWrappedLines = (
    lines: WrappedLine[],
    x: number,
    fontSize: number,
    lineHeight: number,
    color: string,
    baseWeight = 400,
    boldWeight = 700
  ) => {
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    for (const line of lines) {
      ensureSpace(lineHeight);
      ctx.fillStyle = color;
      ctx.textBaseline = 'top';
      let cx = x;
      for (const run of line.runs) {
        ctx.font = makeFont(run.bold ? boldWeight : baseWeight, fontSize);
        ctx.fillText(run.text, cx, y);
        cx += ctx.measureText(run.text).width;
      }
      y += lineHeight;
    }
  };

  const drawDivider = (color = '#E2E8F0', lineWidth = 2) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y);
    ctx.lineTo(PAGE_W - MARGIN_X, y);
    ctx.stroke();
  };

  const renderMarkdownBody = (content: string, attachmentsSummary?: string, lang: Language = 'en') => {
    const rawLines = (content || '').replace(/\r\n/g, '\n').split('\n');

    for (let i = 0; i < rawLines.length; i++) {
      const rawLine = rawLines[i];
      const trimmed = rawLine.trim();

      if (!trimmed) {
        y += 14;
        continue;
      }

      if (/^[-*_]{3,}$/.test(trimmed)) {
        ensureSpace(24);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, y + 10);
        ctx.lineTo(PAGE_W - MARGIN_X, y + 10);
        ctx.stroke();
        y += 24;
        continue;
      }

      if (trimmed.startsWith('>')) {
        const quoteBody = prettifyMarkdownText(trimmed.replace(/^>\s*/, ''));
        const segments = parseBoldSegments(quoteBody);
        const qLines = wrapRichText(ctx, segments, CONTENT_W - 44, 21, 500, 700);
        const boxH = qLines.length * 32 + 24;
        ensureSpace(boxH + 12);

        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.5;
        ctx.fillRect(MARGIN_X, y, CONTENT_W, boxH);
        ctx.strokeRect(MARGIN_X, y, CONTENT_W, boxH);

        y += 12;
        drawWrappedLines(qLines, MARGIN_X + 22, 21, 32, '#334155', 500, 700);
        y += 22;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const headingText = prettifyMarkdownText(hMatch[2].replace(/\*\*/g, ''));
        const fontSize = level === 1 ? 30 : level === 2 ? 27 : 24;
        const lineH = level === 1 ? 42 : level === 2 ? 38 : 34;
        const headingColor = level <= 2 ? '#1E3A8A' : '#0F172A';

        y += 12;
        const hLines = wrapRichText(ctx, [{ text: headingText, bold: true }], CONTENT_W, fontSize, 700, 700);
        ensureSpace(hLines.length * lineH + 16);
        drawWrappedLines(hLines, MARGIN_X, fontSize, lineH, headingColor, 700, 700);
        y += 6;
        continue;
      }

      const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (bulletMatch) {
        const bodyText = prettifyMarkdownText(bulletMatch[1]);
        const segments = parseBoldSegments(bodyText);
        const indent = 32;
        const bLines = wrapRichText(ctx, segments, CONTENT_W - indent, 23, 400, 700);
        ensureSpace(34);

        ctx.fillStyle = '#4F46E5';
        ctx.font = makeFont(700, 23);
        ctx.textBaseline = 'top';
        ctx.fillText('•', MARGIN_X + 8, y);

        drawWrappedLines(bLines, MARGIN_X + indent, 23, 35, '#1E293B', 400, 700);
        y += 6;
        continue;
      }

      const numMatch = trimmed.match(/^(\d+[.)])\s+(.+)$/);
      if (numMatch) {
        const marker = numMatch[1];
        const bodyText = prettifyMarkdownText(numMatch[2]);
        const segments = parseBoldSegments(bodyText);
        const indent = 44;
        const nLines = wrapRichText(ctx, segments, CONTENT_W - indent, 23, 400, 700);
        ensureSpace(34);

        ctx.fillStyle = '#1D4ED8';
        ctx.font = makeFont(700, 22);
        ctx.textBaseline = 'top';
        ctx.fillText(marker, MARGIN_X + 4, y + 1);

        drawWrappedLines(nLines, MARGIN_X + indent, 23, 35, '#1E293B', 400, 700);
        y += 6;
        continue;
      }

      const bodyText = prettifyMarkdownText(trimmed);
      const segments = parseBoldSegments(bodyText);
      const pLines = wrapRichText(ctx, segments, CONTENT_W, 23, 400, 700);
      drawWrappedLines(pLines, MARGIN_X, 23, 36, '#1E293B', 400, 700);
      y += 8;
    }

    if (attachmentsSummary) {
      const attLabel = lang === 'hi' ? 'संलग्न फाइलें: ' : 'Attached Files: ';
      const attLines = wrapRichText(
        ctx,
        [
          { text: attLabel, bold: true },
          { text: attachmentsSummary, bold: false },
        ],
        CONTENT_W - 36,
        20,
        400,
        700
      );
      const boxH = attLines.length * 30 + 22;
      ensureSpace(boxH + 16);
      y += 10;
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(MARGIN_X, y, CONTENT_W, boxH);
      ctx.strokeRect(MARGIN_X, y, CONTENT_W, boxH);
      y += 11;
      drawWrappedLines(attLines, MARGIN_X + 18, 20, 30, '#475569', 400, 700);
      y += 16;
    }
  };

  const finalizePdfBlob = (lang: Language, footerLeftLabel: string): Blob => {
    const totalPages = pages.length;
    pages.forEach((pageCanvas, idx) => {
      const pCtx = pageCanvas.getContext('2d');
      if (!pCtx) return;

      const footerY = PAGE_H - 58;
      pCtx.strokeStyle = '#E2E8F0';
      pCtx.lineWidth = 1.5;
      pCtx.beginPath();
      pCtx.moveTo(MARGIN_X, footerY - 14);
      pCtx.lineTo(PAGE_W - MARGIN_X, footerY - 14);
      pCtx.stroke();

      pCtx.fillStyle = '#64748B';
      pCtx.font = makeFont(500, 18);
      pCtx.textBaseline = 'top';
      pCtx.fillText(footerLeftLabel, MARGIN_X, footerY);

      const pageLabel =
        lang === 'hi'
          ? `पेज ${idx + 1} / ${totalPages}`
          : `Page ${idx + 1} / ${totalPages}`;
      const pw = pCtx.measureText(pageLabel).width;
      pCtx.fillText(pageLabel, PAGE_W - MARGIN_X - pw, footerY);
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'a4',
      compress: true,
    });

    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();

    pages.forEach((pageCanvas, idx) => {
      if (idx > 0) pdf.addPage();
      const imgData = pageCanvas.toDataURL('image/jpeg', 0.92);
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
    });

    return pdf.output('blob');
  };

  return {
    pages,
    getCtx: () => ctx,
    getY: () => y,
    setY: (nextY: number) => {
      y = nextY;
    },
    addY: (delta: number) => {
      y += delta;
    },
    startNewPage,
    ensureSpace,
    drawWrappedLines,
    drawDivider,
    renderMarkdownBody,
    finalizePdfBlob,
  };
}

/**
 * Renders a single Study Note (Hindi Devanagari + English + formatted headings, lists, and Unicode math)
 * into a multi-page A4 binary PDF Blob via high-DPI Canvas 2D + jsPDF.
 */
export async function generateStudyNotePdfBlob(options: NotePdfOptions): Promise<Blob> {
  await waitForFontsReady();

  const writer = createPdfPageWriter();
  const ctx = writer.getCtx();

  ctx.fillStyle = '#4F46E5';
  ctx.font = makeFont(700, 22);
  ctx.textBaseline = 'top';
  ctx.fillText('LakshyaStudy', MARGIN_X, writer.getY());

  const metaRight = `${options.subjectLabel}  ·  ${options.sourceLabel}  ·  ${options.dateLabel}`;
  ctx.fillStyle = '#64748B';
  ctx.font = makeFont(500, 19);
  const metaW = ctx.measureText(metaRight).width;
  ctx.fillText(metaRight, Math.max(MARGIN_X + 220, PAGE_W - MARGIN_X - metaW), writer.getY() + 2);
  writer.addY(44);

  const titleLines = wrapRichText(
    ctx,
    [{ text: prettifyMarkdownText(options.title), bold: true }],
    CONTENT_W,
    38,
    700,
    700
  );
  writer.drawWrappedLines(titleLines, MARGIN_X, 38, 50, '#0F172A', 700, 700);
  writer.addY(14);
  writer.drawDivider('#E2E8F0', 2);
  writer.addY(28);

  writer.renderMarkdownBody(options.content, options.attachmentsSummary, options.lang);

  return writer.finalizePdfBlob(options.lang, 'LakshyaStudy · Study Notes');
}

/**
 * Exports one or more selected Study Notes (Personal, YouTube Video AI Notes, and AI Doubt Solver Notes)
 * into a single formatted multi-page A4 PDF compendium with an index and clean per-note sections.
 */
export async function generateMultiNotePdfBlob(
  items: MultiNotePdfItem[],
  options: MultiNotePdfBundleOptions
): Promise<Blob> {
  if (items.length === 1) {
    const single = items[0];
    return generateStudyNotePdfBlob({
      ...single,
      lang: options.lang,
    });
  }

  await waitForFontsReady();

  const writer = createPdfPageWriter();

  // --- Cover / Index Header (Page 1) ---
  const ctx0 = writer.getCtx();
  ctx0.fillStyle = '#4F46E5';
  ctx0.font = makeFont(700, 22);
  ctx0.textBaseline = 'top';
  ctx0.fillText('LakshyaStudy', MARGIN_X, writer.getY());

  const rightMeta =
    options.lang === 'hi'
      ? `${items.length} नोट्स  ·  ${options.exportedDateLabel}`
      : `${items.length} Notes  ·  ${options.exportedDateLabel}`;
  ctx0.fillStyle = '#64748B';
  ctx0.font = makeFont(500, 19);
  const rmW = ctx0.measureText(rightMeta).width;
  ctx0.fillText(rightMeta, Math.max(MARGIN_X + 220, PAGE_W - MARGIN_X - rmW), writer.getY() + 2);
  writer.addY(46);

  const coverTitleLines = wrapRichText(
    ctx0,
    [{ text: prettifyMarkdownText(options.bundleTitle), bold: true }],
    CONTENT_W,
    40,
    700,
    700
  );
  writer.drawWrappedLines(coverTitleLines, MARGIN_X, 40, 52, '#0F172A', 700, 700);
  writer.addY(14);
  writer.drawDivider('#CBD5E1', 2);
  writer.addY(28);

  // Table of Contents listing all selected notes (Personal, YouTube, AI)
  const tocHeading = options.lang === 'hi' ? 'शामिल स्टडी नोट्स सूची' : 'Included Study Notes';
  writer.drawWrappedLines(
    [{ runs: [{ text: tocHeading, bold: true }] }],
    MARGIN_X,
    24,
    34,
    '#1E3A8A',
    700,
    700
  );
  writer.addY(10);

  items.forEach((item, index) => {
    const numStr = `${String(index + 1).padStart(2, '0')}.`;
    const tocLine = `${item.title}  —  ${item.subjectLabel} · ${item.sourceLabel} · ${item.dateLabel}`;
    const wrapped = wrapRichText(
      writer.getCtx(),
      [
        { text: `${numStr} `, bold: true },
        { text: prettifyMarkdownText(tocLine), bold: false },
      ],
      CONTENT_W - 12,
      20,
      400,
      700
    );
    writer.drawWrappedLines(wrapped, MARGIN_X + 6, 20, 31, '#334155', 400, 700);
    writer.addY(4);
  });

  // --- Render Each Selected Note Cleanly on Its Own Section/Page ---
  items.forEach((item, index) => {
    writer.startNewPage();
    const ctx = writer.getCtx();

    const chapterKicker =
      options.lang === 'hi'
        ? `नोट ${index + 1} / ${items.length}  ·  ${item.subjectLabel}  ·  ${item.sourceLabel}`
        : `Note ${index + 1} of ${items.length}  ·  ${item.subjectLabel}  ·  ${item.sourceLabel}`;
    ctx.fillStyle = '#4F46E5';
    ctx.font = makeFont(700, 20);
    ctx.textBaseline = 'top';
    ctx.fillText(chapterKicker, MARGIN_X, writer.getY());

    ctx.fillStyle = '#64748B';
    ctx.font = makeFont(500, 19);
    const dateW = ctx.measureText(item.dateLabel).width;
    ctx.fillText(item.dateLabel, PAGE_W - MARGIN_X - dateW, writer.getY());
    writer.addY(40);

    const noteTitleLines = wrapRichText(
      ctx,
      [{ text: prettifyMarkdownText(item.title), bold: true }],
      CONTENT_W,
      36,
      700,
      700
    );
    writer.drawWrappedLines(noteTitleLines, MARGIN_X, 36, 48, '#0F172A', 700, 700);
    writer.addY(14);
    writer.drawDivider('#E2E8F0', 2);
    writer.addY(26);

    writer.renderMarkdownBody(item.content, item.attachmentsSummary, options.lang);
  });

  return writer.finalizePdfBlob(
    options.lang,
    options.lang === 'hi'
      ? `LakshyaStudy · चयनित स्टडी नोट्स (${items.length})`
      : `LakshyaStudy · Selected Study Notes (${items.length})`
  );
}
