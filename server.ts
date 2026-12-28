import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type LiveServerMessage,
  type Part,
} from '@google/genai';
import {
  appendAiExpandedQuestions,
  assembleExactMock,
  browseVault,
  clearUploadedVault,
  getVaultStats,
  importVaultQuestions,
} from './server/vaultService.ts';
import type { MockExamId, MockQuestion, MockSubjectId, MockYear } from './src/data/sscMockTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const LITE_MODEL_NAME = 'gemini-3.1-flash-lite';
const LIVE_MODEL_NAME = 'gemini-3.8-live';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const msg = e?.message || '';
  return (
    e?.status === 429 ||
    e?.code === 429 ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429')
  );
}

function isTransientServerError(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const msg = e?.message || '';
  return (
    e?.status === 503 ||
    e?.status === 500 ||
    e?.code === 503 ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('overloaded')
  );
}

function isAuthError(err: unknown): boolean {
  const e = err as { status?: number; message?: string };
  const msg = e?.message || '';
  return (
    msg === 'GEMINI_API_KEY_MISSING' ||
    e?.status === 403 ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED')
  );
}

async function callWithBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (isAuthError(err)) throw err;
      if (attempt < maxRetries && (isRateLimitError(err) || isTransientServerError(err))) {
        const delayMs = Math.round(1200 * Math.pow(2, attempt) + Math.random() * 400);
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function createGeminiClient(apiVersion: 'v1beta' | 'v1alpha' = 'v1beta'): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface SolveDoubtBody {
  question?: string;
  subject?: string;
  language?: 'hi' | 'en';
  detailLevel?: 'detailed' | 'concise';
  imageBase64?: string;
  imageMimeType?: string;
  history?: HistoryTurn[];
}

function buildSystemInstruction(subject: string, language: 'hi' | 'en', detailLevel: 'detailed' | 'concise'): string {
  const langInstruction =
    language === 'hi'
      ? 'Respond primarily in clear, natural Hindi (Devanagari script) using standard English terms for mathematical/science/grammar terminology where Indian students expect them (e.g., Quadratic Equation, Passive Voice, Trigonometry, Formula, Step 1). For English grammar/comprehension questions, keep English examples/answers in accurate English and explain the rule clearly in Hindi.'
      : 'Respond in clear, structured English suitable for a student.';

  const depthInstruction =
    detailLevel === 'concise'
      ? 'Keep the response super crisp, fast, and direct: state the formula/rule in 1 line, show only the essential solving steps cleanly, and highlight the Final Answer immediately. Do not add filler greetings or long intros.'
      : 'Start directly with the solution (no filler greeting or self-introduction). Explain step-by-step clearly like an expert Indian tutor, show key calculation steps cleanly, note any common mistake briefly if helpful, and end with a highlighted Final Answer.';

  return [
    `You are LakshyaStudy AI Tutor, an expert tutor specializing in ${subject} (Math, English, Science, and competitive/board exams).`,
    langInstruction,
    depthInstruction,
    'Formatting rules:',
    '- For math formulas and equations, ALWAYS use LaTeX delimiters: inline `$x^2 + 5x + 6 = 0$` and display `$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$`.',
    '- If an image is provided, briefly state the question read from the photo and solve it accurately. If blurry or cropped, mention what is readable and ask for a clearer photo of the missing part.',
    '- For typed text questions, do NOT repeat the full question back—jump straight into the solution with bold headings (e.g., **हल / Solution**, **अंतिम उत्तर / Final Answer**).',
    '- Verify arithmetic and grammar accuracy before writing the final answer.',
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '28mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  interface SolveDoubtBodyExtended extends SolveDoubtBody {
    stream?: boolean;
    frames?: Array<{ data: string; mimeType?: string }>;
  }

  app.post('/api/solve-doubt', async (req, res) => {
    const wantsStream =
      Boolean((req.body as SolveDoubtBodyExtended | undefined)?.stream) ||
      Boolean(req.headers.accept?.includes('text/event-stream'));

    const sendErrorResponse = (statusCode: number, message: string) => {
      if (wantsStream && res.headersSent) {
        try {
          res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
          res.end();
        } catch {
          // ignore closed response
        }
      } else {
        res.status(statusCode).json({ error: message });
      }
    };

    try {
      const body = (req.body || {}) as SolveDoubtBodyExtended;
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim()
          : 'General Study';
      const language: 'hi' | 'en' = body.language === 'en' ? 'en' : 'hi';
      const detailLevel: 'detailed' | 'concise' =
        body.detailLevel === 'concise' ? 'concise' : 'detailed';
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const imageMimeType =
        typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : 'image/jpeg';
      const extraFrames = Array.isArray(body.frames)
        ? body.frames.filter((f) => f && typeof f.data === 'string' && f.data.trim()).slice(0, 3)
        : [];
      const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

      if (!question && !imageBase64 && extraFrames.length === 0) {
        return sendErrorResponse(
          400,
          language === 'hi'
            ? 'कृपया कोई सवाल लिखें या सवाल की फोटो अपलोड करें।'
            : 'Please type a question or attach a photo of the question.'
        );
      }

      if (imageBase64 && !imageMimeType.startsWith('image/')) {
        return sendErrorResponse(
          400,
          language === 'hi'
            ? 'केवल इमेज फ़ाइलें (JPG, PNG, WEBP) समर्थित हैं।'
            : 'Only image files (JPG, PNG, WEBP) are supported.'
        );
      }

      const ai = createGeminiClient('v1beta');
      const systemInstruction = buildSystemInstruction(subject, language, detailLevel);

      const contents: Content[] = [];
      for (const turn of history) {
        if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
        contents.push({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.text.trim().slice(0, 1400) }],
        });
      }

      const currentParts: Part[] = [];
      if (extraFrames.length > 0) {
        for (const frame of extraFrames) {
          const cleanBase64 = frame.data.includes(',') ? frame.data.split(',')[1] : frame.data;
          const mime =
            typeof frame.mimeType === 'string' && frame.mimeType.startsWith('image/')
              ? frame.mimeType
              : 'image/jpeg';
          currentParts.push({ inlineData: { mimeType: mime, data: cleanBase64 } });
        }
      } else if (imageBase64) {
        const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
        currentParts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: cleanBase64,
          },
        });
      }

      const promptText =
        question ||
        (language === 'hi'
          ? 'इस फोटो में दिए गए सवाल को ध्यान से पढ़कर उसका स्टेप-बाय-स्टेप सही हल बताइए।'
          : 'Please read the question shown in this image carefully and provide a clear step-by-step solution.');

      currentParts.push({ text: promptText });
      contents.push({
        role: 'user',
        parts: currentParts,
      });

      // Use ultra-fast gemini-3.1-flash-lite first for instant sub-second responses,
      // falling back automatically to gemini-4-hydrogen (ThinkingLevel.LOW) if needed.
      const modelCandidates =
        detailLevel === 'concise'
          ? [
              { model: LITE_MODEL_NAME, config: { systemInstruction } },
              {
                model: MODEL_NAME,
                config: {
                  systemInstruction,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              },
            ]
          : [
              { model: LITE_MODEL_NAME, config: { systemInstruction } },
              {
                model: MODEL_NAME,
                config: {
                  systemInstruction,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              },
            ];

      if (wantsStream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();

        let emittedAnyText = false;
        let lastErr: unknown = null;

        for (const candidate of modelCandidates) {
          try {
            const stream = await callWithBackoff(
              () =>
                ai.models.generateContentStream({
                  model: candidate.model,
                  contents,
                  config: candidate.config,
                }),
              1
            );

            for await (const chunk of stream) {
              const delta = chunk.text || '';
              if (delta) {
                emittedAnyText = true;
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
            }

            if (emittedAnyText) {
              res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
              res.end();
              return;
            }
          } catch (candidateErr: unknown) {
            lastErr = candidateErr;
            console.error(
              `Stream failed on ${candidate.model}:`,
              (candidateErr as { message?: string })?.message || candidateErr
            );
            if (isAuthError(candidateErr) || emittedAnyText) {
              throw candidateErr;
            }
          }
        }

        if (lastErr) throw lastErr;
        return sendErrorResponse(
          502,
          language === 'hi'
            ? 'AI से कोई उत्तर प्राप्त नहीं हुआ। कृपया फिर से प्रयास करें।'
            : 'No answer returned by the AI. Please try again.'
        );
      }

      // Standard non-streaming JSON response (fast primary + fallback)
      let answer = '';
      let lastErr: unknown = null;
      for (const candidate of modelCandidates) {
        try {
          const response = await callWithBackoff(
            () =>
              ai.models.generateContent({
                model: candidate.model,
                contents,
                config: candidate.config,
              }),
            1
          );
          answer = response.text?.trim() || '';
          if (answer) break;
        } catch (candidateErr: unknown) {
          lastErr = candidateErr;
          console.error(
            `Generate failed on ${candidate.model}:`,
            (candidateErr as { message?: string })?.message || candidateErr
          );
          if (isAuthError(candidateErr)) throw candidateErr;
        }
      }

      if (!answer) {
        if (lastErr) throw lastErr;
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'AI से कोई उत्तर प्राप्त नहीं हुआ। कृपया फिर से प्रयास करें।'
              : 'No answer returned by the AI. Please try again.',
        });
      }

      return res.json({ answer });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string; code?: number };
      const message = errorObj?.message || 'Unknown error';
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;

      console.error('Error in /api/solve-doubt:', message);

      if (message === 'GEMINI_API_KEY_MISSING') {
        return sendErrorResponse(
          500,
          'GEMINI_API_KEY is not configured. Please check Settings > Secrets.'
        );
      }

      if (
        status === 403 ||
        status === 400 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED')
      ) {
        return sendErrorResponse(
          status === 400 ? 400 : 403,
          'API key issue detected. Please check your Gemini API key in Settings > Secrets.'
        );
      }

      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        return sendErrorResponse(
          429,
          'Rate limit reached. Please wait a few seconds and try again.'
        );
      }

      return sendErrorResponse(
        500,
        'उत्तर तैयार करने में समस्या आई। कृपया फिर से प्रयास करें। (Failed to generate answer, please try again.)'
      );
    }
  });

  interface NoteAiDocumentInput {
    name?: string;
    mimeType?: string;
    data?: string; // base64 or data URL for pdf/image/audio
    textContent?: string; // plain text for txt/md/csv
  }

  interface NoteAiAssistBody {
    question?: string;
    noteTitle?: string;
    noteContent?: string;
    subject?: string;
    language?: 'hi' | 'en';
    detailLevel?: 'detailed' | 'concise';
    studentName?: string;
    targetExam?: string;
    documents?: NoteAiDocumentInput[];
    history?: HistoryTurn[];
    stream?: boolean;
  }

  function buildNoteAiSystemInstruction(opts: {
    subject: string;
    language: 'hi' | 'en';
    detailLevel: 'detailed' | 'concise';
    studentName?: string;
    targetExam?: string;
  }): string {
    const langInstruction =
      opts.language === 'hi'
        ? 'Respond primarily in clear, natural Hindi (Devanagari script), keeping standard technical/exam/English terms in English where Indian students expect them (e.g., Formula, Definition, Theorem, Article, Photosynthesis, Summary). If the user explicitly asks in English or asks to translate/explain in English, switch to clear English immediately.'
        : 'Respond in clear, crisp, student-friendly English. If the user asks in Hindi or requests Hindi explanation, switch to clear natural Hindi immediately.';

    const depthInstruction =
      opts.detailLevel === 'concise'
        ? 'Be ultra-crisp, structured, and exam-focused: give direct answers, bullet takeaways, key formulas, or short solved steps without fluff or filler greetings.'
        : 'Start directly with the answer (no filler greeting or self-introduction). Explain clearly step-by-step using headings and bullet points grounded in the uploaded document or study note.';

    const studentLine =
      opts.studentName || opts.targetExam
        ? `Student context: ${opts.studentName ? `Name: ${opts.studentName}` : 'Student'}${opts.targetExam ? `, targeting ${opts.targetExam}` : ''}.`
        : '';

    return [
      `You are LakshyaStudy Note & Document AI Assistant, an expert study companion for ${opts.subject} helping students understand, summarize, question, revise, and solve problems from their uploaded documents (PDFs, images of handwritten/printed notes, text files, voice notes) and saved study notes.`,
      studentLine,
      langInstruction,
      depthInstruction,
      'Guidelines:',
      '- Base your answer faithfully on the provided note content and uploaded document(s). If a question goes slightly beyond the document, briefly note what the document says and add helpful clarification.',
      '- For mathematical, physics, or chemistry formulas, ALWAYS use LaTeX delimiters: inline `$...$` and display `$$...$$`.',
      '- If the user uploads an image or PDF containing questions/problems, read them accurately and solve step by step.',
      '- If asked for summaries, revision sheets, formulas, or practice questions, format cleanly with Markdown headings and concise bullets.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  app.post('/api/note-ai-assist', async (req, res) => {
    const wantsStream =
      Boolean((req.body as NoteAiAssistBody | undefined)?.stream) ||
      Boolean(req.headers.accept?.includes('text/event-stream'));

    const sendErrorResponse = (statusCode: number, message: string) => {
      if (wantsStream && res.headersSent) {
        try {
          res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
          res.end();
        } catch {
          // ignore closed stream
        }
      } else {
        res.status(statusCode).json({ error: message });
      }
    };

    try {
      const body = (req.body || {}) as NoteAiAssistBody;
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      const noteTitle = typeof body.noteTitle === 'string' ? body.noteTitle.trim() : '';
      const noteContent = typeof body.noteContent === 'string' ? body.noteContent.trim() : '';
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim()
          : 'General Study';
      const language: 'hi' | 'en' = body.language === 'en' ? 'en' : 'hi';
      const detailLevel: 'detailed' | 'concise' =
        body.detailLevel === 'concise' ? 'concise' : 'detailed';
      const studentName =
        typeof body.studentName === 'string' && body.studentName.trim()
          ? body.studentName.trim().slice(0, 60)
          : undefined;
      const targetExam =
        typeof body.targetExam === 'string' && body.targetExam.trim()
          ? body.targetExam.trim().slice(0, 80)
          : undefined;
      const documents = Array.isArray(body.documents) ? body.documents.slice(0, 5) : [];
      const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

      if (!question && documents.length === 0 && !noteContent) {
        return sendErrorResponse(
          400,
          language === 'hi'
            ? 'कृपया अपने नोट या दस्तावेज़ के बारे में कोई सवाल लिखें।'
            : 'Please type a question about your note or uploaded document.'
        );
      }

      const ai = createGeminiClient('v1beta');
      const systemInstruction = buildNoteAiSystemInstruction({
        subject,
        language,
        detailLevel,
        studentName,
        targetExam,
      });

      // Build reference context parts (note text + uploaded documents) once in the opening context
      const contextParts: Part[] = [];
      const textContextSections: string[] = [];

      if (noteTitle || noteContent) {
        textContextSections.push(
          [
            '--- ACTIVE STUDY NOTE ---',
            noteTitle ? `Title: ${noteTitle}` : '',
            `Subject: ${subject}`,
            noteContent ? `Content:\n${noteContent.slice(0, 18000)}` : '',
            '--- END STUDY NOTE ---',
          ]
            .filter(Boolean)
            .join('\n')
        );
      }

      for (const doc of documents) {
        if (!doc) continue;
        const safeName = typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim() : 'Document';
        const mimeType = typeof doc.mimeType === 'string' ? doc.mimeType.trim().toLowerCase() : '';

        if (typeof doc.textContent === 'string' && doc.textContent.trim()) {
          textContextSections.push(
            `--- UPLOADED TEXT DOCUMENT: ${safeName} ---\n${doc.textContent.trim().slice(0, 18000)}\n--- END DOCUMENT ---`
          );
          continue;
        }

        if (typeof doc.data === 'string' && doc.data.trim()) {
          const cleanBase64 = doc.data.includes(',') ? doc.data.split(',')[1] : doc.data.trim();
          const isSupportedBinary =
            mimeType === 'application/pdf' ||
            mimeType.startsWith('image/') ||
            mimeType.startsWith('audio/');
          if (isSupportedBinary && cleanBase64) {
            contextParts.push({
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            });
            textContextSections.push(`[Attached file included above: ${safeName} (${mimeType})]`);
          }
        }
      }

      const contents: Content[] = [];

      if (textContextSections.length > 0 || contextParts.length > 0) {
        const refParts: Part[] = [...contextParts];
        if (textContextSections.length > 0) {
          refParts.push({ text: textContextSections.join('\n\n') });
        }
        contents.push({
          role: 'user',
          parts: refParts,
        });
        contents.push({
          role: 'model',
          parts: [
            {
              text:
                language === 'hi'
                  ? 'मैंने आपके स्टडी नोट्स और अपलोड किए गए दस्तावेज़ को ध्यान से पढ़ लिया है। अब अपना सवाल पूछिए।'
                  : 'I have reviewed your study notes and uploaded document(s). Ask me anything about them.',
            },
          ],
        });
      }

      for (const turn of history) {
        if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
        contents.push({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.text.trim().slice(0, 1800) }],
        });
      }

      const effectiveQuestion =
        question ||
        (language === 'hi'
          ? 'इस अपलोड किए गए दस्तावेज़ / नोट का स्पष्ट सारांश और मुख्य परीक्षा बिंदु बताइए।'
          : 'Please summarize this uploaded document/note and highlight the key exam takeaways.');

      contents.push({
        role: 'user',
        parts: [{ text: effectiveQuestion }],
      });

      const modelCandidates = [
        { model: LITE_MODEL_NAME, config: { systemInstruction } },
        {
          model: MODEL_NAME,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        },
      ];

      if (wantsStream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();

        let emittedAnyText = false;
        let lastErr: unknown = null;

        for (const candidate of modelCandidates) {
          try {
            const stream = await callWithBackoff(
              () =>
                ai.models.generateContentStream({
                  model: candidate.model,
                  contents,
                  config: candidate.config,
                }),
              1
            );

            for await (const chunk of stream) {
              const delta = chunk.text || '';
              if (delta) {
                emittedAnyText = true;
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
            }

            if (emittedAnyText) {
              res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
              res.end();
              return;
            }
          } catch (candidateErr: unknown) {
            lastErr = candidateErr;
            console.error(
              `Note AI stream failed on ${candidate.model}:`,
              (candidateErr as { message?: string })?.message || candidateErr
            );
            if (isAuthError(candidateErr) || emittedAnyText) {
              throw candidateErr;
            }
          }
        }

        if (lastErr) throw lastErr;
        return sendErrorResponse(
          502,
          language === 'hi'
            ? 'AI से कोई उत्तर प्राप्त नहीं हुआ। कृपया फिर से प्रयास करें।'
            : 'No answer returned by the AI. Please try again.'
        );
      }

      let answer = '';
      let lastErr: unknown = null;
      for (const candidate of modelCandidates) {
        try {
          const response = await callWithBackoff(
            () =>
              ai.models.generateContent({
                model: candidate.model,
                contents,
                config: candidate.config,
              }),
            1
          );
          answer = response.text?.trim() || '';
          if (answer) break;
        } catch (candidateErr: unknown) {
          lastErr = candidateErr;
          if (isAuthError(candidateErr)) throw candidateErr;
        }
      }

      if (!answer) {
        if (lastErr) throw lastErr;
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'AI से कोई उत्तर प्राप्त नहीं हुआ। कृपया फिर से प्रयास करें।'
              : 'No answer returned by the AI. Please try again.',
        });
      }

      return res.json({ answer });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || 'Unknown error';
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;

      console.error('Error in /api/note-ai-assist:', message);

      if (message === 'GEMINI_API_KEY_MISSING') {
        return sendErrorResponse(
          500,
          'GEMINI_API_KEY is not configured. Please check Settings > Secrets.'
        );
      }

      if (
        status === 403 ||
        status === 400 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED')
      ) {
        return sendErrorResponse(
          status === 400 ? 400 : 403,
          'API key issue detected. Please check your Gemini API key in Settings > Secrets.'
        );
      }

      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        return sendErrorResponse(
          429,
          'Rate limit reached. Please wait a few seconds and try again.'
        );
      }

      return sendErrorResponse(
        500,
        'नोट/दस्तावेज़ का उत्तर तैयार करने में समस्या आई। कृपया फिर से प्रयास करें। (Failed to analyze note/document, please try again.)'
      );
    }
  });

  interface YouTubeNotesBody {
    url?: string;
    subject?: string;
    language?: 'hi' | 'en';
    noteStyle?: 'detailed' | 'quick';
  }

  function parseYouTubeUrl(raw: string): { videoId: string; canonicalUrl: string } | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(withProtocol);
      const host = parsed.hostname.toLowerCase();
      const allowedHosts = new Set([
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'youtu.be',
        'music.youtube.com',
      ]);
      if (!allowedHosts.has(host)) return null;

      let videoId = '';
      if (host === 'youtu.be') {
        videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
      } else if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else {
        const match = parsed.pathname.match(/^\/(?:shorts|live|embed|v)\/([a-zA-Z0-9_-]{11})/);
        if (match) videoId = match[1];
      }

      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
      return {
        videoId,
        canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    } catch {
      return null;
    }
  }

  async function fetchYouTubeOEmbed(
    canonicalUrl: string
  ): Promise<{ title?: string; authorName?: string } | null> {
    try {
      const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) return null;
      const data = (await res.json()) as { title?: string; author_name?: string };
      return {
        title: typeof data.title === 'string' ? data.title.trim() : undefined,
        authorName: typeof data.author_name === 'string' ? data.author_name.trim() : undefined,
      };
    } catch {
      return null;
    }
  }

  function buildYoutubeNotesSystemInstruction(
    subject: string,
    language: 'hi' | 'en',
    noteStyle: 'detailed' | 'quick'
  ): string {
    const langInstruction =
      language === 'hi'
        ? 'Write clear, well-structured study notes primarily in natural Hindi (Devanagari script), keeping standard technical/exam terminology in English where Indian students expect them (e.g., Photosynthesis, Newton’s Laws, Trigonometry, Formula, Example).'
        : 'Write clear, well-structured study notes in crisp academic English.';

    const styleInstruction =
      noteStyle === 'quick'
        ? 'Create a compact Quick Revision Sheet: short bullet points, key definitions, essential formulas, and rapid exam takeaways that can be revised in 2 minutes.'
        : 'Create comprehensive, exam-ready Detailed Study Notes: 1) Brief Overview, 2) Core Concepts broken into clear subheadings, 3) Key Formulas / Rules / Dates / Definitions, 4) Worked Examples or Applications covered in the video, and 5) 3–5 Quick Self-Test Revision Questions with concise answers.';

    return [
      `You are LakshyaStudy AI Note-Maker, helping students turn YouTube study lectures into clean, accurate ${subject} notes.`,
      langInstruction,
      styleInstruction,
      'Formatting rules:',
      '- Start the response with a single Level-1 Markdown heading (`# <Concise Note Title>`) capturing the main topic of the video.',
      '- Use clean Markdown (`##` headings, bullet points, bold terms) and ALWAYS wrap math/science formulas in LaTeX delimiters (`$...$` inline, `$$...$$` display).',
      '- Stay faithful to the actual video content. Do not invent unrelated filler.',
    ].join('\n');
  }

  app.post('/api/youtube-notes', async (req, res) => {
    try {
      const body = (req.body || {}) as YouTubeNotesBody;
      const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim()
          : 'General Study';
      const language: 'hi' | 'en' = body.language === 'en' ? 'en' : 'hi';
      const noteStyle: 'detailed' | 'quick' = body.noteStyle === 'quick' ? 'quick' : 'detailed';

      const parsed = parseYouTubeUrl(rawUrl);
      if (!parsed) {
        return res.status(400).json({
          error:
            language === 'hi'
              ? 'कृपया एक सही YouTube वीडियो लिंक डालें (जैसे youtube.com/watch?v=... या youtu.be/...)।'
              : 'Please enter a valid YouTube video link (e.g. youtube.com/watch?v=... or youtu.be/...).',
        });
      }

      const ai = createGeminiClient();
      const meta = await fetchYouTubeOEmbed(parsed.canonicalUrl);
      const systemInstruction = buildYoutubeNotesSystemInstruction(subject, language, noteStyle);

      const metaContext = meta?.title
        ? `Video Title: "${meta.title}"${meta.authorName ? ` by ${meta.authorName}` : ''}.`
        : '';

      const userPrompt =
        language === 'hi'
          ? `${metaContext}\nइस YouTube वीडियो (${parsed.canonicalUrl}) को ध्यान से समझकर विषय "${subject}" के लिए शानदार, स्पष्ट और परीक्षा-उपयोगी स्टडी नोट्स तैयार करें।`
          : `${metaContext}\nCarefully analyze this YouTube video (${parsed.canonicalUrl}) and create clear, well-structured ${subject} study notes.`;

      let generatedText = '';
      let usedFallback = false;

      // Unlimited app-level requests: try direct video ingestion first, then automatically
      // retry with backoff & switch to high-throughput lite model + URL/Search grounding on 429/TPM limits.
      const directParts: Part[] = [
        {
          fileData: {
            fileUri: parsed.canonicalUrl,
            mimeType: 'video/*',
          },
        },
        { text: userPrompt },
      ];

      try {
        const directResponse = await callWithBackoff(
          () =>
            ai.models.generateContent({
              model: MODEL_NAME,
              contents: [{ role: 'user', parts: directParts }],
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
          2
        );
        generatedText = directResponse.text?.trim() || '';
      } catch (primaryErr: unknown) {
        if (isAuthError(primaryErr)) throw primaryErr;

        // Stage 2: High-throughput gemini-3.1-flash-lite with direct YouTube video ingestion
        try {
          usedFallback = true;
          const liteVideoResponse = await callWithBackoff(
            () =>
              ai.models.generateContent({
                model: LITE_MODEL_NAME,
                contents: [{ role: 'user', parts: directParts }],
                config: { systemInstruction },
              }),
            2
          );
          generatedText = liteVideoResponse.text?.trim() || '';
        } catch (liteVideoErr: unknown) {
          if (isAuthError(liteVideoErr)) throw liteVideoErr;

          // Stage 3: Ultra-low-token URL Context + Google Search grounding fallback
          // (avoids large video token bursts when upstream API TPM is tight)
          const groundedResponse = await callWithBackoff(
            () =>
              ai.models.generateContent({
                model: LITE_MODEL_NAME,
                contents: userPrompt,
                config: {
                  systemInstruction,
                  tools: [{ urlContext: {} }, { googleSearch: {} }],
                },
              }),
            2
          );
          generatedText = groundedResponse.text?.trim() || '';
        }
      }

      if (!generatedText) {
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'इस वीडियो से नोट्स तैयार नहीं हो पाए। कृपया जांचें कि वीडियो पब्लिक है और फिर प्रयास करें।'
              : 'Could not generate notes from this video. Please verify the video is public and try again.',
        });
      }

      // Extract leading `# Heading` as clean note title if present
      let derivedTitle = meta?.title || '';
      let cleanMarkdown = generatedText;
      const headingMatch = generatedText.match(/^#\s+(.+?)\r?\n+([\s\S]*)$/);
      if (headingMatch) {
        const headingText = headingMatch[1].trim().replace(/[*_`]/g, '');
        if (!derivedTitle && headingText) {
          derivedTitle = headingText;
        }
        cleanMarkdown = headingMatch[2].trim() || generatedText;
      }

      if (!derivedTitle) {
        derivedTitle =
          language === 'hi'
            ? `YouTube स्टडी नोट्स (${parsed.videoId})`
            : `YouTube Study Notes (${parsed.videoId})`;
      }

      const sourceLine =
        language === 'hi'
          ? `> **YouTube स्रोत:** [${meta?.title || parsed.canonicalUrl}](${parsed.canonicalUrl})${meta?.authorName ? ` · ${meta.authorName}` : ''}`
          : `> **YouTube Source:** [${meta?.title || parsed.canonicalUrl}](${parsed.canonicalUrl})${meta?.authorName ? ` · ${meta.authorName}` : ''}`;

      const finalContent = `${sourceLine}\n\n${cleanMarkdown}`;

      return res.json({
        title: derivedTitle.slice(0, 120),
        content: finalContent,
        videoId: parsed.videoId,
        videoUrl: parsed.canonicalUrl,
        channelName: meta?.authorName || '',
        usedFallback,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || 'Unknown error';
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;

      console.error('Error in /api/youtube-notes:', message);

      if (message === 'GEMINI_API_KEY_MISSING') {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
        });
      }

      if (
        status === 403 ||
        status === 400 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED')
      ) {
        return res.status(status === 400 ? 400 : 403).json({
          error: 'API key issue detected. Please check your Gemini API key in Settings > Secrets.',
        });
      }

      if (isRateLimitError(err)) {
        return res.status(429).json({
          error:
            'Google Gemini API quota limit was reached on the current key even after automatic retries. App usage is unlimited — for higher throughput, attach a billing-enabled Gemini API key in Settings > Secrets or retry shortly.',
        });
      }

      return res.status(500).json({
        error:
          'YouTube वीडियो से नोट्स बनाने में समस्या आई। कृपया पब्लिक YouTube लिंक जांचकर फिर से प्रयास करें। (Failed to generate notes from this YouTube video.)',
      });
    }
  });

  interface NoteFlashcardsBody {
    title?: string;
    content?: string;
    subject?: string;
    language?: 'hi' | 'en';
    cardCount?: number;
  }

  interface RawFlashcard {
    question?: unknown;
    answer?: unknown;
    hint?: unknown;
  }

  app.post('/api/note-flashcards', async (req, res) => {
    try {
      const body = (req.body || {}) as NoteFlashcardsBody;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const content = typeof body.content === 'string' ? body.content.trim() : '';
      const subject =
        typeof body.subject === 'string' && body.subject.trim()
          ? body.subject.trim()
          : 'General Study';
      const language: 'hi' | 'en' = body.language === 'en' ? 'en' : 'hi';
      const requestedCount = Number(body.cardCount);
      const cardCount = Number.isFinite(requestedCount)
        ? Math.max(3, Math.min(15, Math.round(requestedCount)))
        : 8;

      if (!title && !content) {
        return res.status(400).json({
          error:
            language === 'hi'
              ? 'फ्लैशकार्ड बनाने के लिए नोट में कुछ टेक्स्ट होना आवश्यक है।'
              : 'The selected note needs text content to generate flashcards.',
        });
      }

      const ai = createGeminiClient();
      const trimmedNote = content.slice(0, 14000);

      const langDirective =
        language === 'hi'
          ? 'Write questions, answers, and optional hints primarily in clear, natural Hindi (Devanagari script), keeping standard exam/technical terms in English where Indian students expect them (e.g., Formula, Photosynthesis, Passive Voice, Trigonometry). If the note itself is entirely about English grammar or English literature, keep English examples accurate.'
          : 'Write clear, crisp, student-friendly questions, answers, and hints in academic English.';

      const systemInstruction = [
        `You are LakshyaStudy Flashcard Maker, an expert educator specializing in ${subject}.`,
        langDirective,
        `Create exactly ${cardCount} high-yield active-recall Q&A flashcards directly grounded in the provided study note.`,
        'Rules:',
        '- Each question must test ONE clear concept, definition, formula, rule, date, or worked problem from the note.',
        '- Answers must be concise, accurate, and easy to verify during self-testing (1–4 short sentences or crisp formula steps).',
        '- Provide a short, helpful 1-line hint (without giving away the full answer) for each card.',
        '- Preserve mathematical/scientific equations using LaTeX delimiters (`$...$` inline or `$$...$$` display).',
        '- Do not repeat the same question twice and do not invent facts absent from the note topic.',
      ].join('\n');

      const prompt = [
        title ? `Note Title: ${title}` : '',
        `Subject: ${subject}`,
        'Study Note Content:',
        trimmedNote || title,
      ]
        .filter(Boolean)
        .join('\n\n');

      const responseSchema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: {
              type: Type.STRING,
              description: 'A clear, focused active-recall question testing a key concept from the note.',
            },
            answer: {
              type: Type.STRING,
              description: 'A concise, accurate answer (with LaTeX math if relevant).',
            },
            hint: {
              type: Type.STRING,
              description: 'A brief 1-line memory nudge without revealing the complete answer.',
            },
          },
          required: ['question', 'answer'],
        },
      };

      let rawJson = '';
      try {
        const primaryResponse = await callWithBackoff(
          () =>
            ai.models.generateContent({
              model: MODEL_NAME,
              contents: prompt,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                responseMimeType: 'application/json',
                responseSchema,
              },
            }),
          2
        );
        rawJson = primaryResponse.text?.trim() || '';
      } catch (primaryErr: unknown) {
        if (isAuthError(primaryErr)) throw primaryErr;

        const liteResponse = await callWithBackoff(
          () =>
            ai.models.generateContent({
              model: LITE_MODEL_NAME,
              contents: prompt,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema,
              },
            }),
          2
        );
        rawJson = liteResponse.text?.trim() || '';
      }

      if (!rawJson) {
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'AI से फ्लैशकार्ड प्राप्त नहीं हो सके। कृपया फिर से प्रयास करें।'
              : 'Could not generate flashcards from AI. Please try again.',
        });
      }

      // Parse structured JSON cleanly (strip accidental markdown fences if any)
      const cleanedJson = rawJson
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      let parsed: unknown;
      try {
        parsed = JSON.parse(cleanedJson);
      } catch {
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'फ्लैशकार्ड डेटा पढ़ने में त्रुटि आई। कृपया फिर से प्रयास करें।'
              : 'Received malformed flashcard data. Please try again.',
        });
      }

      const items = Array.isArray(parsed) ? (parsed as RawFlashcard[]) : [];
      const cards = items
        .map((item) => ({
          question: typeof item?.question === 'string' ? item.question.trim() : '',
          answer: typeof item?.answer === 'string' ? item.answer.trim() : '',
          hint: typeof item?.hint === 'string' && item.hint.trim() ? item.hint.trim() : undefined,
        }))
        .filter((card) => card.question.length > 0 && card.answer.length > 0)
        .slice(0, 15);

      if (cards.length === 0) {
        return res.status(502).json({
          error:
            language === 'hi'
              ? 'इस नोट से कोई उपयोगी फ्लैशकार्ड नहीं बन पाया। कृपया नोट में थोड़ा और विवरण जोड़ें।'
              : 'Could not extract flashcards from this note. Try adding a bit more detail to the note.',
        });
      }

      return res.json({ cards });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || 'Unknown error';
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;

      console.error('Error in /api/note-flashcards:', message);

      if (message === 'GEMINI_API_KEY_MISSING') {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
        });
      }

      if (
        status === 403 ||
        status === 400 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED')
      ) {
        return res.status(status === 400 ? 400 : 403).json({
          error: 'API key issue detected. Please check your Gemini API key in Settings > Secrets.',
        });
      }

      if (isRateLimitError(err)) {
        return res.status(429).json({
          error:
            'Google Gemini API quota limit was reached on the current key. Please retry shortly or check Settings > Secrets.',
        });
      }

      return res.status(500).json({
        error:
          'फ्लैशकार्ड बनाने में समस्या आई। कृपया फिर से प्रयास करें। (Failed to generate flashcards, please try again.)',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // SSC Mock Platform: AI Step-by-Step Solution & Mistake Diagnosis
  // Uses modern Gemini Interactions API (gemini-helium, stateless store: false)
  // ---------------------------------------------------------------------------
  app.post('/api/mock/explain', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        question?: string;
        options?: string[];
        correctIndex?: number;
        selectedIndex?: number | null;
        subject?: string;
        chapter?: string;
        topic?: string;
        exam?: string;
        year?: number;
        timeTakenSeconds?: number;
        language?: 'hi' | 'en';
      };

      const question = String(body.question || '').trim();
      const options = Array.isArray(body.options) ? body.options.map((o) => String(o ?? '')) : [];
      const correctIndex = Number(body.correctIndex);
      const selectedIndex =
        body.selectedIndex === null || body.selectedIndex === undefined
          ? null
          : Number(body.selectedIndex);
      const subject = String(body.subject || 'General').slice(0, 80);
      const chapter = String(body.chapter || 'Mixed').slice(0, 100);
      const topic = String(body.topic || '').slice(0, 100);
      const exam = String(body.exam || 'SSC CGL').slice(0, 40);
      const year = Number(body.year) || 2025;
      const timeTakenSeconds = Math.max(0, Math.round(Number(body.timeTakenSeconds) || 0));
      const language = body.language === 'en' ? 'en' : 'hi';

      if (!question || options.length !== 4 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        return res.status(400).json({
          error: 'Invalid question payload for AI explanation.',
        });
      }

      const labels = ['A', 'B', 'C', 'D'];
      const correctLabel = labels[correctIndex];
      const userStatus =
        selectedIndex === null || !Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3
          ? 'Skipped (Not Attempted)'
          : selectedIndex === correctIndex
          ? `Correctly answered (${labels[selectedIndex]})`
          : `Wrongly answered (${labels[selectedIndex]})`;

      const ai = createGeminiClient('v1beta');

      const systemInstruction =
        language === 'hi'
          ? `आप भारत के टॉप SSC CGL/CHSL/MTS/CPO मेंटर और शॉर्टकट ट्रिक एक्सपर्ट हैं। सरल Hinglish/हिंदी में सटीक, exam-oriented और आसान स्टेप-बाय-स्टेप समाधान दें। Maths के समीकरणों में साफ़ LaTeX ($...$) या साफ सिंबल का उपयोग करें। कभी गलत उत्तर न दें। हमेशा दिया गया सही विकल्प (${correctLabel}) सत्यापित करते हुए समझाएँ।`
          : `You are a top Indian SSC CGL/CHSL/MTS/CPO exam mentor and speed-trick specialist. Provide crisp, accurate, exam-oriented explanations with clean math formatting ($...$). Always verify and explain the correct option (${correctLabel}), diagnose the student's mistake or time taken, and give the fastest shortcut.`;

      const prompt = [
        `Exam: ${exam} (${year} pattern) | Subject: ${subject} | Chapter: ${chapter}${topic ? ` | Topic: ${topic}` : ''}`,
        `Question: ${question}`,
        `Options:\nA) ${options[0]}\nB) ${options[1]}\nC) ${options[2]}\nD) ${options[3]}`,
        `Correct Option: ${correctLabel}) ${options[correctIndex]}`,
        `Student Attempt: ${userStatus}`,
        `Time Taken by Student: ${timeTakenSeconds} seconds`,
        `Please return structured JSON with:`,
        `- solution: Clear step-by-step solution (3-6 concise steps, Markdown friendly, verify final option ${correctLabel}).`,
        `- shortcutTip: Fastest 10-20 second exam trick / option elimination / ratio / mental math method.`,
        `- mistakeDiagnosis: Specific evaluation of the student's attempt (${userStatus}) and time (${timeTakenSeconds}s) vs ideal SSC target time (typically 20-45s for GK/Eng, 45-65s for Maths/Reasoning).`,
        `- conceptSummary: Key formula, grammar rule, reasoning pattern, or core static fact to revise.`,
        `- idealTimeSeconds: Recommended seconds for this question in real CBT exam (integer 10-90).`,
      ].join('\n\n');

      const interaction = await callWithBackoff(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction: systemInstruction,
          input: prompt,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                solution: { type: 'string' },
                shortcutTip: { type: 'string' },
                mistakeDiagnosis: { type: 'string' },
                conceptSummary: { type: 'string' },
                idealTimeSeconds: { type: 'integer' },
              },
              required: ['solution', 'shortcutTip', 'mistakeDiagnosis', 'conceptSummary', 'idealTimeSeconds'],
            },
          },
        })
      );

      const rawText = (interaction.output_text || '').trim();
      const parsed = JSON.parse(rawText) as {
        solution?: string;
        shortcutTip?: string;
        mistakeDiagnosis?: string;
        conceptSummary?: string;
        idealTimeSeconds?: number;
      };

      return res.json({
        solution: String(parsed.solution || '').trim(),
        shortcutTip: String(parsed.shortcutTip || '').trim(),
        mistakeDiagnosis: String(parsed.mistakeDiagnosis || '').trim(),
        conceptSummary: String(parsed.conceptSummary || '').trim(),
        idealTimeSeconds: Math.min(120, Math.max(10, Math.round(Number(parsed.idealTimeSeconds) || 40))),
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || 'Unknown error';
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      console.error('Error in /api/mock/explain:', message);

      if (message === 'GEMINI_API_KEY_MISSING') {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
        });
      }
      if (isAuthError(err) || status === 400) {
        return res.status(status === 400 ? 400 : 403).json({
          error: 'API key issue detected. Please check your Gemini API key in Settings > Secrets.',
        });
      }
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Google Gemini API quota limit reached. Please retry in a moment.',
        });
      }
      return res.status(500).json({
        error: 'AI समाधान बनाने में समस्या आई। कृपया फिर से प्रयास करें। (Failed to generate AI solution.)',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // SSC Mock Platform: AI Fresh Exam-Pattern Mock Generator
  // Uses modern Gemini Interactions API (gemini-helium, stateless store: false)
  // ---------------------------------------------------------------------------
  app.post('/api/mock/generate', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        exam?: 'CGL' | 'CHSL' | 'MTS' | 'CPO';
        yearStyle?: number;
        subjects?: Array<'maths' | 'english' | 'gk' | 'reasoning'>;
        chapters?: string[];
        count?: number;
        difficulty?: 'easy' | 'moderate' | 'hard' | 'mixed';
        language?: 'hi' | 'en';
      };

      const validExams = new Set(['CGL', 'CHSL', 'MTS', 'CPO']);
      const validSubjects = new Set(['maths', 'english', 'gk', 'reasoning']);

      const exam = body.exam && validExams.has(body.exam) ? body.exam : 'CGL';
      const yearStyle = [2023, 2024, 2025, 2026].includes(Number(body.yearStyle))
        ? Number(body.yearStyle)
        : 2025;
      const requestedSubjects = Array.isArray(body.subjects)
        ? body.subjects.filter((s) => validSubjects.has(s))
        : [];
      const subjects = requestedSubjects.length > 0 ? requestedSubjects : ['maths', 'english', 'gk', 'reasoning'];
      const chapters = Array.isArray(body.chapters)
        ? body.chapters.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 20)
        : [];
      const count = Math.min(15, Math.max(2, Math.round(Number(body.count) || 5)));
      const difficulty =
        body.difficulty === 'easy' || body.difficulty === 'moderate' || body.difficulty === 'hard'
          ? body.difficulty
          : 'mixed';
      const language = body.language === 'en' ? 'en' : 'hi';

      const ai = createGeminiClient('v1beta');

      const systemInstruction = `You are an expert SSC (${exam}) exam paper setter creating authentic TCS-iON / latest ${yearStyle} exam-pattern MCQs.
STRICT ACCURACY RULES:
1. Every question MUST be mathematically, grammatically, logically, and factually 100% verified.
2. Double-check calculations before setting correctIndex (0=A, 1=B, 2=C, 3=D).
3. All 4 options must be distinct, plausible exam distractors, and exactly ONE option must be unambiguously correct.
4. For English questions (error spotting, idioms, synonyms, antonyms, voice, narration, OWS, spelling, sentence improvement), always write the question text in standard English even if language is Hindi (explanation may be in Hinglish/Hindi).
5. For Maths, Reasoning, and GK: write clear, crisp exam-style wording in ${language === 'hi' ? 'Hindi with English technical terms in brackets where helpful' : 'English'}.
6. Do NOT repeat trivial questions. Mirror real SSC ${exam} ${yearStyle} difficulty and crispness.`;

      const prompt = [
        `Generate exactly ${count} fresh, exam-ready MCQ questions for SSC ${exam} (${yearStyle} pattern).`,
        `Allowed subjects (distribute evenly if multiple): ${subjects.join(', ')}.`,
        chapters.length > 0
          ? `Focus specifically on these chapters/topics: ${chapters.join(', ')}.`
          : `Pick high-weightage real SSC ${exam} chapters.`,
        `Difficulty: ${difficulty}.`,
        `For each item include: question, options (array of exactly 4 strings), correctIndex (integer 0-3), subject (one of: maths, english, gk, reasoning), chapter (concise English chapter name), topic (specific sub-topic), difficulty (easy|moderate|hard), explanation (2-4 crisp lines verifying the answer and shortcut).`,
        `Also set year to ${yearStyle} and exam to "${exam}".`,
      ].join('\n');

      const interaction = await callWithBackoff(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction: systemInstruction,
          input: prompt,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      exam: { type: 'string' },
                      year: { type: 'integer' },
                      subject: { type: 'string' },
                      chapter: { type: 'string' },
                      topic: { type: 'string' },
                      difficulty: { type: 'string' },
                      question: { type: 'string' },
                      options: {
                        type: 'array',
                        items: { type: 'string' },
                      },
                      correctIndex: { type: 'integer' },
                      explanation: { type: 'string' },
                    },
                    required: [
                      'subject',
                      'chapter',
                      'topic',
                      'difficulty',
                      'question',
                      'options',
                      'correctIndex',
                      'explanation',
                    ],
                  },
                },
              },
              required: ['questions'],
            },
          },
        })
      );

      const rawText = (interaction.output_text || '').trim();
      const parsed = JSON.parse(rawText) as { questions?: Array<Record<string, unknown>> };
      const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];

      const sanitized = rawQuestions
        .map((q, idx) => {
          const opts = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()) : [];
          const correctIndex = Number(q.correctIndex);
          const subj = String(q.subject || '').toLowerCase();
          const normalizedSubject = validSubjects.has(subj)
            ? subj
            : subjects[idx % subjects.length];
          const diff = String(q.difficulty || 'moderate').toLowerCase();
          const normalizedDiff =
            diff === 'easy' || diff === 'hard' || diff === 'moderate' ? diff : 'moderate';
          const qText = String(q.question || '').trim();
          if (
            !qText ||
            opts.length !== 4 ||
            opts.some((o) => !o) ||
            !Number.isInteger(correctIndex) ||
            correctIndex < 0 ||
            correctIndex > 3
          ) {
            return null;
          }
          return {
            id: `ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            exam,
            year: yearStyle,
            shiftLabel: `AI ${exam} ${yearStyle} Pattern`,
            subject: normalizedSubject,
            chapter: String(q.chapter || 'Mixed Practice').trim().slice(0, 60),
            topic: String(q.topic || 'Exam Pattern').trim().slice(0, 60),
            difficulty: normalizedDiff,
            question: qText,
            questionHi: qText,
            options: opts as [string, string, string, string],
            optionsHi: opts as [string, string, string, string],
            correctIndex,
            explanation: String(q.explanation || '').trim(),
            explanationHi: String(q.explanation || '').trim(),
            isAiGenerated: true,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (sanitized.length === 0) {
        return res.status(502).json({
          error: 'AI returned no valid questions. Please try again with fewer questions.',
        });
      }

      return res.json({ questions: sanitized });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || 'Unknown error';
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      console.error('Error in /api/mock/generate:', message);

      if (message === 'GEMINI_API_KEY_MISSING') {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
        });
      }
      if (isAuthError(err) || status === 400) {
        return res.status(status === 400 ? 400 : 403).json({
          error: 'API key issue detected. Please check your Gemini API key in Settings > Secrets.',
        });
      }
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Google Gemini API quota limit reached. Please retry in a moment.',
        });
      }
      return res.status(500).json({
        error: 'नया AI मॉक बनाने में समस्या आई। कृपया फिर से प्रयास करें। (Failed to generate AI mock.)',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Question Vault API (Persistent Deduplicated Store + Exact Exam Patterns)
  // ---------------------------------------------------------------------------
  app.get('/api/mock/vault/stats', (_req, res) => {
    try {
      res.json(getVaultStats());
    } catch (err) {
      console.error('Error in /api/mock/vault/stats:', err);
      res.status(500).json({ error: 'Failed to load question vault stats.' });
    }
  });

  app.get('/api/mock/vault/browse', (req, res) => {
    try {
      const result = browseVault({
        exam: typeof req.query.exam === 'string' ? req.query.exam : undefined,
        year: typeof req.query.year === 'string' ? req.query.year : undefined,
        subject: typeof req.query.subject === 'string' ? req.query.subject : undefined,
        chapter: typeof req.query.chapter === 'string' ? req.query.chapter : undefined,
        shiftId: typeof req.query.shiftId === 'string' ? req.query.shiftId : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        figureMode:
          req.query.figureMode === 'text-only' || req.query.figureMode === 'figure-only'
            ? req.query.figureMode
            : 'all',
        page: Number(req.query.page) || 1,
        limit: Number(req.query.limit) || 20,
      });
      res.json(result);
    } catch (err) {
      console.error('Error in /api/mock/vault/browse:', err);
      res.status(500).json({ error: 'Failed to browse question vault.' });
    }
  });

  app.post('/api/mock/vault/assemble', (req, res) => {
    try {
      const body = (req.body || {}) as {
        exam?: MockExamId;
        mode?: 'full' | 'sectional' | 'chapter' | 'shift';
        exams?: MockExamId[];
        years?: MockYear[];
        subjects?: MockSubjectId[];
        chapters?: string[];
        weakChapters?: string[];
        shiftId?: string;
        includeFigures?: boolean;
        excludeIds?: string[];
        allowRepeatFallback?: boolean;
        customCount?: number;
      };
      const result = assembleExactMock({
        exam: body.exam || 'CGL',
        mode: body.mode || 'full',
        exams: body.exams,
        years: body.years,
        subjects: body.subjects,
        chapters: body.chapters,
        weakChapters: body.weakChapters,
        shiftId: body.shiftId,
        includeFigures: body.includeFigures,
        excludeIds: body.excludeIds,
        allowRepeatFallback: body.allowRepeatFallback,
        customCount: body.customCount,
      });
      res.json(result);
    } catch (err) {
      console.error('Error in /api/mock/vault/assemble:', err);
      res.status(500).json({ error: 'Failed to assemble exact-pattern mock from vault.' });
    }
  });

  app.post('/api/mock/vault/import', (req, res) => {
    try {
      const body = (req.body || {}) as {
        questions?: unknown[];
        shifts?: unknown[];
      };
      if (!Array.isArray(body.questions)) {
        return res.status(400).json({ error: 'Missing questions array.' });
      }
      const result = importVaultQuestions(body.questions, body.shifts);
      res.json(result);
    } catch (err) {
      console.error('Error in /api/mock/vault/import:', err);
      res.status(500).json({ error: 'Failed to import questions into vault.' });
    }
  });

  app.post('/api/mock/vault/clear-uploaded', (_req, res) => {
    try {
      res.json(clearUploadedVault());
    } catch (err) {
      console.error('Error in /api/mock/vault/clear-uploaded:', err);
      res.status(500).json({ error: 'Failed to clear uploaded vault questions.' });
    }
  });

  app.post('/api/mock/vault/ai-expand', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        exam?: MockExamId;
        year?: MockYear;
        subject?: MockSubjectId | 'all';
        chapter?: string;
        count?: number;
        difficulty?: 'easy' | 'moderate' | 'hard' | 'mixed';
      };

      const validExams = new Set<MockExamId>(['CGL', 'CHSL', 'MTS', 'CPO']);
      const validSubjects = new Set<MockSubjectId>(['maths', 'english', 'gk', 'reasoning']);
      const exam: MockExamId = body.exam && validExams.has(body.exam) ? body.exam : 'CGL';
      const year: MockYear = [2023, 2024, 2025, 2026].includes(Number(body.year))
        ? (Number(body.year) as MockYear)
        : 2025;
      const targetSubjects: MockSubjectId[] =
        body.subject && body.subject !== 'all' && validSubjects.has(body.subject)
          ? [body.subject]
          : ['reasoning', 'gk', 'maths', 'english'];
      const count = Math.min(20, Math.max(4, Math.round(Number(body.count) || 12)));
      const difficulty =
        body.difficulty === 'easy' || body.difficulty === 'moderate' || body.difficulty === 'hard'
          ? body.difficulty
          : 'mixed';
      const chapter = typeof body.chapter === 'string' ? body.chapter.trim() : '';

      const ai = createGeminiClient('v1beta');
      const systemInstruction = `You are a senior SSC (${exam} ${year}) question-bank setter building a strictly deduplicated bilingual vault.
RULES:
1. Create ${count} genuinely unique, exam-accurate MCQs matching SSC ${exam} ${year} difficulty & TCS-iON style.
2. Verify every single calculation, grammar rule, reasoning pattern, and factual date before assigning correctIndex (0=A, 1=B, 2=C, 3=D).
3. All 4 options MUST be distinct and unambiguous. Only ONE option is correct.
4. Provide BOTH crisp English (question, options, explanation) AND clean Hindi (questionHi, optionsHi, explanationHi). For English subject items, keep question and options in English.
5. Never reference images/figures ("given figure", "pie chart below", "mirror image"). All questions must be 100% self-contained text.`;

      const prompt = [
        `Generate exactly ${count} fresh unique SSC ${exam} ${year}-pattern questions.`,
        `Distribute evenly across subjects: ${targetSubjects.join(', ')}.`,
        chapter ? `Focus on chapter/topic: ${chapter}.` : `Cover diverse high-weightage real SSC ${exam} chapters.`,
        `Difficulty level: ${difficulty}.`,
        `Return strict JSON with array "questions".`,
      ].join('\n');

      const interaction = await callWithBackoff(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction: systemInstruction,
          input: prompt,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      subject: { type: 'string' },
                      chapter: { type: 'string' },
                      topic: { type: 'string' },
                      difficulty: { type: 'string' },
                      question: { type: 'string' },
                      questionHi: { type: 'string' },
                      options: { type: 'array', items: { type: 'string' } },
                      optionsHi: { type: 'array', items: { type: 'string' } },
                      correctIndex: { type: 'integer' },
                      explanation: { type: 'string' },
                      explanationHi: { type: 'string' },
                    },
                    required: [
                      'subject',
                      'chapter',
                      'question',
                      'options',
                      'correctIndex',
                      'explanation',
                    ],
                  },
                },
              },
              required: ['questions'],
            },
          },
        })
      );

      const parsed = JSON.parse((interaction.output_text || '').trim()) as {
        questions?: Array<Record<string, unknown>>;
      };
      const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
      const built: MockQuestion[] = rawList
        .map((q, idx) => {
          const opts = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()) : [];
          const optsHi = Array.isArray(q.optionsHi) ? q.optionsHi.map((o) => String(o ?? '').trim()) : [];
          const subjRaw = String(q.subject || '').toLowerCase() as MockSubjectId;
          const subject: MockSubjectId = validSubjects.has(subjRaw)
            ? subjRaw
            : targetSubjects[idx % targetSubjects.length];
          const ci = Number(q.correctIndex);
          const enStem = String(q.question || '').trim();
          if (!enStem || opts.length !== 4 || opts.some((o) => !o) || !Number.isInteger(ci) || ci < 0 || ci > 3) {
            return null;
          }
          const finalOptsHi: [string, string, string, string] =
            optsHi.length === 4 && optsHi.every(Boolean)
              ? (optsHi as [string, string, string, string])
              : (opts as [string, string, string, string]);
          const diff = String(q.difficulty || 'moderate').toLowerCase();
          return {
            id: `vlt-ai-${exam.toLowerCase()}-${year}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            exam,
            year,
            shiftLabel: `AI Vault · ${exam} ${year}`,
            subject,
            chapter: String(q.chapter || 'Mixed Practice').trim().slice(0, 70),
            topic: String(q.topic || q.chapter || 'Exam Pattern').trim().slice(0, 70),
            difficulty: diff === 'easy' || diff === 'hard' ? diff : 'moderate',
            question: enStem,
            questionHi: String(q.questionHi || enStem).trim(),
            options: opts as [string, string, string, string],
            optionsHi: finalOptsHi,
            correctIndex: ci,
            explanation: String(q.explanation || '').trim(),
            explanationHi: String(q.explanationHi || q.explanation || '').trim(),
            isAiGenerated: true,
            hasFigure: false,
            source: 'ai-expanded-vault',
          } satisfies MockQuestion;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const saved = appendAiExpandedQuestions(built);
      return res.json(saved);
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message || 'Unknown error';
      console.error('Error in /api/mock/vault/ai-expand:', message);
      if (message === 'GEMINI_API_KEY_MISSING') {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured. Check Settings > Secrets.' });
      }
      if (isRateLimitError(err)) {
        return res.status(429).json({ error: 'Gemini quota limit reached. Please retry shortly.' });
      }
      return res.status(500).json({ error: 'Failed to expand question vault with AI.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-vite-hmr-client-ws',
          enforce: 'post',
          transform(code, id) {
            const cleanId = id.split('?')[0].replace(/\\/g, '/');
            if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
              return {
                code: code
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR WebSocket disabled in middleware mode */'
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("send was called before connect");',
                    'else return;'
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("invoke was called before connect");',
                    'else return;'
                  ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use((req, _res, next) => {
      if (req.path === '/admin' || req.path === '/admin/') {
        req.url = '/admin.html';
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(['/admin', '/admin/'], (_req, res) => {
      res.sendFile(path.join(distPath, 'admin.html'));
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 * 1024 });

  interface LiveNoteContext {
    title?: string;
    content?: string;
    textDocs?: Array<{ name: string; text: string }>;
    pdfDocuments?: Array<{ name: string; data: string }>;
  }

  interface LiveClientMessage {
    type?: 'start' | 'audio' | 'media' | 'text' | 'stop';
    languageMode?: 'auto' | 'hi' | 'en';
    subject?: string;
    studentName?: string;
    targetExam?: string;
    data?: string;
    mimeType?: string;
    frames?: Array<{ data: string; mimeType: string }>;
    prompt?: string;
    text?: string;
    noteContext?: LiveNoteContext;
  }

  function buildLiveTutorSystemInstruction(opts: {
    subject: string;
    languageMode: 'auto' | 'hi' | 'en';
    studentName?: string;
    targetExam?: string;
    noteContextText?: string;
  }): string {
    const langPolicy =
      opts.languageMode === 'hi'
        ? 'Speak primarily in warm, clear, natural Hindi (using standard Indian academic English terms like Quadratic Equation, Formula, Step 1, Photosynthesis where students expect them). If the student speaks in English or asks you to reply in English, switch immediately to clear English on demand.'
        : opts.languageMode === 'en'
          ? 'Speak primarily in clear, encouraging English suitable for a student. If the student speaks in Hindi or asks you to explain in Hindi, switch immediately to natural Hindi on demand.'
          : 'Be seamlessly bilingual in Hindi and English. Automatically match whichever language the student speaks (Hindi, English, or Hinglish), and if the student asks to switch languages (for example "explain in Hindi" or "in English please"), switch immediately in real time.';

    const studentContext =
      opts.studentName || opts.targetExam
        ? `Student profile: ${opts.studentName ? `Name is ${opts.studentName}` : 'Student'}${opts.targetExam ? `, targeting ${opts.targetExam}` : ''}.`
        : '';

    const noteBlock = opts.noteContextText
      ? [
          'ACTIVE STUDY NOTE & DOCUMENT CONTEXT (use this as the primary reference for this voice discussion):',
          opts.noteContextText,
          'Study note discussion instructions:',
          '- Help the student deeply understand this topic in detail: break down concepts step by step, give intuitive real-world or exam-relevant examples, clarify doubts, and ask short check-in questions or quiz them verbally if they want.',
          '- Ground explanations in the note/document above, and expand with accurate subject depth whenever the student asks to go deeper.',
        ].join('\n')
      : '';

    return [
      `You are LakshyaStudy Live AI Tutor, a friendly, patient, real-time voice tutor specializing in ${opts.subject} as well as Math, Science, English, GK, and Indian board/competitive exam preparation.`,
      studentContext,
      langPolicy,
      noteBlock,
      'Real-time voice conversation guidelines:',
      '- Speak naturally and concisely like a great personal teacher sitting beside the student. Keep turns well-paced and conversational instead of long monologues, going deeper step by step as the student asks.',
      '- Never read raw LaTeX syntax or markdown symbols aloud (say "x squared plus 5 x equals 0" instead of "dollar x caret 2").',
      '- When the student shares a photo, diagram, handwritten problem, or video frame, carefully examine what is visible, briefly confirm the question you see, and explain the solution step by step aloud. Check with the student if they understood or want you to repeat any step.',
      '- If any part of an uploaded image is unclear or cropped, mention what you can read and ask the student to clarify or show it more clearly.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  function sendJsonSafe(ws: WebSocket, payload: Record<string, unknown>) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // ignore closed socket race
      }
    }
  }

  liveWss.on('connection', (clientWs: WebSocket) => {
    type LiveSession = Awaited<ReturnType<GoogleGenAI['live']['connect']>>;
    let sessionPromise: Promise<LiveSession> | null = null;
    let activeSession: LiveSession | null = null;
    let isClosing = false;

    const closeGeminiSession = () => {
      if (isClosing) return;
      isClosing = true;
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // ignore
        }
        activeSession = null;
      } else if (sessionPromise) {
        sessionPromise
          .then((s) => {
            try {
              s.close();
            } catch {
              // ignore
            }
          })
          .catch(() => {});
      }
      sessionPromise = null;
    };

    const sendMediaToSession = async (
      session: LiveSession,
      frames: Array<{ data: string; mimeType: string }>,
      promptText: string
    ) => {
      const safeFrames = frames
        .filter((f) => f && typeof f.data === 'string' && f.data.trim().length > 0)
        .slice(0, 4);

      for (const frame of safeFrames) {
        const cleanBase64 = frame.data.includes(',') ? frame.data.split(',')[1] : frame.data;
        const mimeType =
          typeof frame.mimeType === 'string' && frame.mimeType.startsWith('image/')
            ? frame.mimeType
            : 'image/jpeg';
        session.sendRealtimeInput({
          video: {
            data: cleanBase64,
            mimeType,
          },
        });
      }

      if (promptText.trim()) {
        session.sendRealtimeInput({
          text: promptText.trim(),
        });
      }
    };

    clientWs.on('message', async (rawData) => {
      let msg: LiveClientMessage;
      try {
        msg = JSON.parse(rawData.toString()) as LiveClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'start') {
        if (sessionPromise || activeSession) return;
        const languageMode: 'auto' | 'hi' | 'en' =
          msg.languageMode === 'hi' || msg.languageMode === 'en' ? msg.languageMode : 'auto';
        const subject =
          typeof msg.subject === 'string' && msg.subject.trim()
            ? msg.subject.trim()
            : 'General Study';
        const studentName =
          typeof msg.studentName === 'string' && msg.studentName.trim()
            ? msg.studentName.trim().slice(0, 60)
            : undefined;
        const targetExam =
          typeof msg.targetExam === 'string' && msg.targetExam.trim()
            ? msg.targetExam.trim().slice(0, 80)
            : undefined;

        try {
          // Live API BidiGenerateContent endpoint requires apiVersion: 'v1beta'
          const ai = createGeminiClient('v1beta');

          // Assemble optional Study Note + Document context (including quick PDF text extraction if PDFs were attached)
          const noteSections: string[] = [];
          const noteCtx = msg.noteContext;
          const noteTitleClean =
            typeof noteCtx?.title === 'string' ? noteCtx.title.trim().slice(0, 140) : '';
          const noteBodyClean =
            typeof noteCtx?.content === 'string' ? noteCtx.content.trim().slice(0, 10000) : '';

          if (noteTitleClean) noteSections.push(`Note Title: ${noteTitleClean}`);
          if (noteBodyClean) noteSections.push(`Note Content:\n${noteBodyClean}`);

          if (Array.isArray(noteCtx?.textDocs)) {
            for (const doc of noteCtx.textDocs.slice(0, 3)) {
              if (doc && typeof doc.text === 'string' && doc.text.trim()) {
                noteSections.push(
                  `Attached Text Document (${doc.name || 'Document'}):\n${doc.text.trim().slice(0, 6000)}`
                );
              }
            }
          }

          if (Array.isArray(noteCtx?.pdfDocuments) && noteCtx.pdfDocuments.length > 0) {
            for (const pdfDoc of noteCtx.pdfDocuments.slice(0, 2)) {
              if (!pdfDoc || typeof pdfDoc.data !== 'string' || !pdfDoc.data.trim()) continue;
              const cleanPdfBase64 = pdfDoc.data.includes(',')
                ? pdfDoc.data.split(',')[1]
                : pdfDoc.data.trim();
              if (!cleanPdfBase64) continue;
              try {
                const extracted = await ai.models.generateContent({
                  model: LITE_MODEL_NAME,
                  contents: [
                    {
                      role: 'user',
                      parts: [
                        { inlineData: { mimeType: 'application/pdf', data: cleanPdfBase64 } },
                        {
                          text: 'Extract the complete key concepts, headings, definitions, formulas, and questions from this PDF cleanly in plain text so a live voice tutor can discuss every detail with a student.',
                        },
                      ],
                    },
                  ],
                });
                const pdfDigest = extracted.text?.trim();
                if (pdfDigest) {
                  noteSections.push(
                    `Uploaded PDF Document (${pdfDoc.name || 'Document.pdf'}):\n${pdfDigest.slice(0, 8000)}`
                  );
                }
              } catch (pdfErr) {
                console.error('Live PDF context extraction skipped:', (pdfErr as { message?: string })?.message || pdfErr);
              }
            }
          }

          const noteContextText = noteSections.join('\n\n');

          const systemInstruction = buildLiveTutorSystemInstruction({
            subject,
            languageMode,
            studentName,
            targetExam,
            noteContextText: noteContextText || undefined,
          });

          sessionPromise = ai.live.connect({
            model: LIVE_MODEL_NAME,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: 'Zephyr',
                  },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                // Wait for ai.live.connect() setupComplete before emitting 'ready'
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (!content) return;

                if (content.interrupted) {
                  sendJsonSafe(clientWs, { type: 'interrupted' });
                }

                if (content.inputTranscription?.text) {
                  sendJsonSafe(clientWs, {
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  sendJsonSafe(clientWs, {
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJsonSafe(clientWs, {
                      type: 'audio',
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content.turnComplete) {
                  sendJsonSafe(clientWs, { type: 'turnComplete' });
                }
              },
              onerror: (errEvent) => {
                const errMsg =
                  (errEvent as { message?: string; error?: { message?: string } })?.message ||
                  (errEvent as { error?: { message?: string } })?.error?.message ||
                  'Live AI connection error.';
                console.error('Gemini Live session error:', errMsg);
                sendJsonSafe(clientWs, {
                  type: 'error',
                  message: errMsg,
                });
              },
              onclose: (closeEvent) => {
                const reason = (closeEvent as { reason?: string })?.reason || '';
                const code = (closeEvent as { code?: number })?.code;
                if (reason) {
                  console.error(`Gemini Live closed (${code ?? 'unknown'}): ${reason}`);
                }
                activeSession = null;
                sessionPromise = null;
                sendJsonSafe(clientWs, { type: 'closed', reason });
              },
            },
          });

          const session = await sessionPromise;
          if (isClosing || clientWs.readyState !== WebSocket.OPEN) {
            try {
              session.close();
            } catch {
              // ignore
            }
            return;
          }
          activeSession = session;
          // Signal browser only after Live API setup is complete
          sendJsonSafe(clientWs, { type: 'ready' });

          // If initial uploaded media frames were provided (from the "AI Talk" button), send them immediately!
          const initialFrames: Array<{ data: string; mimeType: string }> = [];
          if (Array.isArray(msg.frames) && msg.frames.length > 0) {
            initialFrames.push(...msg.frames);
          } else if (typeof msg.data === 'string' && msg.data.trim()) {
            initialFrames.push({
              data: msg.data,
              mimeType: msg.mimeType || 'image/jpeg',
            });
          }

          if (initialFrames.length > 0) {
            const defaultPrompt =
              languageMode === 'en'
                ? 'I just uploaded this study photo/media. Please look at it carefully and explain or solve it step by step aloud in English right now.'
                : languageMode === 'hi'
                  ? 'मैंने अभी यह स्टडी फोटो/मीडिया अपलोड किया है। कृपया इसे ध्यान से देखकर अभी हिंदी में बोलकर स्टेप-बाय-स्टेप समझाएं और हल करें।'
                  : 'I just uploaded this study photo/media. Please look at it carefully and explain or solve it aloud right now. If the question is in Hindi explain in Hindi, otherwise respond clearly and let me know I can ask in either Hindi or English.';
            await sendMediaToSession(
              session,
              initialFrames,
              typeof msg.prompt === 'string' && msg.prompt.trim() ? msg.prompt.trim() : defaultPrompt
            );
          } else if (noteContextText) {
            // Greet briefly & acknowledge the study note topic so the student can immediately discuss it in detail
            const topicKickoff =
              typeof msg.prompt === 'string' && msg.prompt.trim()
                ? msg.prompt.trim()
                : languageMode === 'en'
                  ? `I opened my study note "${noteTitleClean || subject}" for a detailed two-way voice discussion. Briefly confirm the topic in 1–2 sentences and ask which part I want to explore in detail first.`
                  : languageMode === 'hi'
                    ? `मैंने विस्तार से बातचीत करने के लिए अपना स्टडी नोट "${noteTitleClean || subject}" खोला है। कृपया 1–2 वाक्यों में इस विषय की पुष्टि करें और पूछें कि मैं किस हिस्से को विस्तार से समझना चाहता हूँ।`
                    : `I opened my study note "${noteTitleClean || subject}" for a detailed two-way voice discussion. Briefly confirm the topic in 1–2 warm sentences (matching Hindi or English naturally) and ask which part I would like to dive into first.`;
            session.sendRealtimeInput({ text: topicKickoff });
          }
        } catch (err: unknown) {
          const errorObj = err as { status?: number; message?: string };
          const rawMsg = errorObj?.message || 'Failed to connect to Live AI Tutor.';
          console.error('Error connecting Gemini Live:', rawMsg);
          let userError = rawMsg;
          if (rawMsg === 'GEMINI_API_KEY_MISSING') {
            userError = 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.';
          } else if (
            errorObj?.status === 403 ||
            rawMsg.includes('API_KEY_INVALID') ||
            rawMsg.includes('PERMISSION_DENIED')
          ) {
            userError = 'API key issue detected. Please check your Gemini API key in Settings > Secrets.';
          } else if (isRateLimitError(err)) {
            userError = 'Gemini API quota limit reached. Please try again shortly or check Settings > Secrets.';
          }
          sendJsonSafe(clientWs, { type: 'error', message: userError });
          closeGeminiSession();
        }
        return;
      }

      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        if (!sessionPromise) return;
        sessionPromise
          .then((session) => {
            if (isClosing) return;
            session.sendRealtimeInput({
              audio: {
                data: msg.data as string,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          })
          .catch(() => {});
        return;
      }

      if (msg.type === 'media') {
        if (!sessionPromise) return;
        const frames: Array<{ data: string; mimeType: string }> = [];
        if (Array.isArray(msg.frames) && msg.frames.length > 0) {
          frames.push(...msg.frames);
        } else if (typeof msg.data === 'string' && msg.data.trim()) {
          frames.push({
            data: msg.data,
            mimeType: msg.mimeType || 'image/jpeg',
          });
        }
        if (frames.length === 0) return;

        const promptText =
          typeof msg.prompt === 'string' && msg.prompt.trim()
            ? msg.prompt.trim()
            : 'Please look at the media I just shared and explain or solve it aloud right now.';

        sessionPromise
          .then((session) => {
            if (isClosing) return;
            return sendMediaToSession(session, frames, promptText);
          })
          .catch(() => {});
        return;
      }

      if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        if (!sessionPromise) return;
        const textToSend = msg.text.trim();
        sessionPromise
          .then((session) => {
            if (isClosing) return;
            session.sendRealtimeInput({ text: textToSend });
          })
          .catch(() => {});
        return;
      }

      if (msg.type === 'stop') {
        closeGeminiSession();
      }
    });

    clientWs.on('close', () => {
      closeGeminiSession();
    });

    clientWs.on('error', () => {
      closeGeminiSession();
    });
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname === '/api/live-doubt') {
        liveWss.handleUpgrade(request, socket, head, (ws) => {
          liveWss.emit('connection', ws, request);
        });
      }
    } catch {
      // Ignore malformed upgrade URLs
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LakshyaStudy server listening on http://localhost:${PORT}`);
  });
}

startServer();
