import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertCircle,
  BookmarkPlus,
  Camera,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { DoubtMessage, DoubtThread, Language, SubjectId, UserProfile } from '../types';
import { getSubjectLabel, SUBJECTS, UI_TEXT } from '../i18n';
import { createId } from '../lib/studyStorage';
import { getSubjectColor } from '../lib/subjectColors';
import {
  extractKeyframesFromVideoFile,
  type LiveMediaFrame,
} from '../lib/liveAudioClient';
import {
  LiveDoubtTalkPanel,
  type LiveInitialMediaPayload,
} from './LiveDoubtTalkPanel';

interface AttachedDoubtMedia {
  dataUrl: string;
  mimeType: string;
  frames: LiveMediaFrame[];
  label?: string;
  kind: 'image' | 'video';
}

interface DoubtSolverViewProps {
  lang: Language;
  userProfile?: UserProfile | null;
  threads: DoubtThread[];
  onThreadsChange: (next: DoubtThread[]) => void;
  onSaveToNotes: (data: { title: string; content: string; subject: SubjectId }) => void;
  prefillRequest?: { subject: SubjectId; question: string; autoOpenCamera?: boolean; key: number } | null;
}

const SAMPLE_QUESTIONS: Record<Language, Array<{ subject: SubjectId; text: string }>> = {
  hi: [
    {
      subject: 'math',
      text: 'द्विघात समीकरण 2x² - 7x + 3 = 0 को गुणनखंड विधि और सूत्र विधि दोनों से हल कीजिए।',
    },
    {
      subject: 'english',
      text: 'Active Voice से Passive Voice में बदलिए और नियम समझाइए: "The teacher is explaining the formula to the students."',
    },
    {
      subject: 'math',
      text: 'सिद्ध कीजिए: (sin θ + cos θ)² + (sin θ - cos θ)² = 2',
    },
  ],
  en: [
    {
      subject: 'math',
      text: 'Solve the quadratic equation 2x² - 7x + 3 = 0 step by step using factorization.',
    },
    {
      subject: 'english',
      text: 'Convert to Passive Voice and explain the grammar rule: "The teacher is explaining the formula to the students."',
    },
    {
      subject: 'math',
      text: 'Prove that (sin θ + cos θ)² + (sin θ - cos θ)² = 2.',
    },
  ],
};

async function compressImageFileToDataUrl(file: File | Blob): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1400;
        let width = img.naturalWidth;
        let height = img.naturalHeight;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result), mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve({ dataUrl, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function DoubtSolverView({
  lang,
  userProfile,
  threads,
  onThreadsChange,
  onSaveToNotes,
  prefillRequest,
}: DoubtSolverViewProps) {
  const t = UI_TEXT[lang];
  const [activeThreadId, setActiveThreadId] = useState<string | null>(threads[0]?.id || null);
  const [subject, setSubject] = useState<SubjectId>('math');
  const [detailLevel, setDetailLevel] = useState<'detailed' | 'concise'>('detailed');
  const [questionInput, setQuestionInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<AttachedDoubtMedia | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [streamingReply, setStreamingReply] = useState<{ threadId: string; text: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteMsgIds, setSavedNoteMsgIds] = useState<Record<string, boolean>>({});

  // Live Two-Way AI Talk state
  const [liveTalkOpen, setLiveTalkOpen] = useState(false);
  const [liveSessionKey, setLiveSessionKey] = useState(0);
  const [liveInitialMedia, setLiveInitialMedia] = useState<LiveInitialMediaPayload | null>(null);

  // Live Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeThread = threads.find((item) => item.id === activeThreadId) || null;

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCameraStream();
      setCameraError(null);
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera unavailable');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError(t.cameraError);
      }
    },
    [stopCameraStream, t.cameraError]
  );

  useEffect(() => {
    if (cameraOpen) {
      startCamera(facingMode);
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [cameraOpen, facingMode, startCamera, stopCameraStream]);

  // Handle incoming prefill requests from Daily Routine ("Ask AI" or "Snap & Ask")
  useEffect(() => {
    if (!prefillRequest) return;
    setActiveThreadId(null);
    setSubject(prefillRequest.subject);
    setQuestionInput(prefillRequest.question);
    setErrorMsg(null);
    if (prefillRequest.autoOpenCamera) {
      setCameraOpen(true);
    }
  }, [prefillRequest]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, isLoading, streamingReply?.text.length]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1400;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > maxDim || h > maxDim) {
      const scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setAttachedImage({
      dataUrl,
      mimeType: 'image/jpeg',
      frames: [{ data: dataUrl, mimeType: 'image/jpeg' }],
      label: lang === 'hi' ? 'कैमरा फोटो' : 'Camera Photo',
      kind: 'image',
    });
    setCameraOpen(false);
    setErrorMsg(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.type.startsWith('video/')) {
        const extracted = await extractKeyframesFromVideoFile(file);
        setAttachedImage({
          dataUrl: extracted.previewDataUrl,
          mimeType: 'image/jpeg',
          frames: extracted.frames,
          label: file.name,
          kind: 'video',
        });
      } else {
        const compressed = await compressImageFileToDataUrl(file);
        setAttachedImage({
          dataUrl: compressed.dataUrl,
          mimeType: compressed.mimeType,
          frames: [{ data: compressed.dataUrl, mimeType: compressed.mimeType }],
          label: file.name,
          kind: 'image',
        });
      }
      setErrorMsg(null);
    } catch {
      setErrorMsg(
        lang === 'hi'
          ? 'मीडिया फाइल पढ़ने में समस्या आई। कृपया दूसरी फोटो या वीडियो चुनें।'
          : 'Failed to load media file. Please try another photo or video.'
      );
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          const compressed = await compressImageFileToDataUrl(file);
          setAttachedImage({
            dataUrl: compressed.dataUrl,
            mimeType: compressed.mimeType,
            frames: [{ data: compressed.dataUrl, mimeType: compressed.mimeType }],
            label: lang === 'hi' ? 'पेस्ट की गई इमेज' : 'Pasted Image',
            kind: 'image',
          });
          setErrorMsg(null);
          return;
        }
      }
    }
  };

  const handleLaunchLiveTalk = (mediaPayload: LiveInitialMediaPayload | null = null) => {
    setLiveInitialMedia(mediaPayload);
    setLiveSessionKey((prev) => prev + 1);
    setLiveTalkOpen(true);
    setErrorMsg(null);
  };

  const handleAiTalkOnAttachedMedia = () => {
    if (!attachedImage) return;
    const customPrompt = questionInput.trim() || undefined;
    handleLaunchLiveTalk({
      frames: attachedImage.frames,
      previewDataUrl: attachedImage.dataUrl,
      label: attachedImage.label,
      prompt: customPrompt,
    });
  };

  const handleAiTalkOnMessagePhoto = (msg: DoubtMessage) => {
    if (!msg.imageDataUrl) return;
    handleLaunchLiveTalk({
      frames: [{ data: msg.imageDataUrl, mimeType: 'image/jpeg' }],
      previewDataUrl: msg.imageDataUrl,
      label: msg.text.slice(0, 48),
      prompt: msg.text.trim()
        ? `Please look at this uploaded study image and answer this question aloud step by step: ${msg.text.trim()}`
        : undefined,
    });
  };

  const handleStartNewThread = () => {
    setActiveThreadId(null);
    setQuestionInput('');
    setAttachedImage(null);
    setErrorMsg(null);
  };

  const handleDeleteThread = (threadId: string) => {
    const next = threads.filter((item) => item.id !== threadId);
    onThreadsChange(next);
    if (activeThreadId === threadId) {
      setActiveThreadId(next[0]?.id || null);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const handleSaveAnswerToNotes = (msg: DoubtMessage, msgIndex: number) => {
    if (!activeThread) return;
    // Find the preceding user question so the saved note has both the question and AI answer
    let precedingQuestion = '';
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (activeThread.messages[i].role === 'user') {
        precedingQuestion = activeThread.messages[i].text;
        break;
      }
    }
    const qHeader = lang === 'hi' ? '**सवाल:**' : '**Question:**';
    const aHeader = lang === 'hi' ? '**AI उत्तर:**' : '**AI Answer:**';
    const combinedContent = precedingQuestion
      ? `${qHeader}\n${precedingQuestion}\n\n${aHeader}\n${msg.text}`
      : msg.text;
    const noteTitle = (precedingQuestion || activeThread.title).slice(0, 72);

    onSaveToNotes({
      title: noteTitle,
      content: combinedContent,
      subject: activeThread.subject,
    });
    setSavedNoteMsgIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const submitQuestion = async (overrideText?: string, overrideSubject?: SubjectId) => {
    const promptText = (overrideText !== undefined ? overrideText : questionInput).trim();
    const chosenSubject = overrideSubject || (activeThread ? activeThread.subject : subject);

    if (!promptText && !attachedImage) {
      setErrorMsg(
        lang === 'hi'
          ? 'कृपया अपना सवाल लिखें या सवाल की फोटो खींचकर भेजें।'
          : 'Please type your question or attach a photo first.'
      );
      return;
    }

    setErrorMsg(null);
    setIsLoading(true);

    const nowIso = new Date().toISOString();
    const userMessage: DoubtMessage = {
      id: createId('msg'),
      role: 'user',
      text:
        promptText ||
        (lang === 'hi' ? 'फोटो में दिए गए सवाल को हल कीजिए।' : 'Solve the question shown in this photo.'),
      imageDataUrl: attachedImage?.dataUrl,
      createdAt: nowIso,
    };

    const existingHistory = activeThread
      ? activeThread.messages.map((m) => ({ role: m.role, text: m.text }))
      : [];

    const currentImagePayload = attachedImage;
    setQuestionInput('');
    setAttachedImage(null);

    // Optimistically create or update thread
    let targetThreadId = activeThread?.id;
    let workingThreads: DoubtThread[];

    if (activeThread) {
      workingThreads = threads.map((th) =>
        th.id === activeThread.id
          ? { ...th, updatedAt: nowIso, messages: [...th.messages, userMessage] }
          : th
      );
    } else {
      targetThreadId = createId('dbt');
      const threadTitle =
        promptText.slice(0, 65) ||
        (lang === 'hi'
          ? `${getSubjectLabel(chosenSubject, 'hi', true)} फोटो सवाल`
          : `${getSubjectLabel(chosenSubject, 'en', true)} Photo Question`);
      const newThread: DoubtThread = {
        id: targetThreadId,
        title: threadTitle,
        subject: chosenSubject,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [userMessage],
      };
      workingThreads = [newThread, ...threads];
      setActiveThreadId(targetThreadId);
    }

    onThreadsChange(workingThreads);

    try {
      const response = await fetch('/api/solve-doubt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          stream: true,
          question: promptText,
          subject: getSubjectLabel(chosenSubject, 'en'),
          language: lang,
          detailLevel,
          imageBase64: currentImagePayload?.dataUrl,
          imageMimeType: currentImagePayload?.mimeType,
          frames:
            currentImagePayload && currentImagePayload.frames.length > 1
              ? currentImagePayload.frames
              : undefined,
          history: existingHistory,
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
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data:'));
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
              setStreamingReply({ threadId: targetThreadId!, text: finalAnswer });
            }
          }
        }
      } else {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || 'Request failed');
        }
        finalAnswer = typeof data?.answer === 'string' ? data.answer : '';
      }

      if (!finalAnswer.trim()) {
        throw new Error(
          lang === 'hi'
            ? 'AI से कोई उत्तर प्राप्त नहीं हुआ। कृपया फिर से प्रयास करें।'
            : 'No answer returned by the AI. Please try again.'
        );
      }

      const aiMessage: DoubtMessage = {
        id: createId('msg'),
        role: 'assistant',
        text: finalAnswer.trim(),
        createdAt: new Date().toISOString(),
      };

      const updatedThreads = workingThreads.map((th) =>
        th.id === targetThreadId
          ? { ...th, updatedAt: aiMessage.createdAt, messages: [...th.messages, aiMessage] }
          : th
      );
      onThreadsChange(updatedThreads);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to reach AI tutor.';
      setErrorMsg(message);
    } finally {
      setStreamingReply(null);
      setIsLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left History Column */}
      <aside className="overflow-hidden rounded-xl border border-violet-200/70 bg-white shadow-xs lg:col-span-4 xl:col-span-3">
        <div className="flex items-center justify-between gap-2 border-b border-violet-100 bg-gradient-to-r from-violet-50/80 to-white px-4 py-3.5">
          <h2 className="text-sm font-semibold text-violet-950">{t.savedDoubtsTitle}</h2>
          <button
            type="button"
            onClick={handleStartNewThread}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-violet-700 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-violet-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.newDoubtBtn}
          </button>
        </div>

        {threads.length === 0 ? (
          <div className="p-5 text-xs leading-relaxed text-slate-500">{t.noSavedDoubts}</div>
        ) : (
          <ul className="max-h-[420px] divide-y divide-slate-200 overflow-y-auto lg:max-h-[640px]">
            {threads.map((thread) => {
              const isSelected = thread.id === activeThreadId;
              return (
                <li
                  key={thread.id}
                  className={`flex items-start justify-between gap-2 px-4 py-3 transition-colors ${
                    isSelected ? 'bg-violet-50/75' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveThreadId(thread.id);
                      setSubject(thread.subject);
                      setErrorMsg(null);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p
                      className={`truncate text-sm font-medium ${
                        isSelected ? 'text-violet-950' : 'text-slate-800'
                      }`}
                    >
                      {thread.title}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <span className={`font-medium ${getSubjectColor(thread.subject).text}`}>
                        {getSubjectLabel(thread.subject, lang, true)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{thread.messages.length}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteThread(thread.id)}
                    aria-label={t.deleteBtn}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      {/* Main Doubt Solver Workspace */}
      <section className="flex min-h-[600px] flex-col overflow-hidden rounded-xl border border-violet-200/70 bg-white shadow-xs lg:col-span-8 xl:col-span-9">
        {/* Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 bg-gradient-to-r from-violet-50/70 via-indigo-50/35 to-white px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t.subjectLabel}
              value={activeThread ? activeThread.subject : subject}
              disabled={Boolean(activeThread)}
              onChange={(e) => setSubject(e.target.value as SubjectId)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-violet-600 focus:outline-none disabled:opacity-70"
            >
              {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                <option key={key} value={key}>
                  {getSubjectLabel(key, lang)}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-lg bg-white/90 p-1 ring-1 ring-violet-200/70">
              <button
                type="button"
                onClick={() => setDetailLevel('detailed')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  detailLevel === 'concise'
                    ? 'bg-violet-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-violet-800'
                }`}
              >
                {t.detailModeConcise}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleLaunchLiveTalk(null)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0"
            >
              <Mic className="h-3.5 w-3.5" />
              {t.liveTalkOpenBtn}
            </button>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-violet-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-800 whitespace-nowrap shrink-0"
            >
              <Camera className="h-3.5 w-3.5" />
              {t.openCameraBtn}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs font-medium text-violet-900 transition-colors hover:bg-violet-50 whitespace-nowrap shrink-0"
            >
              <ImagePlus className="h-3.5 w-3.5 text-violet-600" />
              {t.uploadMediaBtn}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* Conversation Area */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {liveTalkOpen && (
            <LiveDoubtTalkPanel
              key={liveSessionKey}
              lang={lang}
              subject={activeThread ? activeThread.subject : subject}
              userProfile={userProfile}
              initialMedia={liveInitialMedia}
              autoConnect={true}
              onClose={() => {
                setLiveTalkOpen(false);
                setLiveInitialMedia(null);
              }}
              onSaveTranscriptToNotes={onSaveToNotes}
            />
          )}

          {!activeThread ? (
            <div className="mx-auto max-w-3xl py-4">
              <h2 className="text-lg font-semibold text-slate-900">{t.doubtHeaderTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{t.doubtHeaderSub}</p>

              {/* Clear Entry Actions: Live AI Talk + Photo + Upload Media */}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => handleLaunchLiveTalk(null)}
                  className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-blue-50/70 p-4 text-left transition-colors hover:from-indigo-100/80 hover:to-blue-100/70"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-white">
                    <Mic className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-indigo-950">{t.liveTalkOpenBtn}</div>
                    <div className="mt-0.5 text-xs text-indigo-900/75">
                      {t.liveTalkCardDesc}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="flex items-center gap-3 rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 to-indigo-50/70 p-4 text-left transition-colors hover:from-violet-100/80 hover:to-indigo-100/70"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-700 text-white">
                    <Camera className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-violet-950">{t.openCameraBtn}</div>
                    <div className="mt-0.5 text-xs text-violet-900/70">
                      {lang === 'hi' ? 'कॉपी या किताब के सवाल की सीधी फोटो लें' : 'Snap directly from your notebook'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-3 rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50 to-emerald-50/70 p-4 text-left transition-colors hover:from-teal-100/80 hover:to-emerald-100/70"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
                    <ImagePlus className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-teal-950">{t.uploadMediaBtn}</div>
                    <div className="mt-0.5 text-xs text-teal-900/70">
                      {lang === 'hi' ? 'फोटो/वीडियो चुनें और AI टॉक से तुरंत समझें' : 'Upload photo/video & tap AI Talk'}
                    </div>
                  </div>
                </button>
              </div>

              {/* Sample Prompts */}
              <div className="mt-6">
                <p className="text-xs font-medium text-slate-500">{t.quickPromptsTitle}</p>
                <div className="mt-2.5 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                  {SAMPLE_QUESTIONS[lang].map((sample, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSubject(sample.subject);
                        submitQuestion(sample.text, sample.subject);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <span>{sample.text}</span>
                      <span className="text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
                        {getSubjectLabel(sample.subject, lang, true)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {activeThread.messages.map((msg, msgIndex) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'ml-auto max-w-2xl rounded-xl border border-blue-200 bg-blue-50/60 p-4'
                      : 'rounded-xl border border-slate-200 bg-white p-5'
                  }
                >
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">
                      {msg.role === 'user'
                        ? lang === 'hi'
                          ? 'आपका सवाल'
                          : 'Your Question'
                        : lang === 'hi'
                          ? 'AI ट्यूटर का हल'
                          : 'AI Tutor Solution'}
                    </span>
                    {msg.role === 'user' && msg.imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => handleAiTalkOnMessagePhoto(msg)}
                        className="inline-flex items-center gap-1 rounded-md bg-indigo-700 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0"
                      >
                        <Mic className="h-3 w-3" />
                        {t.liveTalkAiTalkBtn}
                      </button>
                    )}
                    {msg.role === 'assistant' && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleSaveAnswerToNotes(msg, msgIndex)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                            savedNoteMsgIds[msg.id]
                              ? 'bg-emerald-50 font-medium text-emerald-700'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {savedNoteMsgIds[msg.id] ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              {t.savedToNotesBtn}
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="h-3.5 w-3.5" />
                              {t.saveToNotesBtn}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyText(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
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

                  {msg.imageDataUrl && (
                    <div className="mb-3 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <img
                        src={msg.imageDataUrl}
                        alt="Question photo"
                        referrerPolicy="no-referrer"
                        className="max-h-72 w-auto object-contain"
                      />
                    </div>
                  )}

                  {msg.role === 'assistant' ? (
                    <div className="tutor-prose">
                      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                        {msg.text}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-900">{msg.text}</p>
                  )}
                </div>
              ))}

              {streamingReply && streamingReply.threadId === activeThread.id && (
                <div className="rounded-xl border border-indigo-200/80 bg-white p-5">
                  <div className="mb-2 flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">
                      {lang === 'hi' ? 'AI ट्यूटर का हल' : 'AI Tutor Solution'}
                    </span>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  </div>
                  <div className="tutor-prose">
                    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {streamingReply.text}
                    </ReactMarkdown>
                  </div>
                </div>
              )}

              {isLoading && (!streamingReply || streamingReply.threadId !== activeThread.id) && (
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                  <span>{t.solvingText}</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="mx-5 mb-3 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span className="flex-1">{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label={t.closeCameraBtn}
              className="text-red-600 hover:text-red-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Composer Dock */}
        <div className="border-t border-slate-200 bg-slate-50/70 p-4" onPaste={handlePaste}>
          {attachedImage && (
            <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-indigo-200/80 bg-white p-2.5">
              <img
                src={attachedImage.dataUrl}
                alt="Attached media preview"
                referrerPolicy="no-referrer"
                className="h-16 w-16 shrink-0 rounded-md border border-slate-200 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-800">
                  {attachedImage.label ||
                    (lang === 'hi' ? 'मीडिया अटैच हो गया है' : 'Study media attached')}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {t.liveTalkMediaReadyHint}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleAiTalkOnAttachedMedia}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0"
                >
                  <Mic className="h-3.5 w-3.5" />
                  {t.liveTalkAiTalkBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                  {t.removeImage}
                </button>
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion();
            }}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-end"
          >
            <textarea
              rows={2}
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitQuestion();
                }
              }}
              placeholder={
                attachedImage
                  ? t.photoPromptPlaceholder
                  : activeThread
                    ? t.followUpHint
                    : t.questionPlaceholder
              }
              className="flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            <button
              type="submit"
              disabled={isLoading || (!questionInput.trim() && !attachedImage)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t.sendQuestionBtn}
            </button>
          </form>
        </div>
      </section>

      {/* Live Camera Capture Modal */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <span className="text-sm font-semibold">{t.openCameraBtn}</span>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                aria-label={t.closeCameraBtn}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full bg-black">
              {cameraError ? (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                  <AlertCircle className="h-8 w-8 text-amber-400" />
                  <p className="mt-3 max-w-sm text-sm text-slate-200">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCameraOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <ImagePlus className="h-4 w-4" />
                    {t.uploadPhotoBtn}
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            {!cameraError && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-800 px-5 py-4">
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t.switchCameraBtn}
                </button>
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-600 px-6 py-2 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <Camera className="h-4 w-4" />
                  {t.capturePhotoBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setCameraOpen(false)}
                  className="min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                >
                  {t.closeCameraBtn}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
