import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BreakSessionLog,
  DailyStudyRecord,
  DoubtMessage,
  DoubtThread,
  Flashcard,
  FlashcardDeck,
  FocusSessionLog,
  Language,
  NoteAttachment,
  RecurringTemplate,
  StudyNote,
  StudyTarget,
  SubjectId,
  TargetPriority,
  TimeSlot,
  UserProfile,
} from '../types';
import type { FlashcardDeckMap } from './flashcardsStorage';
import type { YouTubeMusicPreset } from './youtube';

const LAST_CLOUD_UID_KEY = 'lakshyastudy_last_cloud_uid_v1';
const UNLOCKED_BADGES_STORAGE_KEY = 'lakshyastudy_unlocked_badges_v1';

const VALID_SUBJECTS: Set<SubjectId> = new Set([
  'math',
  'english',
  'science',
  'hindi',
  'gk',
  'other',
]);
const VALID_TIME_SLOTS: Set<TimeSlot> = new Set(['morning', 'afternoon', 'evening', 'night']);
const VALID_PRIORITIES: Set<TargetPriority> = new Set(['high', 'medium', 'low']);
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const DATE_KEY_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export interface CloudUserAccountState {
  profile: UserProfile | null;
  language: Language;
  theme: 'light' | 'dark';
  remindersEnabled: boolean;
  unlockedBadges: Record<string, string>;
  savedYtMusicPresets: YouTubeMusicPreset[];
}

export interface FullLocalAppState {
  profile: UserProfile | null;
  language: Language;
  theme: 'light' | 'dark';
  remindersEnabled: boolean;
  unlockedBadges: Record<string, string>;
  savedYtMusicPresets: YouTubeMusicPreset[];
  records: Record<string, DailyStudyRecord>;
  templates: RecurringTemplate[];
  notes: StudyNote[];
  flashcardDecks: FlashcardDeckMap;
  doubts: DoubtThread[];
  focusSessions: FocusSessionLog[];
  breakSessions: BreakSessionLog[];
}

export interface CloudSyncTracker {
  userDocExists: boolean;
  userFingerprint: string;
  recordsIds: Set<string>;
  recordsFp: Map<string, string>;
  templatesIds: Set<string>;
  templatesFp: Map<string, string>;
  notesIds: Set<string>;
  notesFp: Map<string, string>;
  decksIds: Set<string>;
  decksFp: Map<string, string>;
  doubtsIds: Set<string>;
  doubtsFp: Map<string, string>;
  focusIds: Set<string>;
  focusFp: Map<string, string>;
  breakIds: Set<string>;
  breakFp: Map<string, string>;
}

export function createCloudSyncTracker(): CloudSyncTracker {
  return {
    userDocExists: false,
    userFingerprint: '',
    recordsIds: new Set(),
    recordsFp: new Map(),
    templatesIds: new Set(),
    templatesFp: new Map(),
    notesIds: new Set(),
    notesFp: new Map(),
    decksIds: new Set(),
    decksFp: new Map(),
    doubtsIds: new Set(),
    doubtsFp: new Map(),
    focusIds: new Set(),
    focusFp: new Map(),
    breakIds: new Set(),
    breakFp: new Map(),
  };
}

export function getLastCloudUid(): string | null {
  try {
    return localStorage.getItem(LAST_CLOUD_UID_KEY);
  } catch {
    return null;
  }
}

export function setLastCloudUid(uid: string): void {
  try {
    localStorage.setItem(LAST_CLOUD_UID_KEY, uid);
  } catch {
    // ignore storage errors
  }
}

export function readUnlockedBadgesLocal(): Record<string, string> {
  try {
    const raw = localStorage.getItem(UNLOCKED_BADGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

export function writeUnlockedBadgesLocal(badges: Record<string, string>): void {
  try {
    localStorage.setItem(UNLOCKED_BADGES_STORAGE_KEY, JSON.stringify(badges));
  } catch {
    // ignore
  }
}

function safeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function safeSubject(val: unknown): SubjectId {
  return typeof val === 'string' && VALID_SUBJECTS.has(val as SubjectId)
    ? (val as SubjectId)
    : 'other';
}

function safeTimeSlot(val: unknown): TimeSlot {
  return typeof val === 'string' && VALID_TIME_SLOTS.has(val as TimeSlot)
    ? (val as TimeSlot)
    : 'morning';
}

function safePriority(val: unknown): TargetPriority | undefined {
  return typeof val === 'string' && VALID_PRIORITIES.has(val as TargetPriority)
    ? (val as TargetPriority)
    : undefined;
}

function timestampToIso(val: unknown, fallbackIso?: string): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      // fallback
    }
  }
  if (typeof val === 'string' && val.trim()) return val;
  return fallbackIso || new Date().toISOString();
}

function clampDuration(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeBadgesMap(input: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  const entries = Object.entries(input || {}).slice(0, 30);
  for (const [key, val] of entries) {
    if (typeof key === 'string' && key.trim() && typeof val === 'string' && val.trim()) {
      out[key.slice(0, 48)] = val.slice(0, 64);
    }
  }
  return out;
}

function sanitizeYtPresets(input: YouTubeMusicPreset[]): YouTubeMusicPreset[] {
  return (Array.isArray(input) ? input : []).slice(0, 20).map((item) => {
    const out: YouTubeMusicPreset = {
      id: safeId(item.id, 'yt'),
      titleHi: String(item.titleHi || item.titleEn || 'Music').slice(0, 120),
      titleEn: String(item.titleEn || item.titleHi || 'Music').slice(0, 120),
    };
    if (item.subtitleHi) out.subtitleHi = String(item.subtitleHi).slice(0, 160);
    if (item.subtitleEn) out.subtitleEn = String(item.subtitleEn).slice(0, 160);
    if (item.videoId) out.videoId = String(item.videoId).slice(0, 32);
    if (item.playlistId) out.playlistId = String(item.playlistId).slice(0, 128);
    if (item.isCustom) out.isCustom = true;
    if (item.rawUrl) out.rawUrl = String(item.rawUrl).slice(0, 300);
    return out;
  });
}

function sanitizeTarget(item: StudyTarget): StudyTarget {
  const out: StudyTarget = {
    id: safeId(item.id, 'tgt'),
    title: (String(item.title || '').trim() || 'Study Target').slice(0, 240),
    subject: safeSubject(item.subject),
    timeSlot: safeTimeSlot(item.timeSlot),
    durationMinutes: clampDuration(item.durationMinutes, 1, 600, 30),
    completed: Boolean(item.completed),
    createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64),
  };
  if (item.scheduledTime) out.scheduledTime = String(item.scheduledTime).slice(0, 10);
  const pri = safePriority(item.priority);
  if (pri) out.priority = pri;
  if (typeof item.smartOrder === 'number' && Number.isFinite(item.smartOrder)) {
    out.smartOrder = item.smartOrder;
  }
  if (item.completedAt) out.completedAt = String(item.completedAt).slice(0, 64);
  if (item.notes) out.notes = String(item.notes).slice(0, 1000);
  if (item.recurringTemplateId) {
    out.recurringTemplateId = safeId(item.recurringTemplateId, 'tpl');
  }
  return out;
}

function sanitizeAttachments(items?: NoteAttachment[]): NoteAttachment[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.slice(0, 20).map((att) => {
    const out: NoteAttachment = {
      id: safeId(att.id, 'att'),
      name: (String(att.name || '').trim() || 'Attachment').slice(0, 160),
      kind:
        att.kind === 'image' || att.kind === 'pdf' || att.kind === 'text' || att.kind === 'audio'
          ? att.kind
          : 'text',
      mimeType: String(att.mimeType || 'application/octet-stream').slice(0, 80),
      sizeBytes: typeof att.sizeBytes === 'number' && Number.isFinite(att.sizeBytes) ? Math.max(0, Math.round(att.sizeBytes)) : 0,
      createdAt: String(att.createdAt || new Date().toISOString()).slice(0, 64),
    };
    if (att.textContent) out.textContent = String(att.textContent).slice(0, 12000);
    if (typeof att.durationSeconds === 'number' && Number.isFinite(att.durationSeconds)) {
      out.durationSeconds = Math.max(0, Math.round(att.durationSeconds));
    }
    // Keep lightweight compressed thumbnails within Firestore 1MB doc budget
    if (att.previewDataUrl && att.previewDataUrl.length <= 45000) {
      out.previewDataUrl = att.previewDataUrl;
    }
    return out;
  });
}

function sanitizeFlashcards(items: Flashcard[]): Flashcard[] {
  return (Array.isArray(items) ? items : []).slice(0, 100).map((card) => {
    const out: Flashcard = {
      id: safeId(card.id, 'fc'),
      question: (String(card.question || '').trim() || 'Question').slice(0, 800),
      answer: (String(card.answer || '').trim() || 'Answer').slice(0, 2000),
      status:
        card.status === 'learning' || card.status === 'mastered' || card.status === 'unseen'
          ? card.status
          : 'unseen',
      createdAt: String(card.createdAt || new Date().toISOString()).slice(0, 64),
    };
    if (card.hint) out.hint = String(card.hint).slice(0, 400);
    return out;
  });
}

function sanitizeDoubtMessages(items: DoubtMessage[]): DoubtMessage[] {
  return (Array.isArray(items) ? items : []).slice(-60).map((msg) => {
    const out: DoubtMessage = {
      id: safeId(msg.id, 'msg'),
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      text: String(msg.text || '').slice(0, 12000),
      createdAt: String(msg.createdAt || new Date().toISOString()).slice(0, 64),
    };
    if (msg.imageDataUrl && msg.imageDataUrl.length <= 50000) {
      out.imageDataUrl = msg.imageDataUrl;
    }
    return out;
  });
}

// ============================================================================
// Payload Builders (strictly synchronized with firebase-blueprint.json & rules)
// ============================================================================
function buildUserAccountFields(
  uid: string,
  account: CloudUserAccountState,
  googleDisplayName?: string | null
) {
  const resolvedName = (
    account.profile?.name?.trim() ||
    googleDisplayName?.trim() ||
    'Student'
  ).slice(0, 80);
  const resolvedExam = (account.profile?.targetExam?.trim() || '').slice(0, 100);

  const base: Record<string, unknown> = {
    uid,
    name: resolvedName,
    targetExam: resolvedExam,
    language: account.language === 'en' ? ('en' as const) : ('hi' as const),
    theme: account.theme === 'dark' ? ('dark' as const) : ('light' as const),
    remindersEnabled: Boolean(account.remindersEnabled),
    unlockedBadges: sanitizeBadgesMap(account.unlockedBadges),
    savedYtMusicPresets: sanitizeYtPresets(account.savedYtMusicPresets),
  };
  const photo = account.profile?.photoDataUrl?.trim();
  if (photo && photo.length <= 35000 && (photo.startsWith('data:image/') || photo.startsWith('https://'))) {
    base.photoDataUrl = photo;
  }
  const phone = account.profile?.phoneNumber?.trim();
  if (phone) {
    base.phoneNumber = phone.slice(0, 32);
  }
  return base;
}

function buildDailyRecordFields(uid: string, record: DailyStudyRecord) {
  return {
    ownerId: uid,
    date: record.date,
    targets: (record.targets || []).slice(0, 100).map(sanitizeTarget),
  };
}

function buildTemplateFields(uid: string, tpl: RecurringTemplate) {
  const id = safeId(tpl.id, 'tpl');
  const out: Record<string, unknown> = {
    ownerId: uid,
    id,
    title: (String(tpl.title || '').trim() || 'Routine Target').slice(0, 240),
    subject: safeSubject(tpl.subject),
    timeSlot: safeTimeSlot(tpl.timeSlot),
    durationMinutes: clampDuration(tpl.durationMinutes, 1, 600, 30),
    active: Boolean(tpl.active),
  };
  if (tpl.scheduledTime) out.scheduledTime = String(tpl.scheduledTime).slice(0, 10);
  const pri = safePriority(tpl.priority);
  if (pri) out.priority = pri;
  if (tpl.notes) out.notes = String(tpl.notes).slice(0, 1000);
  return { id, fields: out };
}

function buildNoteFields(uid: string, note: StudyNote) {
  const id = safeId(note.id, 'note');
  return {
    id,
    fields: {
      ownerId: uid,
      id,
      title: (String(note.title || '').trim() || 'Untitled Note').slice(0, 240),
      content: String(note.content || '').slice(0, 120000),
      subject: safeSubject(note.subject),
      source: note.source === 'ai' ? 'ai' : 'personal',
      attachments: sanitizeAttachments(note.attachments),
    },
  };
}

function buildDeckFields(uid: string, deck: FlashcardDeck) {
  const noteId = safeId(deck.noteId, 'note');
  return {
    id: noteId,
    fields: {
      ownerId: uid,
      noteId,
      noteTitle: (String(deck.noteTitle || '').trim() || 'Study Note').slice(0, 240),
      subject: safeSubject(deck.subject),
      cards: sanitizeFlashcards(deck.cards),
    },
  };
}

function buildDoubtFields(uid: string, thread: DoubtThread) {
  const id = safeId(thread.id, 'dbt');
  return {
    id,
    fields: {
      ownerId: uid,
      id,
      title: (String(thread.title || '').trim() || 'Doubt').slice(0, 240),
      subject: safeSubject(thread.subject),
      messages: sanitizeDoubtMessages(thread.messages),
    },
  };
}

function buildFocusFields(uid: string, session: FocusSessionLog) {
  const id = safeId(session.id, 'foc');
  const date = DATE_KEY_REGEX.test(session.date) ? session.date : new Date().toISOString().slice(0, 10);
  const out: Record<string, unknown> = {
    ownerId: uid,
    id,
    date,
    title: (String(session.title || '').trim() || 'Focus Session').slice(0, 240),
    durationMinutes: clampDuration(session.durationMinutes, 1, 600, 25),
    strictMode: Boolean(session.strictMode),
    completedAt: String(session.completedAt || new Date().toISOString()).slice(0, 64),
  };
  if (session.subject) out.subject = safeSubject(session.subject);
  return { id, fields: out };
}

function buildBreakFields(uid: string, session: BreakSessionLog) {
  const id = safeId(session.id, 'brk');
  const date = DATE_KEY_REGEX.test(session.date) ? session.date : new Date().toISOString().slice(0, 10);
  return {
    id,
    fields: {
      ownerId: uid,
      id,
      date,
      label: (String(session.label || '').trim() || 'Study Break').slice(0, 200),
      durationMinutes: clampDuration(session.durationMinutes, 1, 300, 5),
      completedAt: String(session.completedAt || new Date().toISOString()).slice(0, 64),
    },
  };
}

// ============================================================================
// Deserializers from Firestore DocumentData -> App TypeScript Models
// ============================================================================
function parseUserAccountDoc(data: DocumentData): CloudUserAccountState {
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const targetExam = typeof data.targetExam === 'string' ? data.targetExam.trim() : '';
  const updatedAt = timestampToIso(data.updatedAt);
  const photoDataUrl =
    typeof data.photoDataUrl === 'string' &&
    data.photoDataUrl.length <= 35000 &&
    (data.photoDataUrl.startsWith('data:image/') || data.photoDataUrl.startsWith('https://'))
      ? data.photoDataUrl
      : undefined;
  const phoneNumber =
    typeof data.phoneNumber === 'string' && data.phoneNumber.trim()
      ? data.phoneNumber.trim().slice(0, 32)
      : undefined;
  const profile: UserProfile | null =
    name && targetExam
      ? {
          name,
          targetExam,
          ...(photoDataUrl ? { photoDataUrl } : {}),
          ...(phoneNumber ? { phoneNumber } : {}),
          updatedAt,
        }
      : null;

  return {
    profile,
    language: data.language === 'en' ? 'en' : 'hi',
    theme: data.theme === 'dark' ? 'dark' : 'light',
    remindersEnabled: Boolean(data.remindersEnabled),
    unlockedBadges:
      data.unlockedBadges && typeof data.unlockedBadges === 'object' && !Array.isArray(data.unlockedBadges)
        ? (data.unlockedBadges as Record<string, string>)
        : {},
    savedYtMusicPresets: Array.isArray(data.savedYtMusicPresets)
      ? (data.savedYtMusicPresets as YouTubeMusicPreset[])
      : [],
  };
}

function parseDailyRecordDoc(docId: string, data: DocumentData): DailyStudyRecord {
  return {
    date: typeof data.date === 'string' && DATE_KEY_REGEX.test(data.date) ? data.date : docId,
    targets: Array.isArray(data.targets) ? (data.targets as StudyTarget[]) : [],
  };
}

function parseTemplateDoc(docId: string, data: DocumentData): RecurringTemplate {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    title: typeof data.title === 'string' ? data.title : 'Routine Target',
    subject: safeSubject(data.subject),
    timeSlot: safeTimeSlot(data.timeSlot),
    scheduledTime: typeof data.scheduledTime === 'string' ? data.scheduledTime : undefined,
    durationMinutes: clampDuration(data.durationMinutes, 1, 600, 30),
    priority: safePriority(data.priority),
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    active: Boolean(data.active),
    createdAt: timestampToIso(data.createdAt),
  };
}

function parseNoteDoc(docId: string, data: DocumentData): StudyNote {
  const atts = Array.isArray(data.attachments) ? (data.attachments as NoteAttachment[]) : [];
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    title: typeof data.title === 'string' ? data.title : 'Untitled Note',
    content: typeof data.content === 'string' ? data.content : '',
    subject: safeSubject(data.subject),
    source: data.source === 'ai' ? 'ai' : 'personal',
    attachments: atts.length > 0 ? atts : undefined,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function parseDeckDoc(docId: string, data: DocumentData): FlashcardDeck {
  return {
    noteId: typeof data.noteId === 'string' ? data.noteId : docId,
    noteTitle: typeof data.noteTitle === 'string' ? data.noteTitle : 'Study Note',
    subject: safeSubject(data.subject),
    cards: Array.isArray(data.cards) ? (data.cards as Flashcard[]) : [],
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function parseDoubtDoc(docId: string, data: DocumentData): DoubtThread {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    title: typeof data.title === 'string' ? data.title : 'Doubt',
    subject: safeSubject(data.subject),
    messages: Array.isArray(data.messages) ? (data.messages as DoubtMessage[]) : [],
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function parseFocusDoc(docId: string, data: DocumentData): FocusSessionLog {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    date: typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10),
    title: typeof data.title === 'string' ? data.title : 'Focus Session',
    subject: data.subject ? safeSubject(data.subject) : undefined,
    durationMinutes: clampDuration(data.durationMinutes, 1, 600, 25),
    strictMode: Boolean(data.strictMode),
    completedAt: typeof data.completedAt === 'string' ? data.completedAt : timestampToIso(data.createdAt),
  };
}

function parseBreakDoc(docId: string, data: DocumentData): BreakSessionLog {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    date: typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10),
    label: typeof data.label === 'string' ? data.label : 'Study Break',
    durationMinutes: clampDuration(data.durationMinutes, 1, 300, 5),
    completedAt: typeof data.completedAt === 'string' ? data.completedAt : timestampToIso(data.createdAt),
  };
}

// ============================================================================
// Targeted Diff-Based Firestore Writers
// ============================================================================
export async function syncUserAccountToCloud(
  uid: string,
  account: CloudUserAccountState,
  tracker: CloudSyncTracker,
  googleDisplayName?: string | null
): Promise<boolean> {
  const fields = buildUserAccountFields(uid, account, googleDisplayName);
  const fp = JSON.stringify(fields);
  if (tracker.userDocExists && tracker.userFingerprint === fp) {
    return false;
  }

  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    if (!tracker.userDocExists) {
      await setDoc(ref, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tracker.userDocExists = true;
    } else {
      const { uid: _omitUid, ...updatable } = fields;
      void _omitUid;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
    tracker.userFingerprint = fp;
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      tracker.userDocExists ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

async function syncSubcollectionDiff(
  uid: string,
  subcollection: string,
  entries: Map<string, Record<string, unknown>>,
  knownIds: Set<string>,
  fingerprints: Map<string, string>,
  immutableKeys: string[]
): Promise<boolean> {
  let didMutate = false;

  // 1. Creates & Updates
  for (const [docId, fields] of entries.entries()) {
    const fp = JSON.stringify(fields);
    if (knownIds.has(docId) && fingerprints.get(docId) === fp) {
      continue;
    }

    const path = `users/${uid}/${subcollection}/${docId}`;
    const ref = doc(db, 'users', uid, subcollection, docId);

    try {
      if (!knownIds.has(docId)) {
        await setDoc(ref, {
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownIds.add(docId);
      } else {
        const updatable: Record<string, unknown> = { updatedAt: serverTimestamp() };
        for (const [k, v] of Object.entries(fields)) {
          if (!immutableKeys.includes(k)) {
            updatable[k] = v;
          }
        }
        await updateDoc(ref, updatable);
      }
      fingerprints.set(docId, fp);
      didMutate = true;
    } catch (error) {
      handleFirestoreError(
        error,
        knownIds.has(docId) ? OperationType.UPDATE : OperationType.CREATE,
        path
      );
    }
  }

  // 2. Deletes
  for (const existingId of Array.from(knownIds)) {
    if (!entries.has(existingId)) {
      const path = `users/${uid}/${subcollection}/${existingId}`;
      const ref = doc(db, 'users', uid, subcollection, existingId);
      try {
        await deleteDoc(ref);
        knownIds.delete(existingId);
        fingerprints.delete(existingId);
        didMutate = true;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }
  }

  return didMutate;
}

export async function syncRecordsToCloud(
  uid: string,
  records: Record<string, DailyStudyRecord>,
  tracker: CloudSyncTracker
): Promise<boolean> {
  const map = new Map<string, Record<string, unknown>>();
  for (const [dateKey, rec] of Object.entries(records)) {
    if (!DATE_KEY_REGEX.test(dateKey)) continue;
    // Skip completely empty days unless already tracked in cloud
    if ((!rec?.targets || rec.targets.length === 0) && !tracker.recordsIds.has(dateKey)) continue;
    map.set(dateKey, buildDailyRecordFields(uid, { date: dateKey, targets: rec?.targets || [] }));
  }
  return syncSubcollectionDiff(
    uid,
    'dailyRecords',
    map,
    tracker.recordsIds,
    tracker.recordsFp,
    ['ownerId', 'date']
  );
}

export async function syncTemplatesToCloud(
  uid: string,
  templates: RecurringTemplate[],
  tracker: CloudSyncTracker
): Promise<boolean> {
  const map = new Map<string, Record<string, unknown>>();
  for (const tpl of templates.slice(0, 100)) {
    const { id, fields } = buildTemplateFields(uid, tpl);
    map.set(id, fields);
  }
  return syncSubcollectionDiff(
    uid,
    'templates',
    map,
    tracker.templatesIds,
    tracker.templatesFp,
    ['ownerId', 'id']
  );
}

export async function syncNotesToCloud(
  uid: string,
  notes: StudyNote[],
  tracker: CloudSyncTracker
): Promise<boolean> {
  const map = new Map<string, Record<string, unknown>>();
  for (const note of notes.slice(0, 200)) {
    const { id, fields } = buildNoteFields(uid, note);
    map.set(id, fields);
  }
  return syncSubcollectionDiff(uid, 'notes', map, tracker.notesIds, tracker.notesFp, [
    'ownerId',
    'id',
  ]);
}

export async function syncFlashcardDecksToCloud(
  uid: string,
  decks: FlashcardDeckMap,
  tracker: CloudSyncTracker
): Promise<boolean> {
  const map = new Map<string, Record<string, unknown>>();
  for (const deck of Object.values(decks).slice(0, 200)) {
    const { id, fields } = buildDeckFields(uid, deck);
    map.set(id, fields);
  }
  return syncSubcollectionDiff(
    uid,
    'flashcardDecks',
    map,
    tracker.decksIds,
    tracker.decksFp,
    ['ownerId', 'noteId']
  );
}

export async function syncDoubtsToCloud(
  uid: string,
  doubts: DoubtThread[],
  tracker: CloudSyncTracker
): Promise<boolean> {
  const map = new Map<string, Record<string, unknown>>();
  for (const thread of doubts.slice(0, 40)) {
    const { id, fields } = buildDoubtFields(uid, thread);
    map.set(id, fields);
  }
  return syncSubcollectionDiff(uid, 'doubts', map, tracker.doubtsIds, tracker.doubtsFp, [
    'ownerId',
    'id',
  ]);
}

export async function syncFocusSessionsToCloud(
  uid: string,
  sessions: FocusSessionLog[],
  tracker: CloudSyncTracker
): Promise<boolean> {
  const map = new Map<string, Record<string, unknown>>();
  for (const item of sessions.slice(0, 250)) {
    const { id, fields } = buildFocusFields(uid, item);
    map.set(id, fields);
  }
  return syncSubcollectionDiff(
    uid,
    'focusSessions',
    map,
    tracker.focusIds,
    tracker.focusFp,
    ['ownerId', 'id']
  );
}

export async function syncBreakSessionsToCloud(
  uid: string,
  sessions: BreakSessionLog[],
  tracker: CloudSyncTracker
): Promise<boolean> {
  const map = new Map<string, Record<string, unknown>>();
  for (const item of sessions.slice(0, 250)) {
    const { id, fields } = buildBreakFields(uid, item);
    map.set(id, fields);
  }
  return syncSubcollectionDiff(
    uid,
    'breakSessions',
    map,
    tracker.breakIds,
    tracker.breakFp,
    ['ownerId', 'id']
  );
}

// ============================================================================
// Initial Bootstrap / Recovery & Real-Time Multi-Device Listeners
// ============================================================================
async function fetchScopedSubcollection(
  uid: string,
  subcollection: string,
  maxDocs: number
): Promise<Array<{ id: string; data: DocumentData }>> {
  const path = `users/${uid}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollection),
      where('ownerId', '==', uid),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function bootstrapUserCloudAccount(
  uid: string,
  googleDisplayName: string | null | undefined,
  localState: FullLocalAppState,
  tracker: CloudSyncTracker
): Promise<{
  restored: boolean;
  state: FullLocalAppState;
}> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const lastUid = getLastCloudUid();
  const canMergeLocal = !lastUid || lastUid === uid;

  if (!userSnap.exists()) {
    // First-time Google sign-in: create parent account doc FIRST (Master Gate), then upload existing local data
    const initialAccount: CloudUserAccountState = {
      profile: localState.profile,
      language: localState.language,
      theme: localState.theme,
      remindersEnabled: localState.remindersEnabled,
      unlockedBadges: canMergeLocal ? localState.unlockedBadges : {},
      savedYtMusicPresets: canMergeLocal ? localState.savedYtMusicPresets : [],
    };
    await syncUserAccountToCloud(uid, initialAccount, tracker, googleDisplayName);

    const nextState: FullLocalAppState = canMergeLocal
      ? localState
      : {
          ...initialAccount,
          records: {},
          templates: [],
          notes: [],
          flashcardDecks: {},
          doubts: [],
          focusSessions: [],
          breakSessions: [],
        };

    if (canMergeLocal) {
      await Promise.all([
        syncRecordsToCloud(uid, nextState.records, tracker),
        syncTemplatesToCloud(uid, nextState.templates, tracker),
        syncNotesToCloud(uid, nextState.notes, tracker),
        syncFlashcardDecksToCloud(uid, nextState.flashcardDecks, tracker),
        syncDoubtsToCloud(uid, nextState.doubts, tracker),
        syncFocusSessionsToCloud(uid, nextState.focusSessions, tracker),
        syncBreakSessionsToCloud(uid, nextState.breakSessions, tracker),
      ]);
    }

    setLastCloudUid(uid);
    return { restored: false, state: nextState };
  }

  // Returning Google user (new device, simultaneous device, or reinstalled app!)
  tracker.userDocExists = true;
  const cloudAccount = parseUserAccountDoc(userSnap.data());
  const mergedBadges = canMergeLocal
    ? { ...localState.unlockedBadges, ...cloudAccount.unlockedBadges }
    : cloudAccount.unlockedBadges;
  const mergedPresets =
    cloudAccount.savedYtMusicPresets.length > 0
      ? cloudAccount.savedYtMusicPresets
      : canMergeLocal
        ? localState.savedYtMusicPresets
        : [];
  const mergedProfile = cloudAccount.profile || (canMergeLocal ? localState.profile : null);

  const effectiveAccount: CloudUserAccountState = {
    profile: mergedProfile,
    language: cloudAccount.language,
    theme: cloudAccount.theme,
    remindersEnabled: cloudAccount.remindersEnabled,
    unlockedBadges: mergedBadges,
    savedYtMusicPresets: mergedPresets,
  };
  tracker.userFingerprint = JSON.stringify(
    buildUserAccountFields(uid, cloudAccount, googleDisplayName)
  );

  // Pull all 7 subcollections in parallel
  const [
    recordDocs,
    templateDocs,
    noteDocs,
    deckDocs,
    doubtDocs,
    focusDocs,
    breakDocs,
  ] = await Promise.all([
    fetchScopedSubcollection(uid, 'dailyRecords', 180),
    fetchScopedSubcollection(uid, 'templates', 100),
    fetchScopedSubcollection(uid, 'notes', 200),
    fetchScopedSubcollection(uid, 'flashcardDecks', 200),
    fetchScopedSubcollection(uid, 'doubts', 40),
    fetchScopedSubcollection(uid, 'focusSessions', 250),
    fetchScopedSubcollection(uid, 'breakSessions', 250),
  ]);

  // Seed tracker + merge with any offline local-only items if same account/guest
  const recordsMap: Record<string, DailyStudyRecord> = {};
  for (const d of recordDocs) {
    const rec = parseDailyRecordDoc(d.id, d.data);
    recordsMap[rec.date] = rec;
    tracker.recordsIds.add(rec.date);
    tracker.recordsFp.set(rec.date, JSON.stringify(buildDailyRecordFields(uid, rec)));
  }
  if (canMergeLocal) {
    for (const [dateKey, localRec] of Object.entries(localState.records)) {
      if (!DATE_KEY_REGEX.test(dateKey) || !localRec?.targets?.length) continue;
      if (!recordsMap[dateKey]) {
        recordsMap[dateKey] = localRec;
      }
    }
  }

  const templatesById = new Map<string, RecurringTemplate>();
  for (const d of templateDocs) {
    const tpl = parseTemplateDoc(d.id, d.data);
    templatesById.set(tpl.id, tpl);
    const built = buildTemplateFields(uid, tpl);
    tracker.templatesIds.add(built.id);
    tracker.templatesFp.set(built.id, JSON.stringify(built.fields));
  }
  if (canMergeLocal) {
    for (const localTpl of localState.templates) {
      if (!templatesById.has(localTpl.id)) templatesById.set(localTpl.id, localTpl);
    }
  }
  const templates = Array.from(templatesById.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  const notesById = new Map<string, StudyNote>();
  for (const d of noteDocs) {
    const note = parseNoteDoc(d.id, d.data);
    notesById.set(note.id, note);
    const built = buildNoteFields(uid, note);
    tracker.notesIds.add(built.id);
    tracker.notesFp.set(built.id, JSON.stringify(built.fields));
  }
  if (canMergeLocal) {
    for (const localNote of localState.notes) {
      if (!notesById.has(localNote.id)) notesById.set(localNote.id, localNote);
    }
  }
  const notes = Array.from(notesById.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

  const flashcardDecks: FlashcardDeckMap = {};
  for (const d of deckDocs) {
    const deck = parseDeckDoc(d.id, d.data);
    flashcardDecks[deck.noteId] = deck;
    const built = buildDeckFields(uid, deck);
    tracker.decksIds.add(built.id);
    tracker.decksFp.set(built.id, JSON.stringify(built.fields));
  }
  if (canMergeLocal) {
    for (const [noteId, localDeck] of Object.entries(localState.flashcardDecks)) {
      if (!flashcardDecks[noteId]) flashcardDecks[noteId] = localDeck;
    }
  }

  const doubtsById = new Map<string, DoubtThread>();
  for (const d of doubtDocs) {
    const thread = parseDoubtDoc(d.id, d.data);
    doubtsById.set(thread.id, thread);
    const built = buildDoubtFields(uid, thread);
    tracker.doubtsIds.add(built.id);
    tracker.doubtsFp.set(built.id, JSON.stringify(built.fields));
  }
  if (canMergeLocal) {
    for (const localThread of localState.doubts) {
      if (!doubtsById.has(localThread.id)) doubtsById.set(localThread.id, localThread);
    }
  }
  const doubts = Array.from(doubtsById.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

  const focusById = new Map<string, FocusSessionLog>();
  for (const d of focusDocs) {
    const item = parseFocusDoc(d.id, d.data);
    focusById.set(item.id, item);
    const built = buildFocusFields(uid, item);
    tracker.focusIds.add(built.id);
    tracker.focusFp.set(built.id, JSON.stringify(built.fields));
  }
  if (canMergeLocal) {
    for (const localItem of localState.focusSessions) {
      if (!focusById.has(localItem.id)) focusById.set(localItem.id, localItem);
    }
  }
  const focusSessions = Array.from(focusById.values()).sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt)
  );

  const breakById = new Map<string, BreakSessionLog>();
  for (const d of breakDocs) {
    const item = parseBreakDoc(d.id, d.data);
    breakById.set(item.id, item);
    const built = buildBreakFields(uid, item);
    tracker.breakIds.add(built.id);
    tracker.breakFp.set(built.id, JSON.stringify(built.fields));
  }
  if (canMergeLocal) {
    for (const localItem of localState.breakSessions) {
      if (!breakById.has(localItem.id)) breakById.set(localItem.id, localItem);
    }
  }
  const breakSessions = Array.from(breakById.values()).sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt)
  );

  const mergedState: FullLocalAppState = {
    ...effectiveAccount,
    records: recordsMap,
    templates,
    notes,
    flashcardDecks,
    doubts,
    focusSessions,
    breakSessions,
  };

  // Push any local-only merged additions back to cloud cleanly
  if (canMergeLocal) {
    await Promise.all([
      syncUserAccountToCloud(uid, effectiveAccount, tracker, googleDisplayName),
      syncRecordsToCloud(uid, mergedState.records, tracker),
      syncTemplatesToCloud(uid, mergedState.templates, tracker),
      syncNotesToCloud(uid, mergedState.notes, tracker),
      syncFlashcardDecksToCloud(uid, mergedState.flashcardDecks, tracker),
      syncDoubtsToCloud(uid, mergedState.doubts, tracker),
      syncFocusSessionsToCloud(uid, mergedState.focusSessions, tracker),
      syncBreakSessionsToCloud(uid, mergedState.breakSessions, tracker),
    ]);
  }

  setLastCloudUid(uid);
  return { restored: true, state: mergedState };
}

export interface CloudRealtimeHandlers {
  onAccountUpdate: (account: CloudUserAccountState) => void;
  onRecordsUpdate: (records: Record<string, DailyStudyRecord>) => void;
  onTemplatesUpdate: (templates: RecurringTemplate[]) => void;
  onNotesUpdate: (notes: StudyNote[]) => void;
  onDecksUpdate: (decks: FlashcardDeckMap) => void;
  onDoubtsUpdate: (doubts: DoubtThread[]) => void;
  onFocusUpdate: (sessions: FocusSessionLog[]) => void;
  onBreakUpdate: (sessions: BreakSessionLog[]) => void;
  onSyncActivity: () => void;
}

export function subscribeUserCloudRealtime(
  uid: string,
  googleDisplayName: string | null | undefined,
  tracker: CloudSyncTracker,
  handlers: CloudRealtimeHandlers
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  // 1. User Account & Preferences listener
  const userPath = `users/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists() || snap.metadata.hasPendingWrites) return;
        const account = parseUserAccountDoc(snap.data());
        const fp = JSON.stringify(buildUserAccountFields(uid, account, googleDisplayName));
        if (tracker.userFingerprint === fp) return;
        tracker.userDocExists = true;
        tracker.userFingerprint = fp;
        handlers.onAccountUpdate(account);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.GET, userPath)
    )
  );

  // 2. Daily Study Records listener
  const recordsPath = `users/${uid}/dailyRecords`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'dailyRecords'), where('ownerId', '==', uid), limit(180)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const nextMap: Record<string, DailyStudyRecord> = {};
        const nextIds = new Set<string>();
        const nextFp = new Map<string, string>();
        let changed = snap.docs.length !== tracker.recordsIds.size;

        for (const d of snap.docs) {
          const rec = parseDailyRecordDoc(d.id, d.data());
          nextMap[rec.date] = rec;
          const fp = JSON.stringify(buildDailyRecordFields(uid, rec));
          nextIds.add(rec.date);
          nextFp.set(rec.date, fp);
          if (tracker.recordsFp.get(rec.date) !== fp) changed = true;
        }
        if (!changed) return;
        tracker.recordsIds = nextIds;
        tracker.recordsFp = nextFp;
        handlers.onRecordsUpdate(nextMap);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, recordsPath)
    )
  );

  // 3. Recurring Templates listener
  const templatesPath = `users/${uid}/templates`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'templates'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const list: RecurringTemplate[] = [];
        const nextIds = new Set<string>();
        const nextFp = new Map<string, string>();
        let changed = snap.docs.length !== tracker.templatesIds.size;

        for (const d of snap.docs) {
          const tpl = parseTemplateDoc(d.id, d.data());
          list.push(tpl);
          const built = buildTemplateFields(uid, tpl);
          const fp = JSON.stringify(built.fields);
          nextIds.add(built.id);
          nextFp.set(built.id, fp);
          if (tracker.templatesFp.get(built.id) !== fp) changed = true;
        }
        if (!changed) return;
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        tracker.templatesIds = nextIds;
        tracker.templatesFp = nextFp;
        handlers.onTemplatesUpdate(list);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, templatesPath)
    )
  );

  // 4. Study Notes listener
  const notesPath = `users/${uid}/notes`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'notes'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const list: StudyNote[] = [];
        const nextIds = new Set<string>();
        const nextFp = new Map<string, string>();
        let changed = snap.docs.length !== tracker.notesIds.size;

        for (const d of snap.docs) {
          const note = parseNoteDoc(d.id, d.data());
          list.push(note);
          const built = buildNoteFields(uid, note);
          const fp = JSON.stringify(built.fields);
          nextIds.add(built.id);
          nextFp.set(built.id, fp);
          if (tracker.notesFp.get(built.id) !== fp) changed = true;
        }
        if (!changed) return;
        list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        tracker.notesIds = nextIds;
        tracker.notesFp = nextFp;
        handlers.onNotesUpdate(list);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, notesPath)
    )
  );

  // 5. Flashcard Decks listener
  const decksPath = `users/${uid}/flashcardDecks`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'flashcardDecks'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const map: FlashcardDeckMap = {};
        const nextIds = new Set<string>();
        const nextFp = new Map<string, string>();
        let changed = snap.docs.length !== tracker.decksIds.size;

        for (const d of snap.docs) {
          const deck = parseDeckDoc(d.id, d.data());
          map[deck.noteId] = deck;
          const built = buildDeckFields(uid, deck);
          const fp = JSON.stringify(built.fields);
          nextIds.add(built.id);
          nextFp.set(built.id, fp);
          if (tracker.decksFp.get(built.id) !== fp) changed = true;
        }
        if (!changed) return;
        tracker.decksIds = nextIds;
        tracker.decksFp = nextFp;
        handlers.onDecksUpdate(map);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, decksPath)
    )
  );

  // 6. AI Doubt Threads listener
  const doubtsPath = `users/${uid}/doubts`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'doubts'), where('ownerId', '==', uid), limit(40)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const list: DoubtThread[] = [];
        const nextIds = new Set<string>();
        const nextFp = new Map<string, string>();
        let changed = snap.docs.length !== tracker.doubtsIds.size;

        for (const d of snap.docs) {
          const thread = parseDoubtDoc(d.id, d.data());
          list.push(thread);
          const built = buildDoubtFields(uid, thread);
          const fp = JSON.stringify(built.fields);
          nextIds.add(built.id);
          nextFp.set(built.id, fp);
          if (tracker.doubtsFp.get(built.id) !== fp) changed = true;
        }
        if (!changed) return;
        list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        tracker.doubtsIds = nextIds;
        tracker.doubtsFp = nextFp;
        handlers.onDoubtsUpdate(list);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, doubtsPath)
    )
  );

  // 7. Focus Sessions listener
  const focusPath = `users/${uid}/focusSessions`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'focusSessions'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const list: FocusSessionLog[] = [];
        const nextIds = new Set<string>();
        const nextFp = new Map<string, string>();
        let changed = snap.docs.length !== tracker.focusIds.size;

        for (const d of snap.docs) {
          const item = parseFocusDoc(d.id, d.data());
          list.push(item);
          const built = buildFocusFields(uid, item);
          const fp = JSON.stringify(built.fields);
          nextIds.add(built.id);
          nextFp.set(built.id, fp);
          if (tracker.focusFp.get(built.id) !== fp) changed = true;
        }
        if (!changed) return;
        list.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
        tracker.focusIds = nextIds;
        tracker.focusFp = nextFp;
        handlers.onFocusUpdate(list);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, focusPath)
    )
  );

  // 8. Break Sessions listener
  const breakPath = `users/${uid}/breakSessions`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'breakSessions'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const list: BreakSessionLog[] = [];
        const nextIds = new Set<string>();
        const nextFp = new Map<string, string>();
        let changed = snap.docs.length !== tracker.breakIds.size;

        for (const d of snap.docs) {
          const item = parseBreakDoc(d.id, d.data());
          list.push(item);
          const built = buildBreakFields(uid, item);
          const fp = JSON.stringify(built.fields);
          nextIds.add(built.id);
          nextFp.set(built.id, fp);
          if (tracker.breakFp.get(built.id) !== fp) changed = true;
        }
        if (!changed) return;
        list.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
        tracker.breakIds = nextIds;
        tracker.breakFp = nextFp;
        handlers.onBreakUpdate(list);
        handlers.onSyncActivity();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, breakPath)
    )
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}
