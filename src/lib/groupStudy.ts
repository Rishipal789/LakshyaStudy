import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { DailyStudyRecord, FocusSessionLog, Language, SubjectId } from '../types';
import { getLocalDateKey, offsetDateKey, parseDateKey } from './studyStorage';

export const LIVE_HEARTBEAT_INTERVAL_MS = 60_000;
export const LIVE_STALE_THRESHOLD_MS = 3 * 60_000;

const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_REGEX = /^[A-Z0-9]{6}$/;

export type GroupVisibility = 'public' | 'private';
export type GroupRole = 'owner' | 'member';
export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly';
export type GroupMessageKind = 'chat' | 'checkin' | 'cheer';

export interface JoinedGroupRef {
  groupId: string;
  name: string;
  examFocus: string;
  inviteCode: string;
  visibility: GroupVisibility;
  role: GroupRole;
  joinedAt: string;
}

export interface StudyGroup {
  id: string;
  name: string;
  description: string;
  examFocus: string;
  inviteCode: string;
  visibility: GroupVisibility;
  ownerId: string;
  ownerName: string;
  dailyGoalMinutes: number;
  memberCount: number;
}

export interface StudyGroupCodeLookup {
  inviteCode: string;
  groupId: string;
  name: string;
  examFocus: string;
  visibility: GroupVisibility;
  ownerId: string;
}

export interface StudyGroupMember {
  groupId: string;
  uid: string;
  displayName: string;
  targetExam: string;
  role: GroupRole;
  joinCode: string;
  isStudying: boolean;
  currentSubject: string;
  currentTask: string;
  sessionStartedAtMs: number;
  lastHeartbeatMs: number;
  todayKey: string;
  todayMinutes: number;
  weekKey: string;
  weekMinutes: number;
  monthKey: string;
  monthMinutes: number;
  currentStreak: number;
  dailyHistory: Record<string, number>;
}

export interface StudyGroupMessage {
  id: string;
  groupId: string;
  senderUid: string;
  senderName: string;
  text: string;
  kind: GroupMessageKind;
  createdAtMs: number;
}

export interface ComputedStudyTotals {
  todayKey: string;
  weekKey: string;
  monthKey: string;
  todayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  dailyHistory: Record<string, number>;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function safeStr(value: string | undefined | null, maxLen: number): string {
  return String(value ?? '')
    .trim()
    .slice(0, maxLen);
}

/** Returns YYYY-MM-DD of Monday for the week containing dateKey */
export function getWeekStartKey(dateKey: string = getLocalDateKey()): string {
  const dt = parseDateKey(dateKey);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return getLocalDateKey(dt);
}

export function getMonthKey(dateKey: string = getLocalDateKey()): string {
  return dateKey.slice(0, 7);
}

export function normalizeInviteCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidInviteCodeFormat(code: string): boolean {
  return INVITE_CODE_REGEX.test(code);
}

export function generateInviteCode(): string {
  let code = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      code += INVITE_CODE_ALPHABET[bytes[i] % INVITE_CODE_ALPHABET.length];
    }
    return code;
  }
  for (let i = 0; i < 6; i++) {
    code += INVITE_CODE_ALPHABET[Math.floor(Math.random() * INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

export function generateSafeDocId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 120);
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`.slice(0, 120);
}

export function formatStudyDuration(minutes: number, lang: Language): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (lang === 'hi') {
    if (h === 0) return `${m} मि`;
    if (m === 0) return `${h} घं`;
    return `${h} घं ${m} मि`;
  }
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatLiveClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function isMemberActivelyStudying(member: StudyGroupMember, nowMs: number): boolean {
  return (
    member.isStudying &&
    member.sessionStartedAtMs > 0 &&
    nowMs - member.lastHeartbeatMs < LIVE_STALE_THRESHOLD_MS
  );
}

export function getMemberLiveElapsedSeconds(member: StudyGroupMember, nowMs: number): number {
  if (!isMemberActivelyStudying(member, nowMs)) return 0;
  return Math.max(0, Math.floor((nowMs - member.sessionStartedAtMs) / 1000));
}

export function getMemberPeriodMinutes(
  member: StudyGroupMember,
  period: LeaderboardPeriod,
  todayKey: string,
  weekKey: string,
  monthKey: string,
  nowMs: number
): number {
  const liveBonusMins = isMemberActivelyStudying(member, nowMs)
    ? Math.floor(getMemberLiveElapsedSeconds(member, nowMs) / 60)
    : 0;

  if (period === 'daily') {
    const base = member.todayKey === todayKey ? member.todayMinutes : 0;
    return clampInt(base + liveBonusMins, 0, 1440);
  }
  if (period === 'weekly') {
    const base = member.weekKey === weekKey ? member.weekMinutes : 0;
    return clampInt(base + liveBonusMins, 0, 10080);
  }
  const base = member.monthKey === monthKey ? member.monthMinutes : 0;
  return clampInt(base + liveBonusMins, 0, 44640);
}

/**
 * Computes accurate Daily, Current Week (Mon-Sun), Current Month study minutes
 * and a bounded 35-day dailyHistory map directly from real user records + focus/class logs.
 */
export function computeStudyTotals(
  records: Record<string, DailyStudyRecord>,
  focusSessions: FocusSessionLog[],
  todayKey: string = getLocalDateKey()
): ComputedStudyTotals {
  const weekKey = getWeekStartKey(todayKey);
  const monthKey = getMonthKey(todayKey);

  const byDate: Record<string, number> = {};

  for (const [dateKey, rec] of Object.entries(records || {})) {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey)) continue;
    let sum = 0;
    for (const target of rec?.targets || []) {
      if (target.completed) {
        sum += Math.max(0, Math.round(target.durationMinutes || 0));
      }
    }
    if (sum > 0) {
      byDate[dateKey] = (byDate[dateKey] || 0) + sum;
    }
  }

  for (const session of focusSessions || []) {
    if (!session?.date || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(session.date)) continue;
    const mins = Math.max(0, Math.round(session.durationMinutes || 0));
    if (mins > 0) {
      byDate[session.date] = (byDate[session.date] || 0) + mins;
    }
  }

  let weekMinutes = 0;
  let monthMinutes = 0;
  for (const [dateKey, mins] of Object.entries(byDate)) {
    if (dateKey <= todayKey && dateKey >= weekKey) {
      weekMinutes += mins;
    }
    if (getMonthKey(dateKey) === monthKey && dateKey <= todayKey) {
      monthMinutes += mins;
    }
  }

  // Keep only the last 35 days to strictly satisfy Firestore blueprint bound (<= 35 keys)
  const oldestAllowed = offsetDateKey(todayKey, -34);
  const dailyHistory: Record<string, number> = {};
  const sortedKeys = Object.keys(byDate)
    .filter((k) => k >= oldestAllowed && k <= todayKey && byDate[k] > 0)
    .sort()
    .slice(-35);
  for (const k of sortedKeys) {
    dailyHistory[k] = clampInt(byDate[k], 0, 1440);
  }

  return {
    todayKey,
    weekKey,
    monthKey,
    todayMinutes: clampInt(byDate[todayKey] || 0, 0, 1440),
    weekMinutes: clampInt(weekMinutes, 0, 10080),
    monthMinutes: clampInt(monthMinutes, 0, 44640),
    dailyHistory,
  };
}

function getAvatarHueSeed(uid: string): number {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return hash % 8;
}

const AVATAR_GRADIENTS = [
  'from-blue-600 to-indigo-600',
  'from-emerald-600 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-violet-600 to-purple-600',
  'from-rose-600 to-pink-600',
  'from-cyan-600 to-sky-600',
  'from-fuchsia-600 to-rose-600',
  'from-indigo-600 to-sky-600',
];

export function getMemberAvatarGradient(uid: string): string {
  return AVATAR_GRADIENTS[getAvatarHueSeed(uid)];
}

export function getMemberInitials(name: string): string {
  const parts = String(name || 'S')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function mapGroupDoc(data: Record<string, unknown>, id: string): StudyGroup {
  return {
    id: String(data.id || id),
    name: String(data.name || ''),
    description: String(data.description || ''),
    examFocus: String(data.examFocus || ''),
    inviteCode: String(data.inviteCode || ''),
    visibility: data.visibility === 'private' ? 'private' : 'public',
    ownerId: String(data.ownerId || ''),
    ownerName: String(data.ownerName || ''),
    dailyGoalMinutes: Number(data.dailyGoalMinutes) || 180,
    memberCount: Number(data.memberCount) || 1,
  };
}

function mapMemberDoc(data: Record<string, unknown>, uid: string): StudyGroupMember {
  const rawHistory = (data.dailyHistory && typeof data.dailyHistory === 'object'
    ? data.dailyHistory
    : {}) as Record<string, unknown>;
  const dailyHistory: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawHistory)) {
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v)) {
      dailyHistory[k] = clampInt(v, 0, 1440);
    }
  }
  return {
    groupId: String(data.groupId || ''),
    uid: String(data.uid || uid),
    displayName: String(data.displayName || 'Student'),
    targetExam: String(data.targetExam || ''),
    role: data.role === 'owner' ? 'owner' : 'member',
    joinCode: String(data.joinCode || ''),
    isStudying: Boolean(data.isStudying),
    currentSubject: String(data.currentSubject || ''),
    currentTask: String(data.currentTask || ''),
    sessionStartedAtMs: Number(data.sessionStartedAtMs) || 0,
    lastHeartbeatMs: Number(data.lastHeartbeatMs) || 0,
    todayKey: String(data.todayKey || ''),
    todayMinutes: Number(data.todayMinutes) || 0,
    weekKey: String(data.weekKey || ''),
    weekMinutes: Number(data.weekMinutes) || 0,
    monthKey: String(data.monthKey || ''),
    monthMinutes: Number(data.monthMinutes) || 0,
    currentStreak: Number(data.currentStreak) || 0,
    dailyHistory,
  };
}

function mapJoinedRefDoc(data: Record<string, unknown>, groupId: string): JoinedGroupRef {
  return {
    groupId: String(data.groupId || groupId),
    name: String(data.name || ''),
    examFocus: String(data.examFocus || ''),
    inviteCode: String(data.inviteCode || ''),
    visibility: data.visibility === 'private' ? 'private' : 'public',
    role: data.role === 'owner' ? 'owner' : 'member',
    joinedAt: String(data.joinedAt || ''),
  };
}

function buildMemberPayload(params: {
  groupId: string;
  uid: string;
  displayName: string;
  targetExam: string;
  role: GroupRole;
  joinCode: string;
  totals: ComputedStudyTotals;
  currentStreak: number;
  isStudying: boolean;
  currentSubject: string;
  currentTask: string;
  sessionStartedAtMs: number;
  lastHeartbeatMs: number;
}) {
  return {
    groupId: params.groupId,
    uid: params.uid,
    displayName: safeStr(params.displayName, 60) || 'Student',
    targetExam: safeStr(params.targetExam, 60),
    role: params.role,
    joinCode: params.joinCode,
    isStudying: params.isStudying,
    currentSubject: safeStr(params.currentSubject, 40),
    currentTask: safeStr(params.currentTask, 100),
    sessionStartedAtMs: clampInt(params.sessionStartedAtMs, 0, 9999999999999),
    lastHeartbeatMs: clampInt(params.lastHeartbeatMs, 0, 9999999999999),
    todayKey: params.totals.todayKey,
    todayMinutes: clampInt(params.totals.todayMinutes, 0, 1440),
    weekKey: params.totals.weekKey,
    weekMinutes: clampInt(params.totals.weekMinutes, 0, 10080),
    monthKey: params.totals.monthKey,
    monthMinutes: clampInt(params.totals.monthMinutes, 0, 44640),
    currentStreak: clampInt(params.currentStreak, 0, 3650),
    dailyHistory: params.totals.dailyHistory,
  };
}

/** Subscribes to the user's joined groups index */
export function subscribeJoinedGroups(
  uid: string,
  onChange: (groups: JoinedGroupRef[]) => void
): Unsubscribe {
  const path = `users/${uid}/joinedGroups`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapJoinedRefDoc(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
      onChange(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/** Fetches discoverable public study groups (one-time read, quota efficient) */
export async function listPublicStudyGroups(): Promise<StudyGroup[]> {
  const path = 'studyGroups';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapGroupDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.memberCount - a.memberCount);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Creates a new study group atomically with invite code index, owner member doc, and joinedGroups ref */
export async function createStudyGroup(params: {
  uid: string;
  displayName: string;
  targetExam: string;
  name: string;
  description: string;
  examFocus: string;
  visibility: GroupVisibility;
  dailyGoalMinutes: number;
  totals: ComputedStudyTotals;
  currentStreak: number;
}): Promise<StudyGroup> {
  const groupId = generateSafeDocId('grp');
  const inviteCode = generateInviteCode();
  const cleanName = safeStr(params.name, 80);
  const cleanDesc = safeStr(params.description, 240);
  const cleanExamFocus = safeStr(params.examFocus || params.targetExam || 'SSC CGL', 60);
  const cleanOwnerName = safeStr(params.displayName, 60) || 'Student';
  const safeGoal = clampInt(params.dailyGoalMinutes, 15, 720);
  const nowIso = new Date().toISOString();

  // Retry once if invite code somehow collides
  let finalCode = inviteCode;
  try {
    const existingCode = await getDoc(doc(db, 'studyGroupCodes', finalCode));
    if (existingCode.exists()) {
      finalCode = generateInviteCode();
    }
  } catch {
    // proceed to batch create
  }

  const batch = writeBatch(db);
  const groupRef = doc(db, 'studyGroups', groupId);
  const codeRef = doc(db, 'studyGroupCodes', finalCode);
  const memberRef = doc(db, 'studyGroups', groupId, 'members', params.uid);
  const joinedRef = doc(db, 'users', params.uid, 'joinedGroups', groupId);

  batch.set(groupRef, {
    id: groupId,
    name: cleanName,
    description: cleanDesc,
    examFocus: cleanExamFocus,
    inviteCode: finalCode,
    visibility: params.visibility,
    ownerId: params.uid,
    ownerName: cleanOwnerName,
    dailyGoalMinutes: safeGoal,
    memberCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(codeRef, {
    inviteCode: finalCode,
    groupId,
    name: cleanName,
    examFocus: cleanExamFocus,
    visibility: params.visibility,
    ownerId: params.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    ...buildMemberPayload({
      groupId,
      uid: params.uid,
      displayName: cleanOwnerName,
      targetExam: params.targetExam,
      role: 'owner',
      joinCode: finalCode,
      totals: params.totals,
      currentStreak: params.currentStreak,
      isStudying: false,
      currentSubject: '',
      currentTask: '',
      sessionStartedAtMs: 0,
      lastHeartbeatMs: Date.now(),
    }),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(joinedRef, {
    ownerId: params.uid,
    groupId,
    name: cleanName,
    examFocus: cleanExamFocus,
    inviteCode: finalCode,
    visibility: params.visibility,
    role: 'owner',
    joinedAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `studyGroups/${groupId}`);
  }

  return {
    id: groupId,
    name: cleanName,
    description: cleanDesc,
    examFocus: cleanExamFocus,
    inviteCode: finalCode,
    visibility: params.visibility,
    ownerId: params.uid,
    ownerName: cleanOwnerName,
    dailyGoalMinutes: safeGoal,
    memberCount: 1,
  };
}

/** Look up a group by exact 6-character invite code */
export async function lookupGroupByInviteCode(
  rawCode: string
): Promise<StudyGroupCodeLookup | null> {
  const code = normalizeInviteCode(rawCode);
  if (!isValidInviteCodeFormat(code)) return null;
  const path = `studyGroupCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'studyGroupCodes', code));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      inviteCode: String(d.inviteCode || code),
      groupId: String(d.groupId || ''),
      name: String(d.name || ''),
      examFocus: String(d.examFocus || ''),
      visibility: d.visibility === 'private' ? 'private' : 'public',
      ownerId: String(d.ownerId || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Atomically joins a group (public or invite-code verified private) */
export async function joinStudyGroup(params: {
  uid: string;
  displayName: string;
  targetExam: string;
  groupId: string;
  inviteCode: string;
  name: string;
  examFocus: string;
  visibility: GroupVisibility;
  totals: ComputedStudyTotals;
  currentStreak: number;
}): Promise<void> {
  const cleanCode = normalizeInviteCode(params.inviteCode);
  const memberRef = doc(db, 'studyGroups', params.groupId, 'members', params.uid);
  const joinedRef = doc(db, 'users', params.uid, 'joinedGroups', params.groupId);
  const groupRef = doc(db, 'studyGroups', params.groupId);

  // If already a member, just make sure local joinedGroups index exists
  try {
    const existingMember = await getDoc(memberRef);
    if (existingMember.exists()) {
      const existingJoined = await getDoc(joinedRef);
      if (!existingJoined.exists()) {
        await setDoc(joinedRef, {
          ownerId: params.uid,
          groupId: params.groupId,
          name: safeStr(params.name, 80) || 'Study Group',
          examFocus: safeStr(params.examFocus, 60),
          inviteCode: cleanCode,
          visibility: params.visibility,
          role: existingMember.data()?.role === 'owner' ? 'owner' : 'member',
          joinedAt: new Date().toISOString(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }
  } catch {
    // User is not yet a member of a private group — reading member doc before joining returns permission-denied; proceed to atomic join!
  }

  const batch = writeBatch(db);
  batch.set(memberRef, {
    ...buildMemberPayload({
      groupId: params.groupId,
      uid: params.uid,
      displayName: params.displayName,
      targetExam: params.targetExam,
      role: 'member',
      joinCode: cleanCode,
      totals: params.totals,
      currentStreak: params.currentStreak,
      isStudying: false,
      currentSubject: '',
      currentTask: '',
      sessionStartedAtMs: 0,
      lastHeartbeatMs: Date.now(),
    }),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(groupRef, {
    memberCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  batch.set(joinedRef, {
    ownerId: params.uid,
    groupId: params.groupId,
    name: safeStr(params.name, 80) || 'Study Group',
    examFocus: safeStr(params.examFocus, 60),
    inviteCode: cleanCode,
    visibility: params.visibility,
    role: 'member',
    joinedAt: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `studyGroups/${params.groupId}/members/${params.uid}`);
  }
}

/** Leaves a study group (non-owner) or deletes group (owner when solo / explicit delete) */
export async function leaveStudyGroup(params: {
  uid: string;
  groupId: string;
}): Promise<void> {
  const memberRef = doc(db, 'studyGroups', params.groupId, 'members', params.uid);
  const groupRef = doc(db, 'studyGroups', params.groupId);
  const joinedRef = doc(db, 'users', params.uid, 'joinedGroups', params.groupId);

  const batch = writeBatch(db);
  batch.delete(memberRef);
  batch.update(groupRef, {
    memberCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  batch.delete(joinedRef);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `studyGroups/${params.groupId}`);
  }
}

/** Deletes a group owned by the current user */
export async function deleteOwnedStudyGroup(params: {
  uid: string;
  groupId: string;
  inviteCode: string;
}): Promise<void> {
  const groupRef = doc(db, 'studyGroups', params.groupId);
  const codeRef = doc(db, 'studyGroupCodes', normalizeInviteCode(params.inviteCode));
  const memberRef = doc(db, 'studyGroups', params.groupId, 'members', params.uid);
  const joinedRef = doc(db, 'users', params.uid, 'joinedGroups', params.groupId);

  try {
    const batch = writeBatch(db);
    batch.delete(memberRef);
    batch.delete(joinedRef);
    batch.delete(codeRef);
    batch.delete(groupRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `studyGroups/${params.groupId}`);
  }
}

/** Removes a stale joinedGroup reference (e.g. if the owner deleted the group) */
export async function removeJoinedGroupRef(uid: string, groupId: string): Promise<void> {
  const path = `users/${uid}/joinedGroups/${groupId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'joinedGroups', groupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Updates group metadata (owner only) */
export async function updateStudyGroupSettings(params: {
  uid: string;
  groupId: string;
  inviteCode: string;
  name: string;
  description: string;
  examFocus: string;
  visibility: GroupVisibility;
  dailyGoalMinutes: number;
  ownerName: string;
}): Promise<void> {
  const cleanName = safeStr(params.name, 80);
  const cleanDesc = safeStr(params.description, 240);
  const cleanExamFocus = safeStr(params.examFocus, 60);
  const safeGoal = clampInt(params.dailyGoalMinutes, 15, 720);

  const batch = writeBatch(db);
  batch.update(doc(db, 'studyGroups', params.groupId), {
    name: cleanName,
    description: cleanDesc,
    examFocus: cleanExamFocus,
    visibility: params.visibility,
    dailyGoalMinutes: safeGoal,
    ownerName: safeStr(params.ownerName, 60) || 'Student',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'studyGroupCodes', normalizeInviteCode(params.inviteCode)), {
    name: cleanName,
    examFocus: cleanExamFocus,
    visibility: params.visibility,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.uid, 'joinedGroups', params.groupId), {
    name: cleanName,
    examFocus: cleanExamFocus,
    visibility: params.visibility,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studyGroups/${params.groupId}`);
  }
}

/** Subscribes live to a single group document */
export function subscribeStudyGroup(
  groupId: string,
  onChange: (group: StudyGroup | null) => void
): Unsubscribe {
  const path = `studyGroups/${groupId}`;
  return onSnapshot(
    doc(db, 'studyGroups', groupId),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(mapGroupDoc(snap.data() as Record<string, unknown>, snap.id));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

/** Subscribes live to all members & leaderboard stats in a group */
export function subscribeGroupMembers(
  groupId: string,
  onChange: (members: StudyGroupMember[]) => void
): Unsubscribe {
  const path = `studyGroups/${groupId}/members`;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const members = snap.docs.map((d) =>
        mapMemberDoc(d.data() as Record<string, unknown>, d.id)
      );
      onChange(members);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/** Subscribes live to recent messages in a group */
export function subscribeGroupMessages(
  groupId: string,
  onChange: (messages: StudyGroupMessage[]) => void
): Unsubscribe {
  const path = `studyGroups/${groupId}/messages`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: StudyGroupMessage[] = snap.docs
        .map((d): StudyGroupMessage => {
          const data = d.data() as Record<string, unknown>;
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          const kind: GroupMessageKind =
            data.kind === 'checkin'
              ? 'checkin'
              : data.kind === 'cheer'
                ? 'cheer'
                : 'chat';
          return {
            id: String(data.id || d.id),
            groupId: String(data.groupId || groupId),
            senderUid: String(data.senderUid || ''),
            senderName: String(data.senderName || 'Student'),
            text: String(data.text || ''),
            kind,
            createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        })
        .reverse();
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/** Sends a chat, check-in, or quick cheer message to the group */
export async function sendGroupMessage(params: {
  groupId: string;
  senderUid: string;
  senderName: string;
  text: string;
  kind: GroupMessageKind;
}): Promise<void> {
  const cleanText = safeStr(params.text, 500);
  if (!cleanText) return;
  const id = generateSafeDocId('msg');
  const path = `studyGroups/${params.groupId}/messages/${id}`;
  try {
    await setDoc(doc(db, 'studyGroups', params.groupId, 'messages', id), {
      groupId: params.groupId,
      id,
      senderUid: params.senderUid,
      senderName: safeStr(params.senderName, 60) || 'Student',
      text: cleanText,
      kind: params.kind,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Deletes a message (sender or group owner) */
export async function deleteGroupMessage(groupId: string, messageId: string): Promise<void> {
  const path = `studyGroups/${groupId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'studyGroups', groupId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Updates the current user's live presence and/or daily/weekly/monthly study totals in a group */
export async function updateMemberLivePresence(params: {
  groupId: string;
  uid: string;
  displayName: string;
  targetExam: string;
  totals: ComputedStudyTotals;
  currentStreak: number;
  isStudying: boolean;
  currentSubject: SubjectId | string;
  currentTask: string;
  sessionStartedAtMs: number;
  lastHeartbeatMs: number;
}): Promise<void> {
  const path = `studyGroups/${params.groupId}/members/${params.uid}`;
  try {
    await updateDoc(doc(db, 'studyGroups', params.groupId, 'members', params.uid), {
      displayName: safeStr(params.displayName, 60) || 'Student',
      targetExam: safeStr(params.targetExam, 60),
      isStudying: params.isStudying,
      currentSubject: safeStr(params.currentSubject, 40),
      currentTask: safeStr(params.currentTask, 100),
      sessionStartedAtMs: clampInt(params.sessionStartedAtMs, 0, 9999999999999),
      lastHeartbeatMs: clampInt(params.lastHeartbeatMs, 0, 9999999999999),
      todayKey: params.totals.todayKey,
      todayMinutes: clampInt(params.totals.todayMinutes, 0, 1440),
      weekKey: params.totals.weekKey,
      weekMinutes: clampInt(params.totals.weekMinutes, 0, 10080),
      monthKey: params.totals.monthKey,
      monthMinutes: clampInt(params.totals.monthMinutes, 0, 44640),
      currentStreak: clampInt(params.currentStreak, 0, 3650),
      dailyHistory: params.totals.dailyHistory,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
