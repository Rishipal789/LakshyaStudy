import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  FilePlus2,
  FileText,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import type { Language, SubjectId, UserProfile } from '../types';
import { getSubjectLabel, UI_TEXT } from '../i18n';
import {
  compressImageForLive,
  computeRmsLevel,
  encodeFloat32ToPcm16Base64,
  extractKeyframesFromVideoFile,
  LivePcmPlayer,
  type LiveMediaFrame,
} from '../lib/liveAudioClient';

export type LiveLanguageMode = 'auto' | 'hi' | 'en';

export interface LiveInitialMediaPayload {
  frames: LiveMediaFrame[];
  previewDataUrl: string;
  label?: string;
  prompt?: string;
}

export interface LiveNoteContextPayload {
  title: string;
  content: string;
  textDocs?: Array<{ name: string; text: string }>;
  pdfDocuments?: Array<{ name: string; data: string }>;
  attachmentNames?: string[];
}

interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface LiveDoubtTalkPanelProps {
  lang: Language;
  subject: SubjectId;
  userProfile?: UserProfile | null;
  noteContext?: LiveNoteContextPayload | null;
  initialMedia?: LiveInitialMediaPayload | null;
  initialPrompt?: string;
  customTitle?: string;
  customSubtitle?: string;
  autoConnect?: boolean;
  className?: string;
  onClose: () => void;
  onSaveTranscriptToNotes: (data: { title: string; content: string; subject: SubjectId }) => void;
  onAppendTranscriptToNote?: (markdown: string) => void;
}

type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

export function LiveDoubtTalkPanel({
  lang,
  subject,
  userProfile,
  noteContext,
  initialMedia,
  initialPrompt,
  customTitle,
  customSubtitle,
  autoConnect = true,
  className,
  onClose,
  onSaveTranscriptToNotes,
  onAppendTranscriptToNote,
}: LiveDoubtTalkPanelProps) {
  const t = UI_TEXT[lang];

  const [languageMode, setLanguageMode] = useState<LiveLanguageMode>('auto');
  const [connState, setConnState] = useState<ConnectionState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [sharedMediaPreview, setSharedMediaPreview] = useState<{
    previewDataUrl: string;
    label?: string;
  } | null>(
    initialMedia
      ? { previewDataUrl: initialMedia.previewDataUrl, label: initialMedia.label }
      : null
  );
  const [transcript, setTranscript] = useState<LiveTranscriptEntry[]>([]);
  const [textNudge, setTextNudge] = useState('');
  const [savedToNotes, setSavedToNotes] = useState(false);
  const [appendedToNote, setAppendedToNote] = useState(false);

  // Refs to prevent stale closures inside onaudioprocess / WebSocket callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<LivePcmPlayer | null>(null);
  const mutedRef = useRef<boolean>(false);
  const readyRef = useRef<boolean>(false);
  const languageModeRef = useRef<LiveLanguageMode>(languageMode);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const autoConnectTriggeredRef = useRef<boolean>(false);

  mutedRef.current = muted;
  languageModeRef.current = languageMode;

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  const appendTranscriptChunk = useCallback((role: 'user' | 'assistant', chunk: string) => {
    const clean = chunk;
    if (!clean.trim()) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const needsSpace =
          last.text.length > 0 &&
          !/[\s\u0900-\u097F]$/.test(last.text) &&
          !/^[\s.,!?;:]/.test(clean);
        const merged = needsSpace ? `${last.text} ${clean}` : `${last.text}${clean}`;
        return [...prev.slice(0, -1), { ...last, text: merged }];
      }
      return [
        ...prev,
        {
          id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role,
          text: clean.trimStart(),
        },
      ];
    });
  }, []);

  const teardownSession = useCallback(() => {
    readyRef.current = false;

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (playerRef.current) {
      playerRef.current.dispose();
      playerRef.current = null;
    }

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'stop' }));
        }
        ws.close();
      } catch {
        // ignore
      }
    }

    setAiSpeaking(false);
    setAudioLevel(0);
  }, []);

  const startLiveSession = useCallback(
    async (overrideMedia?: LiveInitialMediaPayload | null) => {
      teardownSession();
      setErrorMsg(null);
      setConnState('connecting');
      setSavedToNotes(false);
      setAppendedToNote(false);

      const mediaToSend = overrideMedia !== undefined ? overrideMedia : initialMedia;
      if (mediaToSend) {
        setSharedMediaPreview({
          previewDataUrl: mediaToSend.previewDataUrl,
          label: mediaToSend.label,
        });
      }

      // 1. Request microphone access first
      let micStream: MediaStream;
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Microphone API unavailable');
        }
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
          video: false,
        });
      } catch {
        setErrorMsg(t.liveTalkMicError);
        setConnState('error');
        return;
      }

      mediaStreamRef.current = micStream;

      // 2. Prepare 24kHz gapless output player & 16kHz input capture
      const player = new LivePcmPlayer({
        onSpeakingChange: (speaking) => setAiSpeaking(speaking),
        onLevel: (lvl) => setAudioLevel(lvl),
      });
      player.unlock();
      playerRef.current = player;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume().catch(() => {});
      }
      inputCtxRef.current = inputCtx;

      // 3. Connect WebSocket bridge to server (/api/live-doubt)
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/api/live-doubt`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            languageMode: languageModeRef.current,
            subject: getSubjectLabel(subject, 'en'),
            studentName: userProfile?.name,
            targetExam: userProfile?.targetExam,
            noteContext: noteContext
              ? {
                  title: noteContext.title,
                  content: noteContext.content,
                  textDocs: noteContext.textDocs,
                  pdfDocuments: noteContext.pdfDocuments,
                }
              : undefined,
            frames: mediaToSend?.frames,
            prompt: mediaToSend?.prompt || initialPrompt,
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: {
          type?: string;
          data?: string;
          text?: string;
          message?: string;
        };
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        switch (msg.type) {
          case 'ready': {
            readyRef.current = true;
            setConnState('connected');
            // Wire microphone PCM streaming once Live API session is open
            if (inputCtxRef.current && mediaStreamRef.current && !processorRef.current) {
              const ctx = inputCtxRef.current;
              const source = ctx.createMediaStreamSource(mediaStreamRef.current);
              const processor = ctx.createScriptProcessor(4096, 1, 1);
              processor.onaudioprocess = (audioEvent) => {
                if (!readyRef.current || mutedRef.current) return;
                const activeWs = wsRef.current;
                if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;

                const channelData = audioEvent.inputBuffer.getChannelData(0);
                const level = computeRmsLevel(channelData);
                if (!playerRef.current) return;
                if (level > 0.03) {
                  setAudioLevel(level);
                }

                const base64Pcm = encodeFloat32ToPcm16Base64(channelData, ctx.sampleRate);
                activeWs.send(JSON.stringify({ type: 'audio', data: base64Pcm }));
              };
              source.connect(processor);
              processor.connect(ctx.destination);
              processorRef.current = processor;
            }
            break;
          }
          case 'audio': {
            if (msg.data && playerRef.current) {
              playerRef.current.enqueuePcmBase64(msg.data);
            }
            break;
          }
          case 'interrupted': {
            playerRef.current?.interrupt();
            break;
          }
          case 'inputTranscript': {
            if (msg.text) {
              appendTranscriptChunk('user', msg.text);
            }
            break;
          }
          case 'outputTranscript': {
            if (msg.text) {
              appendTranscriptChunk('assistant', msg.text);
            }
            break;
          }
          case 'error': {
            setErrorMsg(msg.message || 'Live AI session error.');
            setConnState('error');
            teardownSession();
            break;
          }
          case 'closed': {
            readyRef.current = false;
            const reason = (msg as { reason?: string }).reason;
            if (reason) {
              setErrorMsg(reason);
              setConnState('error');
            } else {
              setConnState((prev) => (prev === 'error' ? 'error' : 'idle'));
            }
            break;
          }
        }
      };

      ws.onerror = () => {
        setErrorMsg(
          lang === 'hi'
            ? 'लाइव AI सर्वर से कनेक्शन टूट गया। कृपया फिर से प्रयास करें।'
            : 'Could not connect to the Live AI server. Please try again.'
        );
        setConnState('error');
        teardownSession();
      };

      ws.onclose = () => {
        readyRef.current = false;
        setConnState((prev) => (prev === 'connected' || prev === 'connecting' ? 'idle' : prev));
      };
    },
    [
      teardownSession,
      initialMedia,
      initialPrompt,
      noteContext,
      t.liveTalkMicError,
      subject,
      userProfile?.name,
      userProfile?.targetExam,
      appendTranscriptChunk,
      lang,
    ]
  );

  // Auto-start when opened via "Live Talk" or "AI Talk" button (StrictMode safe)
  useEffect(() => {
    if (autoConnect && !autoConnectTriggeredRef.current) {
      autoConnectTriggeredRef.current = true;
      startLiveSession(initialMedia);
    }
    return () => {
      autoConnectTriggeredRef.current = false;
      teardownSession();
    };
  }, [autoConnect, initialMedia, startLiveSession, teardownSession]);

  const sendLiveTextDirective = (text: string, addToTranscript = false) => {
    const clean = text.trim();
    if (!clean) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && readyRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      if (addToTranscript) {
        appendTranscriptChunk('user', clean);
      }
    }
  };

  const handleChangeLanguageMode = (nextMode: LiveLanguageMode) => {
    setLanguageMode(nextMode);
    languageModeRef.current = nextMode;

    if (connState === 'connected') {
      if (nextMode === 'hi') {
        sendLiveTextDirective(
          'Please switch to speaking in clear, natural Hindi from now on.',
          false
        );
      } else if (nextMode === 'en') {
        sendLiveTextDirective(
          'Please switch to speaking in clear English from now on.',
          false
        );
      } else {
        sendLiveTextDirective(
          'You can now reply in either Hindi or English automatically based on whichever language I speak.',
          false
        );
      }
    }
  };

  const handleShareMediaMidCall = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      let frames: LiveMediaFrame[] = [];
      let previewDataUrl = '';
      if (file.type.startsWith('video/')) {
        const extracted = await extractKeyframesFromVideoFile(file);
        frames = extracted.frames;
        previewDataUrl = extracted.previewDataUrl;
      } else if (file.type.startsWith('image/')) {
        const frame = await compressImageForLive(file);
        frames = [frame];
        previewDataUrl = frame.data;
      } else {
        setErrorMsg(
          lang === 'hi'
            ? 'लाइव टॉक में कृपया फोटो (JPG/PNG) या छोटा वीडियो अपलोड करें।'
            : 'Please upload an image (JPG/PNG) or short video for Live AI Talk.'
        );
        return;
      }

      const payload: LiveInitialMediaPayload = {
        frames,
        previewDataUrl,
        label: file.name,
        prompt:
          languageModeRef.current === 'en'
            ? 'I just shared a new study photo/video. Please look at it carefully and explain or solve it step by step aloud in English.'
            : languageModeRef.current === 'hi'
              ? 'मैंने अभी नया स्टडी फोटो/वीडियो शेयर किया है। कृपया इसे देखकर हिंदी में बोलकर स्टेप-बाय-स्टेप समझाएं।'
              : 'I just shared a new study photo/video. Please look at it carefully and explain or solve it aloud right now.',
      };

      setSharedMediaPreview({ previewDataUrl, label: file.name });
      setErrorMsg(null);

      if (connState === 'connected' && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'media',
            frames: payload.frames,
            prompt: payload.prompt,
          })
        );
      } else {
        startLiveSession(payload);
      }
    } catch {
      setErrorMsg(
        lang === 'hi'
          ? 'मीडिया फाइल पढ़ने में समस्या आई। कृपया दूसरी फोटो या वीडियो चुनें।'
          : 'Could not read that media file. Please try another photo or video.'
      );
    }
  };

  const buildFormattedTranscript = () =>
    transcript
      .map((entry) =>
        entry.role === 'user'
          ? `**${lang === 'hi' ? 'छात्र (आप)' : 'You'}:** ${entry.text}`
          : `**${lang === 'hi' ? 'लाइव AI ट्यूटर' : 'Live AI Tutor'}:** ${entry.text}`
      )
      .join('\n\n');

  const handleSaveTranscript = () => {
    if (transcript.length === 0) return;
    const formatted = buildFormattedTranscript();

    const titleBase =
      (noteContext?.title
        ? `${noteContext.title} (${lang === 'hi' ? 'लाइव टॉक' : 'Live Talk'})`
        : '') ||
      sharedMediaPreview?.label ||
      transcript.find((item) => item.role === 'user')?.text ||
      (lang === 'hi' ? 'लाइव AI डाउट सेशन' : 'Live AI Doubt Session');

    onSaveTranscriptToNotes({
      title: titleBase.slice(0, 72),
      content: formatted,
      subject,
    });
    setSavedToNotes(true);
  };

  const handleAppendTranscript = () => {
    if (transcript.length === 0 || !onAppendTranscriptToNote) return;
    onAppendTranscriptToNote(buildFormattedTranscript());
    setAppendedToNote(true);
  };

  const handleClosePanel = () => {
    teardownSession();
    onClose();
  };

  const statusText =
    connState === 'connecting'
      ? t.liveTalkStatusConnecting
      : connState === 'connected'
        ? muted
          ? t.liveTalkStatusMuted
          : aiSpeaking
            ? t.liveTalkStatusSpeaking
            : t.liveTalkStatusListening
        : t.liveTalkStatusIdle;

  const barMultipliers = [0.45, 0.8, 1, 0.72, 0.92, 0.6, 0.85, 0.5];

  return (
    <div
      className={
        className
          ? `overflow-hidden bg-gradient-to-br from-indigo-50/90 via-violet-50/55 to-white ${className}`
          : 'mb-5 overflow-hidden rounded-xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/90 via-violet-50/55 to-white shadow-sm'
      }
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-indigo-100/90 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white ${
              connState === 'connected'
                ? aiSpeaking
                  ? 'bg-emerald-600'
                  : 'bg-indigo-700'
                : 'bg-violet-700'
            }`}
          >
            {connState === 'connecting' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : aiSpeaking ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-slate-900">
              {customTitle || t.liveTalkTitle}
            </h3>
            <p className="truncate text-xs text-slate-600">{statusText}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Real-Time Language Mode Switcher (Auto / Hindi / English) */}
          <div
            role="tablist"
            aria-label={t.languageLabel}
            className="inline-flex items-center rounded-lg border border-indigo-200/80 bg-white/90 p-0.5 text-xs font-medium"
          >
            {(
              [
                { id: 'auto', label: t.liveTalkLangAuto },
                { id: 'hi', label: t.liveTalkLangHi },
                { id: 'en', label: t.liveTalkLangEn },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={languageMode === opt.id}
                onClick={() => handleChangeLanguageMode(opt.id)}
                className={`min-h-[28px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  languageMode === opt.id
                    ? 'bg-indigo-700 text-white'
                    : 'text-slate-600 hover:text-indigo-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleClosePanel}
            aria-label={t.closeCameraBtn}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Live Stage */}
      <div className="space-y-4 p-4 sm:p-5">
        {/* Voice Equalizer + Call Controls */}
        <div className="flex flex-col items-center justify-between gap-4 rounded-xl border border-indigo-100/90 bg-white/80 px-4 py-4 sm:flex-row">
          <div className="flex items-center gap-4">
            {/* Live Audio Reactive Bars */}
            <div
              aria-hidden="true"
              className="flex h-11 items-center gap-1 rounded-lg bg-slate-900/5 px-3 py-2"
            >
              {barMultipliers.map((mult, idx) => {
                const activeEnergy =
                  connState === 'connected'
                    ? Math.max(0.18, Math.min(1, (audioLevel || (aiSpeaking ? 0.55 : 0.14)) * mult + (aiSpeaking ? 0.25 : 0)))
                    : 0.16;
                return (
                  <span
                    key={idx}
                    className={`w-1 rounded-full transition-transform duration-100 ${
                      connState === 'connected'
                        ? aiSpeaking
                          ? 'bg-emerald-600'
                          : muted
                            ? 'bg-slate-400'
                            : 'bg-indigo-600'
                        : 'bg-slate-300'
                    }`}
                    style={{
                      height: '28px',
                      transform: `scaleY(${activeEnergy.toFixed(2)})`,
                    }}
                  />
                );
              })}
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                {getSubjectLabel(subject, lang)}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {customSubtitle || t.liveTalkSubtitle}
              </p>
            </div>
          </div>

          {/* Interactive Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-50 whitespace-nowrap"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {t.liveTalkShareMediaBtn}
            </button>
            <input
              ref={mediaInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleShareMediaMidCall}
              className="hidden"
            />

            {connState === 'connected' ? (
              <>
                <button
                  type="button"
                  onClick={() => setMuted((prev) => !prev)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    muted
                      ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {muted ? t.liveTalkUnmuteBtn : t.liveTalkMuteBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    teardownSession();
                    setConnState('idle');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  {t.liveTalkEndBtn}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={connState === 'connecting'}
                onClick={() => startLiveSession(null)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-60 whitespace-nowrap"
              >
                {connState === 'connecting' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PhoneCall className="h-3.5 w-3.5" />
                )}
                {t.liveTalkStartBtn}
              </button>
            )}
          </div>
        </div>

        {/* Active Study Note Topic Context Strip */}
        {noteContext && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-indigo-200/80 bg-white/85 px-3.5 py-2 text-xs">
            <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
            <span className="font-semibold text-indigo-900">{t.noteLiveTalkTopicLabel}:</span>
            <span className="min-w-0 truncate font-medium text-slate-800">{noteContext.title}</span>
            {noteContext.attachmentNames && noteContext.attachmentNames.length > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="truncate text-slate-500">
                  {noteContext.attachmentNames.join(', ')}
                </span>
              </>
            )}
          </div>
        )}

        {/* Shared Media Preview (if talking about an uploaded photo or video) */}
        {sharedMediaPreview && (
          <div className="flex items-center gap-3 rounded-lg border border-indigo-200/80 bg-white/85 p-2.5">
            <img
              src={sharedMediaPreview.previewDataUrl}
              alt={sharedMediaPreview.label || t.liveTalkActiveMediaLabel}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-md border border-slate-200 object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900">
                {t.liveTalkActiveMediaLabel}
              </p>
              {sharedMediaPreview.label && (
                <p className="truncate text-xs text-slate-500">{sharedMediaPreview.label}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSharedMediaPreview(null)}
              aria-label={t.removeImage}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Quick Real-Time Language & Follow-Up Nudges (while connected) */}
        {connState === 'connected' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLanguageMode('hi');
                sendLiveTextDirective('कृपया अब इसे आसान हिंदी में समझाइए।', true);
              }}
              className="min-h-[32px] rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800 transition-colors hover:bg-indigo-50 whitespace-nowrap"
            >
              {t.liveTalkQuickAskHi}
            </button>
            <button
              type="button"
              onClick={() => {
                setLanguageMode('en');
                sendLiveTextDirective('Please explain this clearly in English now.', true);
              }}
              className="min-h-[32px] rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800 transition-colors hover:bg-indigo-50 whitespace-nowrap"
            >
              {t.liveTalkQuickAskEn}
            </button>
            <button
              type="button"
              onClick={() =>
                sendLiveTextDirective(
                  languageMode === 'hi'
                    ? 'कृपया इसे थोड़ा और सरल तरीके से दोबारा समझाएं।'
                    : 'Please repeat that again in a simpler step-by-step way.',
                  true
                )
              }
              className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              {t.liveTalkQuickRepeat}
            </button>
            {noteContext && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    sendLiveTextDirective(
                      languageMode === 'en'
                        ? 'Please explain the core concepts of this topic in detail with clear examples.'
                        : 'कृपया इस टॉपिक के मुख्य कॉन्सेप्ट को विस्तार से और स्पष्ट उदाहरण के साथ समझाएं।',
                      true
                    )
                  }
                  className="min-h-[32px] rounded-lg border border-violet-200 bg-violet-50/70 px-2.5 py-1 text-xs font-medium text-violet-800 transition-colors hover:bg-violet-100 whitespace-nowrap"
                >
                  {t.noteLiveTalkQuickDeepDive}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendLiveTextDirective(
                      languageMode === 'en'
                        ? 'Please quiz me aloud on this topic one question at a time and check my answers.'
                        : 'इस टॉपिक पर मुझसे एक-एक करके बोलकर सवाल पूछें और मेरे जवाब जांचें।',
                      true
                    )
                  }
                  className="min-h-[32px] rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
                >
                  {t.noteLiveTalkQuickQuiz}
                </button>
              </>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!textNudge.trim()) return;
                sendLiveTextDirective(textNudge, true);
                setTextNudge('');
              }}
              className="flex min-w-[200px] flex-1 items-center gap-1.5"
            >
              <input
                type="text"
                value={textNudge}
                onChange={(e) => setTextNudge(e.target.value)}
                placeholder={t.liveTalkMediaPromptPlaceholder}
                className="min-h-[32px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!textNudge.trim()}
                aria-label={t.sendQuestionBtn}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-white transition-colors hover:bg-indigo-800 disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}

        {/* Inline Error Message */}
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span className="flex-1 leading-relaxed">{errorMsg}</span>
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

        {/* Live Bilingual Transcript Box */}
        <div className="rounded-lg border border-slate-200/80 bg-white/85">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 px-3.5 py-2">
            <span className="text-xs font-semibold text-slate-700">
              {t.liveTalkTranscriptTitle}
            </span>
            {transcript.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {onAppendTranscriptToNote && (
                  <button
                    type="button"
                    onClick={handleAppendTranscript}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      appendedToNote
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'text-violet-700 hover:bg-violet-50'
                    }`}
                  >
                    {appendedToNote ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        {t.noteLiveTalkAppendedTranscriptBtn}
                      </>
                    ) : (
                      <>
                        <FilePlus2 className="h-3.5 w-3.5" />
                        {t.noteLiveTalkAppendTranscriptBtn}
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveTranscript}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    savedToNotes
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'text-indigo-700 hover:bg-indigo-50'
                  }`}
                >
                  {savedToNotes ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {t.liveTalkSavedNotesBtn}
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      {t.liveTalkSaveNotesBtn}
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="max-h-48 space-y-2.5 overflow-y-auto p-3.5 text-xs leading-relaxed">
            {transcript.length === 0 ? (
              <p className="text-slate-500">{t.liveTalkTranscriptEmpty}</p>
            ) : (
              transcript.map((item) => (
                <div
                  key={item.id}
                  className={
                    item.role === 'user'
                      ? 'ml-auto max-w-[85%] rounded-lg border border-blue-200/80 bg-blue-50/75 px-3 py-2 text-slate-900'
                      : 'mr-auto max-w-[90%] rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-slate-800'
                  }
                >
                  <span className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                    {item.role === 'user'
                      ? lang === 'hi'
                        ? 'आप'
                        : 'You'
                      : lang === 'hi'
                        ? 'लाइव AI ट्यूटर'
                        : 'Live AI Tutor'}
                  </span>
                  <p className="whitespace-pre-wrap">{item.text}</p>
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
