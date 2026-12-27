import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { Language, NoteAttachment, StudyNote, SubjectId, UserProfile } from '../types';
import { getSubjectLabel, UI_TEXT } from '../i18n';
import { formatFileSize, getAttachmentBlob } from '../lib/noteAttachmentDb';
import { createId } from '../lib/studyStorage';

interface UploadedContextDoc {
  id: string;
  name: string;
  kind: 'pdf' | 'image' | 'text' | 'audio';
  mimeType: string;
  sizeBytes: number;
  data?: string; // base64 data URL for pdf/image/audio
  textContent?: string; // plain text for .txt/.md/.csv
}

interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  contextLabels?: string[];
  createdAt: string;
}

export interface NoteAiAssistantPanelProps {
  lang: Language;
  activeNote: StudyNote | null;
  focusedAttachmentId?: string | null;
  userProfile?: UserProfile | null;
  onClose: () => void;
  onSaveAsNewNote: (data: { title: string; content: string; subject: SubjectId }) => void;
  onAppendToActiveNote?: (note: StudyNote, appendedMarkdown: string) => void;
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

async function compressImageBlobToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 1400;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function classifyUploadedFile(file: File): UploadedContextDoc['kind'] | null {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/.test(name)) return 'image';
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|webm)$/.test(name)) return 'audio';
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    /\.(txt|md|markdown|csv|json)$/.test(name)
  ) {
    return 'text';
  }
  return null;
}

export function NoteAiAssistantPanel({
  lang,
  activeNote,
  focusedAttachmentId = null,
  userProfile,
  onClose,
  onSaveAsNewNote,
  onAppendToActiveNote,
}: NoteAiAssistantPanelProps) {
  const t = UI_TEXT[lang];

  const [detailLevel, setDetailLevel] = useState<'detailed' | 'concise'>('detailed');
  const [includeActiveNote, setIncludeActiveNote] = useState<boolean>(Boolean(activeNote));
  const [selectedNoteAttIds, setSelectedNoteAttIds] = useState<string[]>(() => {
    if (!activeNote?.attachments?.length) return [];
    if (focusedAttachmentId) return [focusedAttachmentId];
    return activeNote.attachments.map((a) => a.id);
  });
  const [uploadedDocs, setUploadedDocs] = useState<UploadedContextDoc[]>([]);
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [streamingText, setStreamingText] = useState<string>('');
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [appendedIds, setAppendedIds] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Keep active note attachment selection synchronized when user switches notes or clicks a specific file's Ask AI button
  useEffect(() => {
    if (!activeNote) {
      setIncludeActiveNote(false);
      setSelectedNoteAttIds([]);
      return;
    }
    setIncludeActiveNote(true);
    const allIds = (activeNote.attachments || []).map((a) => a.id);
    if (focusedAttachmentId && allIds.includes(focusedAttachmentId)) {
      setSelectedNoteAttIds([focusedAttachmentId]);
    } else {
      setSelectedNoteAttIds(allIds);
    }
  }, [activeNote?.id, focusedAttachmentId, activeNote]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText.length, isLoading]);

  const activeNoteAttachments = useMemo(
    () => activeNote?.attachments || [],
    [activeNote]
  );

  const hasAnyContext =
    (includeActiveNote && Boolean(activeNote?.content?.trim() || selectedNoteAttIds.length > 0)) ||
    uploadedDocs.length > 0;

  const toggleNoteAttachment = (attId: string) => {
    setSelectedNoteAttIds((prev) =>
      prev.includes(attId) ? prev.filter((id) => id !== attId) : [...prev, attId]
    );
  };

  const handleUploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setErrorMsg(null);

    const added: UploadedContextDoc[] = [];
    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) {
        setErrorMsg(t.noteFileTooLarge);
        continue;
      }
      const kind = classifyUploadedFile(file);
      if (!kind) {
        setErrorMsg(t.noteAiUnsupportedFile);
        continue;
      }

      try {
        if (kind === 'text') {
          const textContent = (await file.text()).slice(0, 18000);
          added.push({
            id: createId('doc'),
            name: file.name,
            kind,
            mimeType: file.type || 'text/plain',
            sizeBytes: file.size,
            textContent,
          });
        } else if (kind === 'image') {
          const dataUrl = await compressImageBlobToDataUrl(file);
          added.push({
            id: createId('doc'),
            name: file.name,
            kind,
            mimeType: 'image/jpeg',
            sizeBytes: file.size,
            data: dataUrl,
          });
        } else {
          const dataUrl = await blobToDataUrl(file);
          added.push({
            id: createId('doc'),
            name: file.name,
            kind,
            mimeType: file.type || (kind === 'pdf' ? 'application/pdf' : 'audio/webm'),
            sizeBytes: file.size,
            data: dataUrl,
          });
        }
      } catch {
        setErrorMsg(
          lang === 'hi'
            ? `"${file.name}" फाइल पढ़ने में समस्या आई। कृपया दूसरी फाइल चुनें।`
            : `Could not read "${file.name}". Please try another file.`
        );
      }
    }

    if (added.length > 0) {
      setUploadedDocs((prev) => [...prev, ...added].slice(0, 5));
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    await handleUploadFiles(files);
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      await handleUploadFiles(pastedFiles);
    }
  };

  const hydrateSelectedNoteAttachments = async (
    attachments: NoteAttachment[],
    selectedIds: string[]
  ): Promise<
    Array<{ name: string; mimeType: string; data?: string; textContent?: string }>
  > => {
    const idSet = new Set(selectedIds);
    const chosen = attachments.filter((att) => idSet.has(att.id));
    const results: Array<{
      name: string;
      mimeType: string;
      data?: string;
      textContent?: string;
    }> = [];

    for (const att of chosen) {
      if (att.kind === 'text') {
        if (att.textContent?.trim()) {
          results.push({
            name: att.name,
            mimeType: att.mimeType || 'text/plain',
            textContent: att.textContent,
          });
        } else {
          const blob = await getAttachmentBlob(att.id);
          if (blob) {
            results.push({
              name: att.name,
              mimeType: att.mimeType || 'text/plain',
              textContent: (await blob.text()).slice(0, 18000),
            });
          }
        }
        continue;
      }

      const blob = await getAttachmentBlob(att.id);
      if (att.kind === 'image') {
        if (blob) {
          const dataUrl = await compressImageBlobToDataUrl(blob);
          results.push({ name: att.name, mimeType: 'image/jpeg', data: dataUrl });
        } else if (att.previewDataUrl) {
          results.push({ name: att.name, mimeType: 'image/jpeg', data: att.previewDataUrl });
        }
      } else if (blob) {
        const dataUrl = await blobToDataUrl(blob);
        results.push({
          name: att.name,
          mimeType: att.mimeType || (att.kind === 'pdf' ? 'application/pdf' : 'audio/webm'),
          data: dataUrl,
        });
      }
    }

    return results;
  };

  const submitPrompt = async (overrideQuestion?: string) => {
    const questionText = (overrideQuestion !== undefined ? overrideQuestion : inputText).trim();
    if (!questionText && !hasAnyContext) {
      setErrorMsg(t.noteAiContextEmptyHint);
      return;
    }

    setErrorMsg(null);
    setIsLoading(true);
    setStreamingText('');
    if (overrideQuestion === undefined) {
      setInputText('');
    }

    const contextLabels: string[] = [];
    if (includeActiveNote && activeNote) {
      contextLabels.push(activeNote.title);
    }
    for (const att of activeNoteAttachments) {
      if (selectedNoteAttIds.includes(att.id)) {
        contextLabels.push(att.name);
      }
    }
    for (const doc of uploadedDocs) {
      contextLabels.push(doc.name);
    }

    const userMsg: AssistantChatMessage = {
      id: createId('nai'),
      role: 'user',
      text:
        questionText ||
        (lang === 'hi'
          ? 'इस नोट / डॉक्यूमेंट का सारांश और मुख्य बिंदु बताइए।'
          : 'Summarize this note/document and highlight the key takeaways.'),
      contextLabels: messages.length === 0 ? contextLabels : undefined,
      createdAt: new Date().toISOString(),
    };

    const historyForApi = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);

    try {
      const noteDocs =
        includeActiveNote && activeNote
          ? await hydrateSelectedNoteAttachments(activeNoteAttachments, selectedNoteAttIds)
          : [];

      const extraDocs = uploadedDocs.map((d) => ({
        name: d.name,
        mimeType: d.mimeType,
        data: d.data,
        textContent: d.textContent,
      }));

      const allDocuments = [...noteDocs, ...extraDocs].slice(0, 5);

      const response = await fetch('/api/note-ai-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          stream: true,
          question: userMsg.text,
          noteTitle: includeActiveNote && activeNote ? activeNote.title : undefined,
          noteContent: includeActiveNote && activeNote ? activeNote.content : undefined,
          subject: activeNote ? getSubjectLabel(activeNote.subject, 'en') : 'General Study',
          language: lang,
          detailLevel,
          studentName: userProfile?.name,
          targetExam: userProfile?.targetExam,
          documents: allDocuments,
          history: historyForApi,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      let finalAnswer = '';

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const rawEvent of events) {
            const line = rawEvent.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            let payload: { delta?: string; done?: boolean; error?: string };
            try {
              payload = JSON.parse(jsonStr) as { delta?: string; done?: boolean; error?: string };
            } catch {
              continue;
            }

            if (payload.error) {
              throw new Error(payload.error);
            }
            if (payload.delta) {
              finalAnswer += payload.delta;
              setStreamingText(finalAnswer);
            }
          }
        }
      } else {
        const data = (await response.json()) as { answer?: string; error?: string };
        if (!response.ok) {
          throw new Error(data?.error || 'Request failed');
        }
        finalAnswer = data.answer || '';
      }

      if (!finalAnswer.trim()) {
        throw new Error(
          lang === 'hi'
            ? 'AI से कोई उत्तर प्राप्त नहीं हुआ। कृपया फिर से प्रयास करें।'
            : 'No answer returned by the AI. Please try again.'
        );
      }

      const aiMsg: AssistantChatMessage = {
        id: createId('nai'),
        role: 'assistant',
        text: finalAnswer.trim(),
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reach Note AI assistant.';
      setErrorMsg(msg);
    } finally {
      setStreamingText('');
      setIsLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleSaveReplyAsNewNote = (msg: AssistantChatMessage, idx: number) => {
    let promptLabel = '';
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        promptLabel = messages[i].text;
        break;
      }
    }
    const baseTitle =
      activeNote?.title ||
      uploadedDocs[0]?.name.replace(/\.[^.]+$/, '') ||
      promptLabel ||
      (lang === 'hi' ? 'AI डॉक्यूमेंट नोट्स' : 'AI Document Notes');
    const title = `${baseTitle.slice(0, 56)} — AI`;

    onSaveAsNewNote({
      title,
      content: msg.text,
      subject: activeNote?.subject || 'other',
    });
    setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const handleAppendReplyToActiveNote = (msg: AssistantChatMessage) => {
    if (!activeNote || !onAppendToActiveNote) return;
    onAppendToActiveNote(activeNote, msg.text);
    setAppendedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const quickActions = useMemo(
    () =>
      lang === 'hi'
        ? [
            {
              label: t.noteAiQuickSummarize,
              prompt:
                'इस नोट / अपलोड किए गए डॉक्यूमेंट का साफ़, परीक्षा-उपयोगी सारांश बुलेट पॉइंट्स में बनाइए।',
            },
            {
              label: t.noteAiQuickExplain,
              prompt:
                'इस नोट / डॉक्यूमेंट के मुख्य कॉन्सेप्ट्स को बहुत आसान भाषा और उदाहरण के साथ समझाइए।',
            },
            {
              label: t.noteAiQuickFormulas,
              prompt:
                'इस नोट / डॉक्यूमेंट से सभी महत्वपूर्ण सूत्र (Formulas), परिभाषाएं और याद रखने योग्य तथ्य निकालकर सूची बनाइए।',
            },
            {
              label: t.noteAiQuickQuiz,
              prompt:
                'इस नोट / डॉक्यूमेंट पर आधारित 5 महत्वपूर्ण परीक्षा अभ्यास प्रश्न और उनके सटीक उत्तर बनाइए।',
            },
          ]
        : [
            {
              label: t.noteAiQuickSummarize,
              prompt:
                'Create a clear, exam-ready bullet-point summary of this note / uploaded document.',
            },
            {
              label: t.noteAiQuickExplain,
              prompt:
                'Explain the core concepts in this note / uploaded document in simple, easy-to-understand terms with an example.',
            },
            {
              label: t.noteAiQuickFormulas,
              prompt:
                'Extract all key formulas, definitions, rules, and high-yield exam facts from this note / document.',
            },
            {
              label: t.noteAiQuickQuiz,
              prompt:
                'Create 5 exam-style practice questions with concise solutions based on this note / document.',
            },
          ],
    [
      lang,
      t.noteAiQuickExplain,
      t.noteAiQuickFormulas,
      t.noteAiQuickQuiz,
      t.noteAiQuickSummarize,
    ]
  );

  const renderDocKindIcon = (kind: UploadedContextDoc['kind']) => {
    if (kind === 'image') return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-indigo-600" />;
    if (kind === 'audio') return <Mic className="h-3.5 w-3.5 shrink-0 text-amber-600" />;
    return <FileText className="h-3.5 w-3.5 shrink-0 text-rose-600" />;
  };

  return (
    <section
      aria-label={t.noteAiTitle}
      className="border-b border-violet-200/80 bg-gradient-to-br from-violet-50/75 via-indigo-50/35 to-white px-5 py-5"
      onPaste={handlePaste}
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-700 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">{t.noteAiTitle}</h3>
            <p className="mt-0.5 text-xs text-slate-600">{t.noteAiSubtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Detail Level Segmented Control (same style as AI Doubt Solver) */}
          <div className="flex items-center gap-1 rounded-lg bg-white/90 p-1 ring-1 ring-violet-200/70">
            <button
              type="button"
              onClick={() => setDetailLevel('detailed')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                detailLevel === 'detailed'
                  ? 'bg-violet-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-violet-800'
              }`}
            >
              {t.detailModeDetailed}
            </button>
            <button
              type="button"
              onClick={() => setDetailLevel('concise')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                detailLevel === 'concise'
                  ? 'bg-violet-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-violet-800'
              }`}
            >
              {t.detailModeConcise}
            </button>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-900 transition-colors hover:bg-violet-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-violet-600" />
            {t.noteAiUploadDocBtn}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.markdown,.csv,.json,image/*,audio/*"
            onChange={handleFileInputChange}
            className="hidden"
          />

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setErrorMsg(null);
              }}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.noteAiClearChatBtn}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeCameraBtn}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Active Context Selector (Saved Note + Note Attachments + Directly Uploaded Documents) */}
      <div className="mt-4 rounded-xl border border-violet-200/70 bg-white/85 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            {activeNote ? (
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-800 select-none">
                <input
                  type="checkbox"
                  checked={includeActiveNote}
                  onChange={(e) => setIncludeActiveNote(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-violet-700 focus:ring-violet-600"
                />
                <span className="truncate max-w-[260px] sm:max-w-[360px]">
                  {t.noteAiIncludeNoteLabel}:{' '}
                  <strong className="font-semibold text-violet-950">{activeNote.title}</strong>
                </span>
              </label>
            ) : (
              <span className="text-slate-600">{t.noteAiContextEmptyHint}</span>
            )}
          </div>

          <span className="text-[11px] text-slate-500">
            PDF · JPG / PNG · TXT / MD · Audio
          </span>
        </div>

        {/* Attached files from active note + newly uploaded files */}
        {((includeActiveNote && activeNoteAttachments.length > 0) || uploadedDocs.length > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5">
            {includeActiveNote &&
              activeNoteAttachments.map((att) => {
                const checked = selectedNoteAttIds.includes(att.id);
                return (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => toggleNoteAttachment(att.id)}
                    aria-pressed={checked}
                    className={`inline-flex max-w-[240px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      checked
                        ? 'border-violet-300 bg-violet-50 text-violet-950'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Paperclip className="h-3 w-3 shrink-0" />
                    <span className="truncate">{att.name}</span>
                    <span className="font-mono-num text-[10px] opacity-70 shrink-0">
                      {formatFileSize(att.sizeBytes)}
                    </span>
                  </button>
                );
              })}

            {uploadedDocs.map((doc) => (
              <div
                key={doc.id}
                className="inline-flex max-w-[260px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/75 px-2.5 py-1 text-xs font-medium text-indigo-950"
              >
                {renderDocKindIcon(doc.kind)}
                <span className="truncate">{doc.name}</span>
                <span className="font-mono-num text-[10px] text-indigo-700/80 shrink-0">
                  {formatFileSize(doc.sizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setUploadedDocs((prev) => prev.filter((item) => item.id !== doc.id))
                  }
                  aria-label={t.deleteBtn}
                  className="ml-0.5 rounded p-0.5 text-indigo-600 hover:bg-indigo-100 hover:text-indigo-950"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick One-Click Study Actions */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {quickActions.map((action) => (
          <button
            key={action.label}
            type="button"
            disabled={isLoading || !hasAnyContext}
            onClick={() => submitPrompt(action.prompt)}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-violet-200/80 bg-white px-3 py-1 text-xs font-medium text-violet-900 transition-colors hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {action.label}
          </button>
        ))}
      </div>

      {/* Conversation History & Streaming Output */}
      {(messages.length > 0 || streamingText || isLoading) && (
        <div className="mt-4 max-h-[380px] space-y-3 overflow-y-auto rounded-xl border border-slate-200/80 bg-white/95 p-4">
          {messages.map((msg, idx) => (
            <div
              key={msg.id}
              className={
                msg.role === 'user'
                  ? 'ml-auto max-w-2xl rounded-xl border border-blue-200/80 bg-blue-50/65 px-4 py-3'
                  : 'rounded-xl border border-slate-200/80 bg-slate-50/55 px-4 py-3.5'
              }
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">
                  {msg.role === 'user'
                    ? lang === 'hi'
                      ? 'आपका सवाल'
                      : 'Your Question'
                    : lang === 'hi'
                      ? 'AI नोट्स सहायक'
                      : 'Note AI Assistant'}
                </span>

                {msg.role === 'assistant' && (
                  <div className="flex flex-wrap items-center gap-1">
                    {activeNote && onAppendToActiveNote && (
                      <button
                        type="button"
                        onClick={() => handleAppendReplyToActiveNote(msg)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          appendedIds[msg.id]
                            ? 'bg-emerald-50 font-medium text-emerald-700'
                            : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                        }`}
                      >
                        {appendedIds[msg.id] ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            {t.noteAiAppendedToNoteBtn}
                          </>
                        ) : (
                          <>
                            <FilePlus2 className="h-3.5 w-3.5" />
                            {t.noteAiAppendToNoteBtn}
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSaveReplyAsNewNote(msg, idx)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                        savedIds[msg.id]
                          ? 'bg-emerald-50 font-medium text-emerald-700'
                          : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                      }`}
                    >
                      {savedIds[msg.id] ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          {t.noteAiSavedNewNoteBtn}
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          {t.noteAiSaveNewNoteBtn}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.id, msg.text)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 whitespace-nowrap shrink-0"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          {t.copiedAnswer}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          {t.copyAnswer}
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {msg.contextLabels && msg.contextLabels.length > 0 && (
                <p className="mb-1.5 truncate text-[11px] text-slate-500">
                  {msg.contextLabels.join(' · ')}
                </p>
              )}

              {msg.role === 'assistant' ? (
                <div className="tutor-prose">
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {msg.text}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-900">
                  {msg.text}
                </p>
              )}
            </div>
          ))}

          {streamingText && (
            <div className="rounded-xl border border-violet-200/80 bg-white px-4 py-3.5">
              <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">
                  {lang === 'hi' ? 'AI नोट्स सहायक' : 'Note AI Assistant'}
                </span>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
              </div>
              <div className="tutor-prose">
                <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {streamingText}
                </ReactMarkdown>
              </div>
            </div>
          )}

          {isLoading && !streamingText && (
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
              <Loader2 className="h-4 w-4 animate-spin text-violet-700" />
              <span>{t.noteAiReadingDocs}</span>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      )}

      {/* Inline Error Alert */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label={t.closeCameraBtn}
            className="text-rose-600 hover:text-rose-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Question Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitPrompt();
        }}
        className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-end"
      >
        <textarea
          rows={2}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submitPrompt();
            }
          }}
          placeholder={t.noteAiPlaceholder}
          className="flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/15"
        />
        <button
          type="submit"
          disabled={isLoading || (!inputText.trim() && !hasAnyContext)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0"
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {t.sendQuestionBtn}
        </button>
      </form>
    </section>
  );
}
