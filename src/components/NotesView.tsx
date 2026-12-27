import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertCircle,
  BookOpen,
  Calculator,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import type { Flashcard, Language, NoteAttachment, StudyNote, SubjectId, UserProfile } from '../types';
import { getSubjectLabel, SUBJECTS, UI_TEXT } from '../i18n';
import { createId, getLocalDateKey } from '../lib/studyStorage';
import {
  formatFileSize,
  getAttachmentBlob,
  putAttachmentBlob,
} from '../lib/noteAttachmentDb';
import { getSubjectColor } from '../lib/subjectColors';
import { extractYouTubeVideoId, getYouTubeThumbnailUrl } from '../lib/youtube';
import {
  generateMultiNotePdfBlob,
  generateStudyNotePdfBlob,
  makeSafePdfFilename,
} from '../lib/notePdfGenerator';
import {
  loadFlashcardDecks,
  removeNoteFlashcardDeck,
  upsertNoteFlashcardDeck,
  type FlashcardDeckMap,
} from '../lib/flashcardsStorage';
import { FlashcardsPanel } from './FlashcardsPanel';
import { NoteAiAssistantPanel } from './NoteAiAssistantPanel';
import {
  LiveDoubtTalkPanel,
  type LiveInitialMediaPayload,
  type LiveNoteContextPayload,
} from './LiveDoubtTalkPanel';
import { compressImageForLive, type LiveMediaFrame } from '../lib/liveAudioClient';
import { AboutDeveloperSection } from './AboutDeveloperSection';
import { CalculationBoosterPanel } from './CalculationBoosterPanel';

interface NotesViewProps {
  lang: Language;
  userProfile?: UserProfile | null;
  notes: StudyNote[];
  onCreateNote: (data: {
    title: string;
    content: string;
    subject: SubjectId;
    attachments: NoteAttachment[];
  }) => void;
  onUpdateNote: (
    id: string,
    data: {
      title: string;
      content: string;
      subject: SubjectId;
      attachments: NoteAttachment[];
    }
  ) => void;
  onDeleteNote: (id: string) => void;
  onAskAiFromNote: (note: StudyNote) => void;
  onSaveAiNote: (data: {
    title: string;
    content: string;
    subject: SubjectId;
    attachments?: NoteAttachment[];
  }) => string;
  createModalOpen: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  openYoutubeRequestKey?: number;
  openYoutubePrefillUrl?: string;
  flashcardDecks?: FlashcardDeckMap;
  onFlashcardDecksChange?: React.Dispatch<React.SetStateAction<FlashcardDeckMap>>;
}

type NoteSourceFilter = 'all' | 'personal' | 'ai';

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB

function pickSupportedAudioMime(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'audio/webm', ext: 'webm' };
  }
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/mp4', ext: 'm4a' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mimeType: 'audio/ogg', ext: 'ogg' },
  ];
  for (const cand of candidates) {
    try {
      if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(cand.mimeType)) {
        return cand;
      }
    } catch {
      // try next mime
    }
  }
  return { mimeType: '', ext: 'webm' };
}

function formatAudioDuration(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function createImageThumbnail(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image decode failed'));
      img.onload = () => {
        const maxDim = 900;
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
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(blob);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

export function NotesView({
  lang,
  userProfile,
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onAskAiFromNote,
  onSaveAiNote,
  createModalOpen,
  onOpenCreateModal,
  onCloseCreateModal,
  openYoutubeRequestKey = 0,
  openYoutubePrefillUrl = '',
  flashcardDecks: controlledFlashcardDecks,
  onFlashcardDecksChange,
}: NotesViewProps) {
  const t = UI_TEXT[lang];
  void onAskAiFromNote;

  const [notesWorkspaceTab, setNotesWorkspaceTab] = useState<'notes' | 'booster'>('notes');
  const [sourceFilter, setSourceFilter] = useState<NoteSourceFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(notes[0]?.id || null);
  const [readerMode, setReaderMode] = useState<'note' | 'flashcards'>('note');
  const [localFlashcardDecks, setLocalFlashcardDecks] = useState<FlashcardDeckMap>(() =>
    loadFlashcardDecks()
  );
  const flashcardDecks = controlledFlashcardDecks ?? localFlashcardDecks;
  const setFlashcardDecks = onFlashcardDecksChange ?? setLocalFlashcardDecks;

  // Inline Study Notes & Document AI Assistant state
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiFocusedAttachmentId, setAiFocusedAttachmentId] = useState<string | null>(null);
  const aiPanelAnchorRef = useRef<HTMLDivElement | null>(null);

  // Two-Way Live AI Talk state (grounded in active note + attachments)
  const [liveTalkOpen, setLiveTalkOpen] = useState(false);
  const [liveTalkSessionKey, setLiveTalkSessionKey] = useState(0);
  const [liveTalkPreparing, setLiveTalkPreparing] = useState(false);
  const [liveTalkNoteContext, setLiveTalkNoteContext] = useState<LiveNoteContextPayload | null>(
    null
  );
  const [liveTalkInitialMedia, setLiveTalkInitialMedia] =
    useState<LiveInitialMediaPayload | null>(null);
  const [liveTalkInitialPrompt, setLiveTalkInitialPrompt] = useState<string | undefined>(undefined);
  const [liveTalkTargetNoteId, setLiveTalkTargetNoteId] = useState<string | null>(null);

  // YouTube-to-AI-Notes Studio state
  const [ytPanelOpen, setYtPanelOpen] = useState(false);
  const [ytUrl, setYtUrl] = useState('');
  const [ytSubject, setYtSubject] = useState<SubjectId>('science');
  const [ytStyle, setYtStyle] = useState<'detailed' | 'quick'>('detailed');
  const [ytLang, setYtLang] = useState<Language>(lang);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytSuccessInfo, setYtSuccessInfo] = useState<{
    title: string;
    pdfAttachment?: NoteAttachment;
  } | null>(null);
  const [ytThumbFailed, setYtThumbFailed] = useState(false);
  const [pdfExportingId, setPdfExportingId] = useState<string | null>(null);
  const [selectedPdfIds, setSelectedPdfIds] = useState<string[]>([]);
  const [batchPdfExporting, setBatchPdfExporting] = useState(false);
  const [batchPdfToast, setBatchPdfToast] = useState<{
    total: number;
    aiYoutubeCount: number;
  } | null>(null);
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);

  const ytVideoId = useMemo(() => extractYouTubeVideoId(ytUrl), [ytUrl]);

  useEffect(() => {
    setYtThumbFailed(false);
  }, [ytVideoId]);

  useEffect(() => {
    if (openYoutubeRequestKey > 0) {
      setNotesWorkspaceTab('notes');
      setYtLang(lang);
      setYtError(null);
      if (openYoutubePrefillUrl) {
        setYtUrl(openYoutubePrefillUrl);
      }
      setAiPanelOpen(false);
      setLiveTalkOpen(false);
      setYtPanelOpen(true);
    }
  }, [openYoutubeRequestKey, openYoutubePrefillUrl, lang]);

  const handleGenerateYoutubeNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    setYtError(null);
    setYtSuccessInfo(null);

    const parsedId = extractYouTubeVideoId(ytUrl);
    if (!parsedId) {
      setYtError(t.ytNotesInvalidUrl);
      return;
    }

    setYtLoading(true);
    try {
      const res = await fetch('/api/youtube-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: ytUrl.trim(),
          subject: getSubjectLabel(ytSubject, ytLang),
          language: ytLang,
          noteStyle: ytStyle,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        content?: string;
        error?: string;
      };

      if (!res.ok || !data.content) {
        setYtError(
          data.error ||
            (lang === 'hi'
              ? 'YouTube वीडियो से नोट्स तैयार नहीं हो सके। कृपया फिर से प्रयास करें।'
              : 'Could not generate notes from this YouTube video. Please try again.')
        );
        return;
      }

      const finalTitle =
        (data.title || '').trim() ||
        (ytLang === 'hi' ? `YouTube स्टडी नोट्स (${parsedId})` : `YouTube Study Notes (${parsedId})`);

      // Automatically build and attach a multi-page A4 PDF file to the generated YouTube note
      let pdfAttachment: NoteAttachment | undefined;
      try {
        const dateLabel = new Intl.DateTimeFormat(ytLang === 'hi' ? 'hi-IN' : 'en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }).format(new Date());
        const pdfBlob = await generateStudyNotePdfBlob({
          title: finalTitle,
          content: data.content,
          subjectLabel: getSubjectLabel(ytSubject, ytLang),
          sourceLabel: UI_TEXT[ytLang].noteSourceYoutube,
          dateLabel,
          lang: ytLang,
        });
        const pdfId = createId('att');
        const pdfFileName = makeSafePdfFilename(finalTitle);
        await putAttachmentBlob(pdfId, pdfBlob, 'application/pdf', pdfFileName);
        pdfAttachment = {
          id: pdfId,
          name: pdfFileName,
          kind: 'pdf',
          mimeType: 'application/pdf',
          sizeBytes: pdfBlob.size,
          createdAt: new Date().toISOString(),
        };
      } catch {
        // Keep saving the text note even if PDF generation fails in a restricted environment
      }

      const newId = onSaveAiNote({
        title: finalTitle,
        content: data.content,
        subject: ytSubject,
        attachments: pdfAttachment ? [pdfAttachment] : undefined,
      });

      setSourceFilter('all');
      setSubjectFilter('all');
      setSearchQuery('');
      setSelectedNoteId(newId);
      setYtUrl('');
      setYtPanelOpen(false);
      setYtSuccessInfo({ title: finalTitle, pdfAttachment });
    } catch {
      setYtError(
        lang === 'hi'
          ? 'नेटवर्क या सर्वर से जुड़ने में समस्या आई। कृपया इंटरनेट कनेक्शन जांचकर फिर प्रयास करें।'
          : 'Network error while generating notes. Please check your connection and try again.'
      );
    } finally {
      setYtLoading(false);
    }
  };

  // Modal editor state
  const [editingNote, setEditingNote] = useState<StudyNote | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [subjectInput, setSubjectInput] = useState<SubjectId>('math');
  const [contentInput, setContentInput] = useState('');
  const [draftAttachments, setDraftAttachments] = useState<NoteAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Live Camera inside Notes Editor
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Live Voice Note Recorder (MediaRecorder API)
  const [voiceState, setVoiceState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [voiceElapsedSec, setVoiceElapsedSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceLevels, setVoiceLevels] = useState<number[]>(() => Array(12).fill(0.18));
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceElapsedRef = useRef<number>(0);
  const voiceDiscardRef = useRef<boolean>(false);
  const voiceAudioCtxRef = useRef<AudioContext | null>(null);
  const voiceAnalyserRafRef = useRef<number | null>(null);

  // File input refs
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Reader viewer state (PDF preview object URL + Audio playback URLs + lightbox image)
  const [previewPdfMap, setPreviewPdfMap] = useState<Record<string, string>>({});
  const [audioUrlMap, setAudioUrlMap] = useState<Record<string, string>>({});
  const audioUrlMapRef = useRef<Record<string, string>>({});
  const [lightboxImage, setLightboxImage] = useState<{ src: string; name: string } | null>(null);

  const isEditorOpen = createModalOpen || editingNote !== null;

  // Cleanup any created PDF preview URLs when changing notes or unmounting
  useEffect(() => {
    return () => {
      Object.values(previewPdfMap).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previewPdfMap]);

  // Revoke all created audio object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(audioUrlMapRef.current).forEach((url) => URL.revokeObjectURL(url));
      audioUrlMapRef.current = {};
    };
  }, []);

  const cleanupVoiceResources = useCallback(() => {
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceAnalyserRafRef.current !== null) {
      window.cancelAnimationFrame(voiceAnalyserRafRef.current);
      voiceAnalyserRafRef.current = null;
    }
    if (voiceAudioCtxRef.current) {
      voiceAudioCtxRef.current.close().catch(() => {});
      voiceAudioCtxRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setVoiceLevels(Array(12).fill(0.18));
  }, []);

  const handleDiscardVoiceNote = useCallback(() => {
    voiceDiscardRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupVoiceResources();
      }
    } else {
      cleanupVoiceResources();
    }
    setVoiceState('idle');
    setVoiceElapsedSec(0);
    voiceElapsedRef.current = 0;
    setVoiceError(null);
  }, [cleanupVoiceResources]);

  // Ensure microphone and MediaRecorder are always released on unmount
  useEffect(() => {
    return () => {
      voiceDiscardRef.current = true;
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      cleanupVoiceResources();
    };
  }, [cleanupVoiceResources]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Unavailable');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 960 } },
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
    [stopCamera, t.cameraError]
  );

  useEffect(() => {
    if (cameraOpen) {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [cameraOpen, facingMode, startCamera, stopCamera]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((note) => {
      if (sourceFilter !== 'all' && note.source !== sourceFilter) return false;
      if (subjectFilter !== 'all' && note.subject !== subjectFilter) return false;
      if (q) {
        const matchesMeta =
          note.title.toLowerCase().includes(q) || note.content.toLowerCase().includes(q);
        const matchesAttach = (note.attachments || []).some(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            (a.textContent || '').toLowerCase().includes(q)
        );
        if (!matchesMeta && !matchesAttach) return false;
      }
      return true;
    });
  }, [notes, sourceFilter, subjectFilter, searchQuery]);

  const activeNote =
    filteredNotes.find((n) => n.id === selectedNoteId) || filteredNotes[0] || null;

  const handleOpenNotesLiveTalk = useCallback(
    async (opts?: { note?: StudyNote | null; focusedAttachment?: NoteAttachment | null }) => {
      if (liveTalkPreparing) return;
      const targetNote = opts && 'note' in opts ? opts.note : activeNote;
      const focusedAttachment = opts?.focusedAttachment || null;

      setYtPanelOpen(false);
      setAiPanelOpen(false);
      setAiFocusedAttachmentId(null);
      setLiveTalkPreparing(true);

      try {
        if (!targetNote) {
          setLiveTalkNoteContext(null);
          setLiveTalkInitialMedia(null);
          setLiveTalkInitialPrompt(undefined);
          setLiveTalkTargetNoteId(null);
        } else {
          const allAttachments = targetNote.attachments || [];
          const orderedAttachments = focusedAttachment
            ? [focusedAttachment, ...allAttachments.filter((a) => a.id !== focusedAttachment.id)]
            : allAttachments;

          const textDocs: Array<{ name: string; text: string }> = [];
          const pdfDocuments: Array<{ name: string; data: string }> = [];
          const imageFrames: LiveMediaFrame[] = [];
          let firstImagePreview = '';
          let firstImageLabel = '';
          const includedAttachmentNames: string[] = [];

          for (const att of orderedAttachments) {
            if (att.kind === 'text' && textDocs.length < 3) {
              let textVal = att.textContent || '';
              if (!textVal) {
                const blob = await getAttachmentBlob(att.id);
                if (blob) {
                  textVal = (await blob.text()).slice(0, 6000);
                }
              }
              if (textVal.trim()) {
                textDocs.push({ name: att.name, text: textVal.trim().slice(0, 6000) });
                includedAttachmentNames.push(att.name);
              }
            } else if (att.kind === 'pdf' && pdfDocuments.length < 2) {
              const blob = await getAttachmentBlob(att.id);
              // Keep WebSocket payload comfortably below the 16 MB frame limit
              if (blob && blob.size <= 10 * 1024 * 1024) {
                const dataUrl = await blobToDataUrl(blob);
                pdfDocuments.push({ name: att.name, data: dataUrl });
                includedAttachmentNames.push(att.name);
              }
            } else if (att.kind === 'image' && imageFrames.length < 2) {
              const blob = await getAttachmentBlob(att.id);
              if (blob) {
                const compressed = await compressImageForLive(blob);
                imageFrames.push(compressed);
                if (!firstImagePreview) {
                  firstImagePreview = compressed.data;
                  firstImageLabel = att.name;
                }
                includedAttachmentNames.push(att.name);
              } else if (att.previewDataUrl) {
                imageFrames.push({
                  data: att.previewDataUrl,
                  mimeType: att.mimeType || 'image/jpeg',
                });
                if (!firstImagePreview) {
                  firstImagePreview = att.previewDataUrl;
                  firstImageLabel = att.name;
                }
                includedAttachmentNames.push(att.name);
              }
            }
          }

          const noteContextPayload: LiveNoteContextPayload = {
            title: targetNote.title,
            content: targetNote.content,
            textDocs: textDocs.length > 0 ? textDocs : undefined,
            pdfDocuments: pdfDocuments.length > 0 ? pdfDocuments : undefined,
            attachmentNames: includedAttachmentNames.length > 0 ? includedAttachmentNames : undefined,
          };

          let initialMediaPayload: LiveInitialMediaPayload | null = null;
          let promptText: string | undefined;

          if (imageFrames.length > 0 && (!focusedAttachment || focusedAttachment.kind === 'image')) {
            const mediaPrompt = focusedAttachment
              ? lang === 'hi'
                ? `मैंने अपने नोट "${targetNote.title}" से "${focusedAttachment.name}" फोटो साझा की है। कृपया इसे ध्यान से देखें और इस टॉपिक के संदर्भ में विस्तार से समझाएं।`
                : `I shared the image "${focusedAttachment.name}" from my study note "${targetNote.title}". Please inspect it and explain it in detail in the context of this topic.`
              : lang === 'hi'
                ? `मैंने अपना स्टडी नोट "${targetNote.title}" और इसकी फोटो साझा की है। कृपया 1–2 वाक्यों में इस टॉपिक की पुष्टि करें और पूछें कि मैं किस हिस्से पर विस्तार से चर्चा करना चाहता हूँ।`
                : `I opened my study note "${targetNote.title}" along with its attached image. Briefly confirm the topic in 1–2 sentences and ask which part I would like to discuss in detail first.`;

            initialMediaPayload = {
              frames: imageFrames,
              previewDataUrl: firstImagePreview,
              label: firstImageLabel || targetNote.title,
              prompt: mediaPrompt,
            };
          } else if (focusedAttachment) {
            promptText =
              lang === 'hi'
                ? `मैंने अपने स्टडी नोट "${targetNote.title}" के अंदर "${focusedAttachment.name}" दस्तावेज़ खोला है। कृपया 1–2 वाक्यों में बताएं कि आपने यह दस्तावेज़ पढ़ लिया है और पूछें कि मैं इसके किस टॉपिक पर विस्तार से चर्चा करना चाहता हूँ।`
                : `I opened the document "${focusedAttachment.name}" inside my study note "${targetNote.title}". Briefly confirm in 1–2 sentences that you have reviewed it and ask which part I want to discuss in detail first.`;
          }

          setLiveTalkNoteContext(noteContextPayload);
          setLiveTalkInitialMedia(initialMediaPayload);
          setLiveTalkInitialPrompt(promptText);
          setLiveTalkTargetNoteId(targetNote.id);
        }

        setLiveTalkSessionKey((k) => k + 1);
        setLiveTalkOpen(true);
        window.setTimeout(() => {
          aiPanelAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
      } finally {
        setLiveTalkPreparing(false);
      }
    },
    [activeNote, lang, liveTalkPreparing]
  );

  // Automatically hydrate IndexedDB object URLs for visible audio voice notes
  const visibleAudioIdsKey = useMemo(() => {
    const ids = new Set<string>();
    for (const att of activeNote?.attachments || []) {
      if (att.kind === 'audio') ids.add(att.id);
    }
    for (const att of draftAttachments) {
      if (att.kind === 'audio') ids.add(att.id);
    }
    return Array.from(ids).sort().join(',');
  }, [activeNote, draftAttachments]);

  useEffect(() => {
    if (!visibleAudioIdsKey) return;
    const ids = visibleAudioIdsKey.split(',').filter(Boolean);
    const missing = ids.filter((id) => !audioUrlMapRef.current[id]);
    if (missing.length === 0) return;

    let cancelled = false;
    (async () => {
      const additions: Record<string, string> = {};
      for (const id of missing) {
        const blob = await getAttachmentBlob(id);
        if (blob && !cancelled) {
          additions[id] = URL.createObjectURL(blob);
        }
      }
      if (!cancelled && Object.keys(additions).length > 0) {
        audioUrlMapRef.current = { ...audioUrlMapRef.current, ...additions };
        setAudioUrlMap((prev) => ({ ...prev, ...additions }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visibleAudioIdsKey]);

  const openEdit = (note: StudyNote) => {
    setEditingNote(note);
    setTitleInput(note.title);
    setSubjectInput(note.subject);
    setContentInput(note.content);
    setDraftAttachments(note.attachments ? [...note.attachments] : []);
    setUploadError(null);
    setVoiceError(null);
  };

  const openNew = () => {
    setEditingNote(null);
    setTitleInput('');
    setSubjectInput('math');
    setContentInput('');
    setDraftAttachments([]);
    setUploadError(null);
    setVoiceError(null);
    onOpenCreateModal();
  };

  const closeEditor = () => {
    handleDiscardVoiceNote();
    setCameraOpen(false);
    setEditingNote(null);
    setTitleInput('');
    setContentInput('');
    setDraftAttachments([]);
    setUploadError(null);
    setVoiceError(null);
    onCloseCreateModal();
  };

  const handleStartVoiceNote = async () => {
    setVoiceError(null);
    setUploadError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError(t.voiceUnsupportedError);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const { mimeType, ext } = pickSupportedAudioMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      voiceDiscardRef.current = false;
      voiceElapsedRef.current = 0;
      setVoiceElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const shouldDiscard = voiceDiscardRef.current;
        const durationSeconds = Math.max(1, voiceElapsedRef.current);
        const chunks = [...audioChunksRef.current];
        const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
        cleanupVoiceResources();
        setVoiceState('idle');
        setVoiceElapsedSec(0);
        voiceElapsedRef.current = 0;

        if (shouldDiscard || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: resolvedMime });
        if (blob.size === 0) return;
        if (blob.size > MAX_ATTACHMENT_BYTES) {
          setUploadError(t.noteFileTooLarge);
          return;
        }

        try {
          const id = createId('att');
          const stamp = new Date().toLocaleTimeString('en-GB').replace(/:/g, '-');
          const fileName = `Voice-Note-${stamp}.${ext}`;
          await putAttachmentBlob(id, blob, resolvedMime, fileName);

          const objectUrl = URL.createObjectURL(blob);
          audioUrlMapRef.current = { ...audioUrlMapRef.current, [id]: objectUrl };
          setAudioUrlMap((prev) => ({ ...prev, [id]: objectUrl }));

          const newAttachment: NoteAttachment = {
            id,
            name: fileName,
            kind: 'audio',
            mimeType: resolvedMime,
            sizeBytes: blob.size,
            durationSeconds,
            createdAt: new Date().toISOString(),
          };
          setDraftAttachments((prev) => [...prev, newAttachment]);
          setTitleInput((prevTitle) =>
            prevTitle.trim()
              ? prevTitle
              : lang === 'hi'
                ? `वॉइस नोट — ${getLocalDateKey()}`
                : `Voice Note — ${getLocalDateKey()}`
          );
          setUploadError(null);
        } catch {
          setUploadError(
            lang === 'hi' ? 'वॉइस नोट सेव करने में समस्या आई।' : 'Failed to save voice note.'
          );
        }
      };

      recorder.start(250);
      setVoiceState('recording');

      voiceTimerRef.current = window.setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          voiceElapsedRef.current += 1;
          setVoiceElapsedSec(voiceElapsedRef.current);
        }
      }, 1000);

      // Optional live microphone amplitude visualizer
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          voiceAudioCtxRef.current = ctx;

          const dataArr = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!voiceAudioCtxRef.current) return;
            if (mediaRecorderRef.current?.state === 'recording') {
              analyser.getByteFrequencyData(dataArr);
              const bars: number[] = [];
              const step = Math.max(1, Math.floor(dataArr.length / 12));
              for (let i = 0; i < 12; i++) {
                const raw = dataArr[Math.min(dataArr.length - 1, i * step)] / 255;
                bars.push(Math.max(0.16, Math.min(1, raw * 1.35)));
              }
              setVoiceLevels(bars);
            } else {
              setVoiceLevels(Array(12).fill(0.18));
            }
            voiceAnalyserRafRef.current = window.requestAnimationFrame(tick);
          };
          voiceAnalyserRafRef.current = window.requestAnimationFrame(tick);
        }
      } catch {
        // Visualizer is optional; MediaRecorder continues normally
      }
    } catch {
      cleanupVoiceResources();
      setVoiceState('idle');
      setVoiceError(t.voiceMicError);
    }
  };

  const handleTogglePauseVoiceNote = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    try {
      if (rec.state === 'recording' && typeof rec.pause === 'function') {
        rec.pause();
        setVoiceState('paused');
      } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
        rec.resume();
        setVoiceState('recording');
      }
    } catch {
      // Ignore unsupported pause/resume on older browsers
    }
  };

  const handleStopAndSaveVoiceNote = () => {
    voiceDiscardRef.current = false;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupVoiceResources();
        setVoiceState('idle');
      }
    }
  };

  const handleCaptureNotePhoto = async () => {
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

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        try {
          const id = createId('att');
          const fileName = `Photo-${new Date().toLocaleTimeString('en-GB').replace(/:/g, '-')}.jpg`;
          await putAttachmentBlob(id, blob, 'image/jpeg', fileName);
          const previewDataUrl = await createImageThumbnail(blob);
          const newAttachment: NoteAttachment = {
            id,
            name: fileName,
            kind: 'image',
            mimeType: 'image/jpeg',
            sizeBytes: blob.size,
            previewDataUrl,
            createdAt: new Date().toISOString(),
          };
          setDraftAttachments((prev) => [...prev, newAttachment]);
          if (!titleInput.trim()) {
            setTitleInput(
              lang === 'hi' ? `नोटबुक फोटो — ${getLocalDateKey()}` : `Notebook Photo — ${getLocalDateKey()}`
            );
          }
          setCameraOpen(false);
          setUploadError(null);
        } catch {
          setUploadError(lang === 'hi' ? 'फोटो सेव करने में समस्या आई।' : 'Failed to save captured photo.');
        }
      },
      'image/jpeg',
      0.86
    );
  };

  const handleAttachPhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadError(null);
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setUploadError(t.noteFileTooLarge);
        continue;
      }
      try {
        const id = createId('att');
        await putAttachmentBlob(id, file, file.type || 'image/jpeg', file.name);
        const previewDataUrl = await createImageThumbnail(file);
        const att: NoteAttachment = {
          id,
          name: file.name,
          kind: 'image',
          mimeType: file.type || 'image/jpeg',
          sizeBytes: file.size,
          previewDataUrl,
          createdAt: new Date().toISOString(),
        };
        setDraftAttachments((prev) => [...prev, att]);
        if (!titleInput.trim()) {
          setTitleInput(file.name.replace(/\.[^.]+$/, ''));
        }
      } catch {
        setUploadError(lang === 'hi' ? 'फोटो अपलोड नहीं हो सकी।' : 'Could not attach image.');
      }
    }
  };

  const handleAttachTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setUploadError(t.noteFileTooLarge);
      return;
    }

    try {
      const text = await file.text();
      const id = createId('att');
      await putAttachmentBlob(id, file, file.type || 'text/plain', file.name);
      const att: NoteAttachment = {
        id,
        name: file.name,
        kind: 'text',
        mimeType: file.type || 'text/plain',
        sizeBytes: file.size,
        textContent: text.slice(0, 12000),
        createdAt: new Date().toISOString(),
      };
      setDraftAttachments((prev) => [...prev, att]);
      if (!titleInput.trim()) {
        setTitleInput(file.name.replace(/\.[^.]+$/, ''));
      }
      // Also auto-populate editor content if empty so user can immediately read/edit it
      if (!contentInput.trim()) {
        setContentInput(text.slice(0, 12000));
      }
      setUploadError(null);
    } catch {
      setUploadError(lang === 'hi' ? 'टेक्स्ट फाइल पढ़ने में समस्या आई।' : 'Could not read text file.');
    }
  };

  const handleAttachPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setUploadError(t.noteFileTooLarge);
      return;
    }

    try {
      const id = createId('att');
      await putAttachmentBlob(id, file, 'application/pdf', file.name);
      const att: NoteAttachment = {
        id,
        name: file.name,
        kind: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: file.size,
        createdAt: new Date().toISOString(),
      };
      setDraftAttachments((prev) => [...prev, att]);
      if (!titleInput.trim()) {
        setTitleInput(file.name.replace(/\.pdf$/i, ''));
      }
      setUploadError(null);
    } catch {
      setUploadError(lang === 'hi' ? 'PDF फाइल सेव करने में समस्या आई।' : 'Could not attach PDF file.');
    }
  };

  const handleRemoveDraftAttachment = (attId: string) => {
    setDraftAttachments((prev) => prev.filter((item) => item.id !== attId));
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = titleInput.trim();
    const cleanedContent = contentInput.trim();
    if (!cleanedTitle) return;
    if (!cleanedContent && draftAttachments.length === 0) return;

    if (editingNote) {
      onUpdateNote(editingNote.id, {
        title: cleanedTitle,
        content: cleanedContent,
        subject: subjectInput,
        attachments: draftAttachments,
      });
      setSelectedNoteId(editingNote.id);
    } else {
      onCreateNote({
        title: cleanedTitle,
        content: cleanedContent,
        subject: subjectInput,
        attachments: draftAttachments,
      });
    }
    closeEditor();
  };

  const formatNoteDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  const triggerBlobDownload = (filename: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadAttachment = async (att: NoteAttachment) => {
    const storedBlob = await getAttachmentBlob(att.id);
    if (storedBlob) {
      triggerBlobDownload(att.name, storedBlob);
      return;
    }
    if (att.kind === 'text' && att.textContent) {
      triggerBlobDownload(att.name, new Blob([att.textContent], { type: 'text/plain;charset=utf-8' }));
    } else if (att.kind === 'image' && att.previewDataUrl) {
      const link = document.createElement('a');
      link.href = att.previewDataUrl;
      link.download = att.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handleTogglePdfPreview = async (att: NoteAttachment) => {
    if (previewPdfMap[att.id]) {
      URL.revokeObjectURL(previewPdfMap[att.id]);
      setPreviewPdfMap((prev) => {
        const next = { ...prev };
        delete next[att.id];
        return next;
      });
      return;
    }
    const blob = await getAttachmentBlob(att.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setPreviewPdfMap((prev) => ({ ...prev, [att.id]: url }));
  };

  const handleOpenImageLightbox = async (att: NoteAttachment) => {
    const blob = await getAttachmentBlob(att.id);
    if (blob) {
      const url = URL.createObjectURL(blob);
      setLightboxImage({ src: url, name: att.name });
      return;
    }
    if (att.previewDataUrl) {
      setLightboxImage({ src: att.previewDataUrl, name: att.name });
    }
  };

  const formatSingleNoteAsText = (note: StudyNote): string => {
    const subjectText = getSubjectLabel(note.subject, lang);
    const sourceText = note.source === 'ai' ? t.noteSourceAi : t.noteSourcePersonal;
    const dateText = formatNoteDate(note.updatedAt);
    const attLines =
      note.attachments && note.attachments.length > 0
        ? [
            ``,
            `${t.noteAttachmentsTitle}: ${note.attachments.map((a) => `${a.name} (${formatFileSize(a.sizeBytes)})`).join(', ')}`,
          ]
        : [];
    return [
      `============================================================`,
      `${note.title}`,
      `============================================================`,
      `${t.subjectLabel}: ${subjectText}`,
      `${lang === 'hi' ? 'स्रोत' : 'Source'}: ${sourceText}`,
      `${lang === 'hi' ? 'दिनांक' : 'Date'}: ${dateText}`,
      `------------------------------------------------------------`,
      ``,
      note.content,
      ...attLines,
      ``,
      `— made by RISHI ❤️`,
      ``,
    ].join('\n');
  };

  const handleExportSingleNote = (note: StudyNote) => {
    const safeSlug =
      note.title
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .replace(/\s+/g, '-')
        .slice(0, 48) || 'study-note';
    triggerBlobDownload(
      `${safeSlug}.txt`,
      new Blob([formatSingleNoteAsText(note)], { type: 'text/plain;charset=utf-8' })
    );
  };

  const isYoutubeNote = useCallback((note: StudyNote): boolean => {
    if (note.source !== 'ai') return false;
    return (
      /(youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts)/i.test(note.content || '') ||
      /^youtube\b/i.test((note.title || '').trim())
    );
  }, []);

  const getNoteSourceDisplayLabel = useCallback(
    (note: StudyNote): string => {
      if (isYoutubeNote(note)) return t.noteSourceYoutube;
      return note.source === 'ai' ? t.noteSourceAi : t.noteSourcePersonal;
    },
    [isYoutubeNote, t.noteSourceAi, t.noteSourcePersonal, t.noteSourceYoutube]
  );

  // Prune any deleted note IDs from PDF selection automatically
  useEffect(() => {
    const validIds = new Set(notes.map((n) => n.id));
    setSelectedPdfIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [notes]);

  useEffect(() => {
    if (!batchPdfToast) return;
    const timer = window.setTimeout(() => setBatchPdfToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [batchPdfToast]);

  const selectedPdfIdSet = useMemo(() => new Set(selectedPdfIds), [selectedPdfIds]);

  const selectedNotesForPdf = useMemo(
    () => notes.filter((n) => selectedPdfIdSet.has(n.id)),
    [notes, selectedPdfIdSet]
  );

  const allFilteredSelected =
    filteredNotes.length > 0 && filteredNotes.every((n) => selectedPdfIdSet.has(n.id));

  const aiOrYoutubeNotesCount = useMemo(
    () => notes.filter((n) => n.source === 'ai').length,
    [notes]
  );

  const toggleNoteSelectedForPdf = (noteId: string) => {
    setSelectedPdfIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  };

  const handleToggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredNotes.map((n) => n.id));
      setSelectedPdfIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set(selectedPdfIds);
      filteredNotes.forEach((n) => merged.add(n.id));
      setSelectedPdfIds(Array.from(merged));
    }
  };

  const handleSelectAllYoutubeAndAi = () => {
    const merged = new Set(selectedPdfIds);
    notes.forEach((n) => {
      if (n.source === 'ai') merged.add(n.id);
    });
    setSelectedPdfIds(Array.from(merged));
  };

  const handleConfirmDeleteSingleNote = (noteId: string) => {
    setFlashcardDecks((prev) => removeNoteFlashcardDeck(prev, noteId));
    setSelectedPdfIds((prev) => prev.filter((id) => id !== noteId));
    if (activeNote?.id === noteId) {
      setReaderMode('note');
      setSelectedNoteId(null);
    }
    setConfirmDeleteNoteId(null);
    onDeleteNote(noteId);
  };

  const handleConfirmDeleteSelectedNotes = () => {
    if (selectedNotesForPdf.length === 0) return;
    const idsToRemove = selectedNotesForPdf.map((n) => n.id);
    const removeSet = new Set(idsToRemove);
    setFlashcardDecks((prev) => {
      let next = prev;
      idsToRemove.forEach((id) => {
        next = removeNoteFlashcardDeck(next, id);
      });
      return next;
    });
    if (activeNote && removeSet.has(activeNote.id)) {
      setReaderMode('note');
      setSelectedNoteId(null);
    }
    idsToRemove.forEach((id) => onDeleteNote(id));
    setSelectedPdfIds([]);
    setConfirmDeleteSelected(false);
    setConfirmDeleteNoteId(null);
  };

  const buildAttachmentsSummary = (note: StudyNote): string | undefined => {
    if (!note.attachments || note.attachments.length === 0) return undefined;
    return note.attachments
      .map((a) => `${a.name} (${formatFileSize(a.sizeBytes)})`)
      .join(', ');
  };

  const handleExportNotePdf = async (note: StudyNote) => {
    if (pdfExportingId || batchPdfExporting) return;
    setPdfExportingId(note.id);
    try {
      const pdfBlob = await generateStudyNotePdfBlob({
        title: note.title,
        content: note.content,
        subjectLabel: getSubjectLabel(note.subject, lang),
        sourceLabel: getNoteSourceDisplayLabel(note),
        dateLabel: formatNoteDate(note.updatedAt),
        lang,
        attachmentsSummary: buildAttachmentsSummary(note),
      });
      triggerBlobDownload(makeSafePdfFilename(note.title), pdfBlob);
    } finally {
      setPdfExportingId(null);
    }
  };

  const handleExportSelectedNotesPdf = async () => {
    if (batchPdfExporting || pdfExportingId) return;
    const targetNotes = selectedNotesForPdf.length > 0 ? selectedNotesForPdf : filteredNotes;
    if (targetNotes.length === 0) return;

    setBatchPdfExporting(true);
    try {
      const exportedDateLabel = formatNoteDate(new Date().toISOString()) || getLocalDateKey();
      const isCustomSelection = selectedNotesForPdf.length > 0;
      const pdfBlob = await generateMultiNotePdfBlob(
        targetNotes.map((note) => ({
          title: note.title,
          content: note.content,
          subjectLabel: getSubjectLabel(note.subject, lang),
          sourceLabel: getNoteSourceDisplayLabel(note),
          dateLabel: formatNoteDate(note.updatedAt),
          attachmentsSummary: buildAttachmentsSummary(note),
        })),
        {
          bundleTitle: isCustomSelection ? t.selectedPdfBundleTitle : t.allPdfBundleTitle,
          exportedDateLabel,
          lang,
        }
      );

      const fileName =
        targetNotes.length === 1
          ? makeSafePdfFilename(targetNotes[0].title)
          : `LakshyaStudy-Notes-${getLocalDateKey()}-${targetNotes.length}.pdf`;
      triggerBlobDownload(fileName, pdfBlob);

      const aiYoutubeCount = targetNotes.filter((n) => n.source === 'ai').length;
      setBatchPdfToast({ total: targetNotes.length, aiYoutubeCount });
    } finally {
      setBatchPdfExporting(false);
    }
  };

  const handleExportAllNotes = () => {
    if (filteredNotes.length === 0) return;
    const header = [
      `LakshyaStudy — ${t.navNotes} (made by RISHI ❤️)`,
      `${lang === 'hi' ? 'निर्यात दिनांक' : 'Exported on'}: ${getLocalDateKey()}`,
      `${lang === 'hi' ? 'कुल नोट्स' : 'Total Notes'}: ${filteredNotes.length}`,
      ``,
      ``,
    ].join('\n');
    const body = filteredNotes.map(formatSingleNoteAsText).join('\n');
    triggerBlobDownload(
      `LakshyaStudy-Notes-${getLocalDateKey()}.txt`,
      new Blob([header + body], { type: 'text/plain;charset=utf-8' })
    );
  };

  return (
    <div className="space-y-6">
      {/* Study Notes Top Workspace Switch: My Study Notes | Calculation Booster */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/90 p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setNotesWorkspaceTab('notes')}
            className={`relative z-10 inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-semibold whitespace-nowrap sm:text-sm ${
              notesWorkspaceTab === 'notes'
                ? 'text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {notesWorkspaceTab === 'notes' && (
              <motion.span
                layoutId="notesWorkspaceActivePill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 430, damping: 32 }}
                className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-emerald-700 shadow-xs"
              />
            )}
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>{t.notesTabMyNotes}</span>
            <span
              className={`font-mono-num text-[11px] ${
                notesWorkspaceTab === 'notes' ? 'text-emerald-100' : 'text-slate-400'
              }`}
            >
              ({notes.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setNotesWorkspaceTab('booster')}
            className={`relative z-10 inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-semibold whitespace-nowrap sm:text-sm ${
              notesWorkspaceTab === 'booster'
                ? 'text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {notesWorkspaceTab === 'booster' && (
              <motion.span
                layoutId="notesWorkspaceActivePill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 430, damping: 32 }}
                className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-indigo-700 shadow-xs"
              />
            )}
            <Calculator className="h-4 w-4 shrink-0" />
            <span>{t.notesTabBooster}</span>
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {notesWorkspaceTab === 'booster' ? (
          <motion.div
            key="notes-booster-panel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <CalculationBoosterPanel
              lang={lang}
              userProfile={userProfile}
              onSaveAiNote={onSaveAiNote}
            />
          </motion.div>
        ) : (
          <motion.div
            key="notes-library-panel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
      {/* Filter & Search Bar */}
      <div className="overflow-hidden rounded-xl border border-emerald-200/70 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-white px-5 py-3.5">
          <div className="flex items-center gap-1 rounded-lg bg-white/90 p-1 ring-1 ring-emerald-200/70">
            {(['all', 'personal', 'ai'] as NoteSourceFilter[]).map((key) => {
              const label =
                key === 'all'
                  ? t.notesFilterAll
                  : key === 'personal'
                    ? t.notesFilterPersonal
                    : t.notesFilterAi;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSourceFilter(key)}
                  className={`relative z-10 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    sourceFilter === key
                      ? 'text-white'
                      : 'text-slate-600 hover:text-emerald-800'
                  }`}
                >
                  {sourceFilter === key && (
                    <motion.span
                      layoutId="notesSourceFilterPill"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="pointer-events-none absolute inset-0 -z-10 rounded-md bg-emerald-700 shadow-xs"
                    />
                  )}
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-1 flex-col gap-2 sm:max-w-lg sm:flex-row sm:items-center sm:justify-end">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.notesSearchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <select
              aria-label={t.subjectLabel}
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-emerald-600 focus:outline-none"
            >
              <option value="all">{t.allSubjects}</option>
              {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                <option key={key} value={key}>
                  {getSubjectLabel(key, lang, true)}
                </option>
              ))}
            </select>
              <button
                type="button"
                disabled={liveTalkPreparing}
                onClick={() => {
                  if (liveTalkOpen) {
                    setLiveTalkOpen(false);
                  } else {
                    handleOpenNotesLiveTalk({ note: activeNote });
                  }
                }}
                aria-expanded={liveTalkOpen}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
                  liveTalkOpen
                    ? 'border-indigo-800 bg-indigo-800 text-white hover:bg-indigo-900'
                    : 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800'
                }`}
              >
                {liveTalkPreparing ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <Mic className="h-3.5 w-3.5 shrink-0" />
                )}
                {t.liveTalkOpenBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiFocusedAttachmentId(null);
                  setAiPanelOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setYtPanelOpen(false);
                      setLiveTalkOpen(false);
                    }
                    return next;
                  });
                }}
                aria-expanded={aiPanelOpen}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  aiPanelOpen
                    ? 'border-violet-700 bg-violet-700 text-white hover:bg-violet-800'
                    : 'border-violet-300 bg-violet-600 text-white hover:bg-violet-700'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                {t.noteAiOpenBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setYtLang(lang);
                  setYtError(null);
                  setYtPanelOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setAiPanelOpen(false);
                      setLiveTalkOpen(false);
                    }
                    return next;
                  });
                }}
                aria-expanded={ytPanelOpen}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  ytPanelOpen
                    ? 'border-rose-700 bg-rose-700 text-white hover:bg-rose-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                <Youtube className="h-3.5 w-3.5 shrink-0" />
                {t.ytNotesBtn}
              </button>
              {filteredNotes.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={batchPdfExporting}
                    onClick={handleExportSelectedNotesPdf}
                    className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
                      selectedNotesForPdf.length > 0
                        ? 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800'
                        : 'border-rose-200 bg-white text-rose-800 hover:bg-rose-50'
                    }`}
                  >
                    {batchPdfExporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {batchPdfExporting
                      ? t.generatingPdfText
                      : selectedNotesForPdf.length > 0
                        ? `${t.exportSelectedPdfBtn} (${selectedNotesForPdf.length})`
                        : t.exportAllPdfBtn}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAllNotes}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    {t.exportAllNotesTxtBtn}
                  </button>
                </>
              )}
            </div>
          </div>

        {/* Batch PDF Export Confirmation Banner */}
        {batchPdfToast && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-200/80 bg-indigo-50/75 px-5 py-2.5 text-xs text-indigo-950"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-700" />
              <p className="truncate font-medium">
                {t.selectedPdfExportedToast} ·{' '}
                <span className="font-mono-num font-semibold">{batchPdfToast.total}</span>{' '}
                {lang === 'hi' ? 'नोट्स' : batchPdfToast.total === 1 ? 'note' : 'notes'}
                {batchPdfToast.aiYoutubeCount > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="font-mono-num font-semibold text-rose-700">
                      {batchPdfToast.aiYoutubeCount}
                    </span>{' '}
                    {lang === 'hi' ? 'YouTube / AI शामिल' : 'YouTube / AI included'}
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBatchPdfToast(null)}
              aria-label={t.closeCameraBtn}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-indigo-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Success Toast after Generating YouTube Notes */}
        {ytSuccessInfo && !ytPanelOpen && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200/80 bg-emerald-50/75 px-5 py-3 text-xs text-emerald-950"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {t.ytNotesSuccessToast} · <strong className="font-semibold">{ytSuccessInfo.title}</strong>
                </p>
                {ytSuccessInfo.pdfAttachment && (
                  <p className="mt-0.5 text-[11px] text-emerald-800/85">
                    {t.ytNotesPdfReadyHint}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {ytSuccessInfo.pdfAttachment && (
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(ytSuccessInfo.pdfAttachment!)}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  {t.ytNotesDownloadPdfBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => setYtSuccessInfo(null)}
                aria-label={t.closeCameraBtn}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-emerald-100 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Inline YouTube-to-AI-Notes Generator Panel */}
        {ytPanelOpen && (
          <section
            aria-label={t.ytNotesTitle}
            className="border-b border-rose-200/80 bg-gradient-to-br from-rose-50/80 via-amber-50/25 to-white px-5 py-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
                  <Youtube className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900">{t.ytNotesTitle}</h3>
                  <p className="mt-0.5 text-xs text-slate-600">{t.ytNotesSub}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setYtPanelOpen(false)}
                aria-label={t.closeCameraBtn}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleGenerateYoutubeNotes} className="mt-4 space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
                <div className="flex-1 min-w-0">
                  <label htmlFor="yt-url-input" className="mb-1.5 block text-xs font-medium text-slate-700">
                    {t.ytNotesUrlLabel}
                  </label>
                  <input
                    id="yt-url-input"
                    type="url"
                    required
                    disabled={ytLoading}
                    value={ytUrl}
                    onChange={(e) => {
                      setYtUrl(e.target.value);
                      if (ytError) setYtError(null);
                    }}
                    placeholder={t.ytNotesUrlPlaceholder}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/15 disabled:opacity-60"
                  />
                </div>

                <div className="w-full sm:w-44 shrink-0">
                  <label htmlFor="yt-subject-select" className="mb-1.5 block text-xs font-medium text-slate-700">
                    {t.subjectLabel}
                  </label>
                  <select
                    id="yt-subject-select"
                    disabled={ytLoading}
                    value={ytSubject}
                    onChange={(e) => setYtSubject(e.target.value as SubjectId)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/15 disabled:opacity-60"
                  >
                    {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                      <option key={key} value={key}>
                        {getSubjectLabel(key, lang, true)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Live YouTube Thumbnail Preview when URL is valid */}
              {ytVideoId && (
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
                  <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-md bg-slate-900">
                    {!ytThumbFailed ? (
                      <img
                        src={getYouTubeThumbnailUrl(ytVideoId)}
                        alt={`YouTube video ${ytVideoId}`}
                        referrerPolicy="no-referrer"
                        onError={() => setYtThumbFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-600 to-slate-900 text-white">
                        <Youtube className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900">
                      {lang === 'hi' ? 'YouTube वीडियो पहचाना गया' : 'YouTube video ready'}
                    </p>
                    <p className="font-mono-num mt-0.5 truncate text-[11px] text-slate-500">
                      youtube.com/watch?v={ytVideoId}
                    </p>
                  </div>
                </div>
              )}

              {/* Format & Language Controls + Generate CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      disabled={ytLoading}
                      onClick={() => setYtStyle('detailed')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        ytStyle === 'detailed'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.ytNotesStyleDetailed}
                    </button>
                    <button
                      type="button"
                      disabled={ytLoading}
                      onClick={() => setYtStyle('quick')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        ytStyle === 'quick'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.ytNotesStyleQuick}
                    </button>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      disabled={ytLoading}
                      onClick={() => setYtLang('hi')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        ytLang === 'hi'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      हिन्दी
                    </button>
                    <button
                      type="button"
                      disabled={ytLoading}
                      onClick={() => setYtLang('en')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        ytLang === 'en'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={ytLoading || !ytUrl.trim()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm whitespace-nowrap shrink-0"
                >
                  {ytLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t.ytNotesGenerating}
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      {t.ytNotesGenerateBtn}
                    </>
                  )}
                </button>
              </div>

              {ytError && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-red-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {ytError}
                </p>
              )}
            </form>
          </section>
        )}

        {/* Inline Study Notes AI Assistant & Two-Way Live AI Talk Panels */}
        <div ref={aiPanelAnchorRef}>
          {liveTalkOpen && (
            <LiveDoubtTalkPanel
              key={liveTalkSessionKey}
              lang={lang}
              subject={
                (liveTalkTargetNoteId
                  ? notes.find((n) => n.id === liveTalkTargetNoteId)?.subject
                  : activeNote?.subject) || 'other'
              }
              userProfile={userProfile}
              noteContext={liveTalkNoteContext}
              initialMedia={liveTalkInitialMedia}
              initialPrompt={liveTalkInitialPrompt}
              customTitle={t.noteLiveTalkTitle}
              customSubtitle={t.noteLiveTalkSubtitle}
              autoConnect={true}
              className="border-b border-indigo-200/80"
              onClose={() => {
                setLiveTalkOpen(false);
                setLiveTalkNoteContext(null);
                setLiveTalkInitialMedia(null);
                setLiveTalkInitialPrompt(undefined);
                setLiveTalkTargetNoteId(null);
              }}
              onSaveTranscriptToNotes={({ title, content, subject }) => {
                const newId = onSaveAiNote({ title, content, subject });
                setSelectedNoteId(newId);
              }}
              onAppendTranscriptToNote={
                liveTalkTargetNoteId
                  ? (appendedMarkdown) => {
                      const target = notes.find((n) => n.id === liveTalkTargetNoteId);
                      if (!target) return;
                      const divider =
                        lang === 'hi'
                          ? '\n\n---\n### लाइव AI चर्चा\n\n'
                          : '\n\n---\n### Live AI Discussion\n\n';
                      const nextContent = target.content.trim()
                        ? `${target.content.trim()}${divider}${appendedMarkdown}`
                        : appendedMarkdown;
                      onUpdateNote(target.id, {
                        title: target.title,
                        content: nextContent,
                        subject: target.subject,
                        attachments: target.attachments || [],
                      });
                    }
                  : undefined
              }
            />
          )}

          {aiPanelOpen && (
            <NoteAiAssistantPanel
              lang={lang}
              activeNote={activeNote}
              focusedAttachmentId={aiFocusedAttachmentId}
              userProfile={userProfile}
              onClose={() => {
                setAiPanelOpen(false);
                setAiFocusedAttachmentId(null);
              }}
              onSaveAsNewNote={({ title, content, subject }) => {
                const newId = onSaveAiNote({ title, content, subject });
                setSelectedNoteId(newId);
              }}
              onAppendToActiveNote={(note, appendedMarkdown) => {
                const divider = lang === 'hi' ? '\n\n---\n### AI नोट्स सहायक\n\n' : '\n\n---\n### Note AI Assistant\n\n';
                const nextContent = note.content.trim()
                  ? `${note.content.trim()}${divider}${appendedMarkdown}`
                  : appendedMarkdown;
                onUpdateNote(note.id, {
                  title: note.title,
                  content: nextContent,
                  subject: note.subject,
                  attachments: note.attachments || [],
                });
              }}
            />
          )}
        </div>

        {/* Notes Master-Detail Workspace */}
        {filteredNotes.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h3 className="text-sm font-semibold text-slate-900">{t.emptyNotesTitle}</h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">{t.emptyNotesDesc}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openNew}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                {t.addFirstNote}
              </button>
              <button
                type="button"
                disabled={liveTalkPreparing}
                onClick={() => handleOpenNotesLiveTalk({ note: null })}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:opacity-60 whitespace-nowrap"
              >
                <Mic className="h-4 w-4" />
                {t.liveTalkOpenBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiFocusedAttachmentId(null);
                  setYtPanelOpen(false);
                  setLiveTalkOpen(false);
                  setAiPanelOpen(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-800 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" />
                {t.noteAiOpenBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setYtLang(lang);
                  setYtError(null);
                  setAiPanelOpen(false);
                  setLiveTalkOpen(false);
                  setYtPanelOpen(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-800 transition-colors hover:bg-rose-100 whitespace-nowrap"
              >
                <Youtube className="h-4 w-4" />
                {t.ytNotesBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left List with Multi-Select Checkboxes for PDF Export */}
            <div className="flex flex-col lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={handleToggleSelectAllFiltered}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                  />
                  <span>
                    {t.selectAllNotesLabel}{' '}
                    <span className="font-mono-num text-slate-500">({filteredNotes.length})</span>
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  {aiOrYoutubeNotesCount > 0 && (
                    <button
                      type="button"
                      onClick={handleSelectAllYoutubeAndAi}
                      className="rounded-md px-2 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
                    >
                      {t.selectYoutubeAiBtn}
                    </button>
                  )}
                  {selectedNotesForPdf.length > 0 && (
                    <>
                      <span className="font-mono-num text-[11px] font-semibold text-indigo-700">
                        {selectedNotesForPdf.length} {t.selectedNotesCountUnit}
                      </span>
                      {confirmDeleteSelected ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={handleConfirmDeleteSelectedNotes}
                            className="rounded-md bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
                          >
                            {t.confirmDeleteNoteBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSelected(false)}
                            className="rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200/70 whitespace-nowrap"
                          >
                            {t.cancelBtn}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSelected(true)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
                        >
                          <Trash2 className="h-3 w-3" />
                          {t.deleteBtn} ({selectedNotesForPdf.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPdfIds([]);
                          setConfirmDeleteSelected(false);
                        }}
                        className="rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 whitespace-nowrap"
                      >
                        {t.clearSelectionBtn}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <ul className="max-h-[340px] divide-y divide-slate-200 overflow-y-auto lg:max-h-[620px]">
                {filteredNotes.map((note) => {
                  const isSelected = activeNote?.id === note.id;
                  const isCheckedForPdf = selectedPdfIdSet.has(note.id);
                  const isConfirmingRowDelete = confirmDeleteNoteId === note.id;
                  const subjColor = getSubjectColor(note.subject);
                  const attachCount = note.attachments?.length || 0;
                  const flashcardCount = flashcardDecks[note.id]?.cards.length || 0;
                  const fromYoutube = isYoutubeNote(note);
                  const sourceLabel = getNoteSourceDisplayLabel(note);
                  return (
                    <li
                      key={note.id}
                      className={`flex items-start gap-2.5 px-4 py-3.5 transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/75'
                          : isCheckedForPdf
                            ? 'bg-indigo-50/45'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isCheckedForPdf}
                        onChange={() => {
                          setConfirmDeleteSelected(false);
                          toggleNoteSelectedForPdf(note.id);
                        }}
                        aria-label={`${t.selectNoteForPdfAria}: ${note.title}`}
                        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedNoteId(note.id);
                          setReaderMode('note');
                          setConfirmDeleteNoteId(null);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className={`truncate text-sm font-semibold ${
                            isSelected ? 'text-emerald-950' : 'text-slate-900'
                          }`}
                        >
                          {note.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span className={`font-medium ${subjColor.text}`}>
                            {getSubjectLabel(note.subject, lang, true)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              fromYoutube
                                ? 'font-medium text-rose-700'
                                : note.source === 'ai'
                                  ? 'font-medium text-violet-700'
                                  : undefined
                            }
                          >
                            {sourceLabel}
                          </span>
                          {attachCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono-num text-teal-700">
                                <Paperclip className="h-3 w-3" />
                                {attachCount}
                              </span>
                            </>
                          )}
                          {flashcardCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono-num text-indigo-700">
                                <Layers className="h-3 w-3" />
                                {flashcardCount}
                              </span>
                            </>
                          )}
                        </div>
                        {note.content && (
                          <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                            {note.content.replace(/[#*$]/g, '')}
                          </p>
                        )}
                      </button>

                      {/* Direct Delete Control on Every Saved Note Row */}
                      <div className="flex shrink-0 items-center gap-1">
                        {isConfirmingRowDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteSingleNote(note.id)}
                              className="rounded-md bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
                            >
                              {t.deleteBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteNoteId(null)}
                              aria-label={t.cancelBtn}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteNoteId(note.id)}
                            aria-label={`${t.deleteBtn}: ${note.title}`}
                            title={t.deleteBtn}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Right Reader Pane */}
            {activeNote && (
              <div className="flex flex-col p-6 lg:col-span-8">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
                      {activeNote.title}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className={`font-medium ${getSubjectColor(activeNote.subject).text}`}>
                        {getSubjectLabel(activeNote.subject, lang)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          isYoutubeNote(activeNote)
                            ? 'font-medium text-rose-700'
                            : activeNote.source === 'ai'
                              ? 'font-medium text-violet-700'
                              : undefined
                        }
                      >
                        {getNoteSourceDisplayLabel(activeNote)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{formatNoteDate(activeNote.updatedAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setReaderMode((prev) => (prev === 'flashcards' ? 'note' : 'flashcards'))
                      }
                      aria-pressed={readerMode === 'flashcards'}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        readerMode === 'flashcards'
                          ? 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800'
                          : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      {t.flashcardsBtn}
                      {(flashcardDecks[activeNote.id]?.cards.length || 0) > 0 && (
                        <span className="font-mono-num opacity-85">
                          ({flashcardDecks[activeNote.id]?.cards.length})
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={liveTalkPreparing}
                      onClick={() => handleOpenNotesLiveTalk({ note: activeNote })}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {liveTalkPreparing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mic className="h-3.5 w-3.5" />
                      )}
                      {t.liveTalkOpenBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAiFocusedAttachmentId(null);
                        setYtPanelOpen(false);
                        setLiveTalkOpen(false);
                        setAiPanelOpen(true);
                        window.setTimeout(() => {
                          aiPanelAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 40);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-violet-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-800 whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {t.askAiFromNoteBtn}
                    </button>
                    <button
                      type="button"
                      disabled={pdfExportingId === activeNote.id}
                      onClick={() => handleExportNotePdf(activeNote)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {pdfExportingId === activeNote.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                      {pdfExportingId === activeNote.id ? t.generatingPdfText : t.exportNotePdfBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportSingleNote(activeNote)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.exportNoteTxtBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(activeNote)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {t.editBtn}
                    </button>
                    {confirmDeleteNoteId === activeNote.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmDeleteSingleNote(activeNote.id)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {t.confirmDeleteNoteBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNoteId(null)}
                          className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {t.cancelBtn}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteNoteId(activeNote.id)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/75 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.deleteBtn}
                      </button>
                    )}
                  </div>
                </div>

                {readerMode === 'flashcards' ? (
                  <FlashcardsPanel
                    lang={lang}
                    note={activeNote}
                    deck={flashcardDecks[activeNote.id] || null}
                    onUpdateDeckCards={(cards: Flashcard[]) =>
                      setFlashcardDecks((prev) =>
                        upsertNoteFlashcardDeck(
                          prev,
                          activeNote.id,
                          activeNote.title,
                          activeNote.subject,
                          cards
                        )
                      )
                    }
                    onBackToNote={() => setReaderMode('note')}
                  />
                ) : (
                  <>
                {/* Note Body */}
                {activeNote.content && (
                  <div className="tutor-prose mt-5 max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {activeNote.content}
                    </ReactMarkdown>
                  </div>
                )}

                {/* Attachments Viewer (Photos, PDFs, Text Files) */}
                {activeNote.attachments && activeNote.attachments.length > 0 && (
                  <div className="mt-6 border-t border-slate-200 pt-5">
                    <h3 className="text-xs font-semibold text-slate-700">
                      {t.noteAttachmentsTitle}{' '}
                      <span className="font-mono-num text-slate-400">
                        ({activeNote.attachments.length})
                      </span>
                    </h3>

                    <div className="mt-3 space-y-3">
                      {activeNote.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                            <div className="flex min-w-0 items-center gap-3">
                              {att.kind === 'image' && att.previewDataUrl ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenImageLightbox(att)}
                                  className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-white"
                                >
                                  <img
                                    src={att.previewDataUrl}
                                    alt={att.name}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ) : (
                                <div
                                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                                    att.kind === 'audio'
                                      ? 'bg-amber-100 text-amber-700'
                                      : att.kind === 'pdf'
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-blue-100 text-blue-700'
                                  }`}
                                >
                                  {att.kind === 'audio' ? (
                                    <Mic className="h-5 w-5" />
                                  ) : (
                                    <FileText className="h-5 w-5" />
                                  )}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-900">
                                  {att.name}
                                </p>
                                <p className="font-mono-num text-xs text-slate-500">
                                  {att.kind === 'audio'
                                    ? `${t.voiceAttachmentKindLabel}${att.durationSeconds ? ` · ${formatAudioDuration(att.durationSeconds)}` : ''} · ${formatFileSize(att.sizeBytes)}`
                                    : `${att.kind.toUpperCase()} · ${formatFileSize(att.sizeBytes)}`}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {(att.kind === 'image' || att.kind === 'pdf' || att.kind === 'text') && (
                                <button
                                  type="button"
                                  disabled={liveTalkPreparing}
                                  onClick={() =>
                                    handleOpenNotesLiveTalk({
                                      note: activeNote,
                                      focusedAttachment: att,
                                    })
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-60 whitespace-nowrap"
                                >
                                  <Mic className="h-3.5 w-3.5" />
                                  {t.liveTalkAiTalkBtn}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setAiFocusedAttachmentId(att.id);
                                  setYtPanelOpen(false);
                                  setLiveTalkOpen(false);
                                  setAiPanelOpen(true);
                                  window.setTimeout(() => {
                                    aiPanelAnchorRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  }, 40);
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-violet-800 whitespace-nowrap"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                {t.noteAiAskOnFileBtn}
                              </button>
                              {att.kind === 'image' && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenImageLightbox(att)}
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  {lang === 'hi' ? 'बड़ा देखें' : 'View'}
                                </button>
                              )}
                              {att.kind === 'pdf' && (
                                <button
                                  type="button"
                                  onClick={() => handleTogglePdfPreview(att)}
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800 hover:bg-rose-100 whitespace-nowrap"
                                >
                                  {previewPdfMap[att.id] ? (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      {t.noteHidePdfBtn}
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      {t.notePreviewPdfBtn}
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadAttachment(att)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                              >
                                <Download className="h-3.5 w-3.5" />
                                {t.noteDownloadFileBtn}
                              </button>
                            </div>
                          </div>

                          {/* Inline Voice Note Audio Player */}
                          {att.kind === 'audio' && (
                            <div className="border-t border-slate-200 bg-white px-4 py-3">
                              {audioUrlMap[att.id] ? (
                                <audio
                                  controls
                                  preload="metadata"
                                  src={audioUrlMap[att.id]}
                                  className="h-10 w-full"
                                />
                              ) : (
                                <p className="text-xs text-slate-500">
                                  {lang === 'hi' ? 'ऑडियो लोड हो रहा है...' : 'Loading audio...'}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Inline Image Preview */}
                          {att.kind === 'image' && att.previewDataUrl && (
                            <div className="border-t border-slate-200 bg-white p-3">
                              <img
                                src={att.previewDataUrl}
                                alt={att.name}
                                referrerPolicy="no-referrer"
                                onClick={() => handleOpenImageLightbox(att)}
                                className="max-h-72 cursor-zoom-in rounded-md border border-slate-200 object-contain"
                              />
                            </div>
                          )}

                          {/* Inline PDF Viewer */}
                          {att.kind === 'pdf' && previewPdfMap[att.id] && (
                            <div className="border-t border-slate-200 bg-white">
                              <iframe
                                src={previewPdfMap[att.id]}
                                title={att.name}
                                className="h-[460px] w-full"
                              />
                            </div>
                          )}

                          {/* Inline Text File Preview */}
                          {att.kind === 'text' && att.textContent && (
                            <pre className="max-h-56 overflow-auto border-t border-slate-200 bg-white p-3.5 font-mono text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                              {att.textContent}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* About the Developer Section at the end of Study Notes */}
      <AboutDeveloperSection
        lang={lang}
        onInspectPhoto={(src, name) => setLightboxImage({ src, name })}
      />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create / Edit Note Modal with Camera Photo + Photo Upload + .txt + PDF Upload */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <h2 id="note-modal-title" className="text-base font-semibold text-slate-900">
                {editingNote ? t.editNoteTitle : t.newNoteTitle}
              </h2>
              <button
                type="button"
                onClick={closeEditor}
                aria-label={t.cancelBtn}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditor} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="note-title-input" className="mb-1.5 block text-sm font-medium text-slate-700">
                    {t.noteTitleLabel}
                  </label>
                  <input
                    id="note-title-input"
                    type="text"
                    required
                    autoFocus
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder={t.noteTitlePlaceholder}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
                <div>
                  <label htmlFor="note-subject-select" className="mb-1.5 block text-sm font-medium text-slate-700">
                    {t.subjectLabel}
                  </label>
                  <select
                    id="note-subject-select"
                    value={subjectInput}
                    onChange={(e) => setSubjectInput(e.target.value as SubjectId)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                  >
                    {(Object.keys(SUBJECTS) as SubjectId[]).map((key) => (
                      <option key={key} value={key}>
                        {getSubjectLabel(key, lang, true)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Attachment Upload Toolbar: Voice Note, Camera Photo, Local Photo, .txt File, PDF */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-700">{t.noteAttachmentsLabel}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={voiceState === 'idle' ? handleStartVoiceNote : handleStopAndSaveVoiceNote}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      voiceState !== 'idle'
                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                        : 'border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    {voiceState !== 'idle' ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        {t.voiceStopSaveBtn}
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5 text-amber-700" />
                        {t.noteAttachVoiceBtn}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {t.noteAttachCameraBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800 transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {t.noteAttachPhotoBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => textInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {t.noteAttachTextBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 whitespace-nowrap shrink-0"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {t.noteAttachPdfBtn}
                  </button>

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleAttachPhotoFiles}
                    className="hidden"
                  />
                  <input
                    ref={textInputRef}
                    type="file"
                    accept=".txt,.md,text/plain,text/markdown"
                    onChange={handleAttachTextFile}
                    className="hidden"
                  />
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleAttachPdfFile}
                    className="hidden"
                  />
                </div>

                {/* Live Voice Note Recorder Controls */}
                {voiceState !== 'idle' && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-3 flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50/70 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
                        <Mic className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-rose-900">
                            {voiceState === 'paused' ? t.voiceRecordingPaused : t.voiceRecordingActive}
                          </span>
                          <span aria-hidden="true" className="text-rose-400">
                            ·
                          </span>
                          <span className="font-mono-num font-semibold text-rose-700">
                            {formatAudioDuration(voiceElapsedSec)}
                          </span>
                        </div>
                        {/* Real-time Microphone Level Bars */}
                        <div className="mt-1.5 flex h-4 items-end gap-1" aria-hidden="true">
                          {voiceLevels.map((lvl, idx) => (
                            <span
                              key={idx}
                              className="w-1 rounded-full bg-rose-500 transition-transform duration-75"
                              style={{
                                height: '100%',
                                transformOrigin: 'bottom',
                                transform: `scaleY(${lvl})`,
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleTogglePauseVoiceNote}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        {voiceState === 'paused' ? (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            {t.voiceResumeBtn}
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5" />
                            {t.voicePauseBtn}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleStopAndSaveVoiceNote}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-xs font-medium text-white hover:bg-rose-700 whitespace-nowrap"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        {t.voiceStopSaveBtn}
                      </button>
                      <button
                        type="button"
                        onClick={handleDiscardVoiceNote}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.voiceCancelBtn}
                      </button>
                    </div>
                  </div>
                )}

                {voiceError && (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {voiceError}
                  </p>
                )}

                {uploadError && (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {uploadError}
                  </p>
                )}

                {draftAttachments.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {draftAttachments.map((att) => (
                      <li
                        key={att.id}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {att.kind === 'image' && att.previewDataUrl ? (
                              <img
                                src={att.previewDataUrl}
                                alt={att.name}
                                referrerPolicy="no-referrer"
                                className="h-9 w-9 shrink-0 rounded object-cover"
                              />
                            ) : (
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded ${
                                  att.kind === 'audio'
                                    ? 'bg-amber-100 text-amber-700'
                                    : att.kind === 'pdf'
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {att.kind === 'audio' ? (
                                  <Mic className="h-4 w-4" />
                                ) : (
                                  <FileText className="h-4 w-4" />
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-slate-900">{att.name}</p>
                              <p className="font-mono-num text-[11px] text-slate-500">
                                {att.kind === 'audio'
                                  ? `${t.voiceAttachmentKindLabel}${att.durationSeconds ? ` · ${formatAudioDuration(att.durationSeconds)}` : ''} · ${formatFileSize(att.sizeBytes)}`
                                  : `${att.kind.toUpperCase()} · ${formatFileSize(att.sizeBytes)}`}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {att.kind === 'text' && att.textContent && (
                              <button
                                type="button"
                                onClick={() =>
                                  setContentInput((prev) =>
                                    prev ? `${prev}\n\n${att.textContent}` : att.textContent || ''
                                  )
                                }
                                className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                              >
                                {t.noteInsertTextBtn}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveDraftAttachment(att.id)}
                              aria-label={t.deleteBtn}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {att.kind === 'audio' && audioUrlMap[att.id] && (
                          <audio
                            controls
                            preload="metadata"
                            src={audioUrlMap[att.id]}
                            className="mt-2 h-9 w-full"
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label htmlFor="note-content-input" className="mb-1 block text-sm font-medium text-slate-700">
                  {t.noteContentLabel}
                </label>
                <p className="mb-1.5 text-xs text-slate-500">{t.noteContentOptionalHint}</p>
                <textarea
                  id="note-content-input"
                  rows={6}
                  required={draftAttachments.length === 0}
                  value={contentInput}
                  onChange={(e) => setContentInput(e.target.value)}
                  placeholder={t.noteContentPlaceholder}
                  className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={voiceState !== 'idle'}
                  className="min-h-[40px] rounded-lg bg-emerald-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {t.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera Capture Sub-Modal for Notes */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <span className="text-sm font-semibold">{t.noteAttachCameraBtn}</span>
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
                      photoInputRef.current?.click();
                    }}
                    className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <ImagePlus className="h-4 w-4" />
                    {t.noteAttachPhotoBtn}
                  </button>
                </div>
              ) : (
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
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
                  onClick={handleCaptureNotePhoto}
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

      {/* Image Lightbox Viewer */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (lightboxImage.src.startsWith('blob:')) {
              URL.revokeObjectURL(lightboxImage.src);
            }
            setLightboxImage(null);
          }}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4 px-2">
              <span className="truncate text-xs font-medium text-slate-200">{lightboxImage.name}</span>
              <button
                type="button"
                onClick={() => {
                  if (lightboxImage.src.startsWith('blob:')) {
                    URL.revokeObjectURL(lightboxImage.src);
                  }
                  setLightboxImage(null);
                }}
                aria-label={t.closeCameraBtn}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.name}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] w-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
