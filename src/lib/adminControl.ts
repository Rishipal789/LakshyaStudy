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
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  getAuthProviderType,
  getMaskedContactHint,
  isNativeAndroidApp,
  type AuthProviderKind,
} from '../firebase';
import type { Language } from '../types';

export type AnnouncementTone = 'info' | 'warning' | 'success';
export type UserPlatformKind = 'web' | 'android_apk' | 'pwa';
export type UserAccessStatus = 'active' | 'restricted';

export interface GlobalAppConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementEnabled: boolean;
  announcementTitle: string;
  announcementBody: string;
  announcementTone: AnnouncementTone;
  groupStudyEnabled: boolean;
  mockTestsEnabled: boolean;
  googleLoginEnabled: boolean;
  emailLoginEnabled: boolean;
  phoneLoginEnabled: boolean;
  guestLoginEnabled: boolean;
  updatedAtMs: number;
}

export const DEFAULT_APP_CONFIG: GlobalAppConfig = {
  maintenanceMode: false,
  maintenanceMessage:
    'LakshyaStudy is undergoing a quick maintenance update. Please check back shortly.',
  announcementEnabled: false,
  announcementTitle: '',
  announcementBody: '',
  announcementTone: 'info',
  groupStudyEnabled: true,
  mockTestsEnabled: true,
  googleLoginEnabled: true,
  emailLoginEnabled: true,
  phoneLoginEnabled: true,
  guestLoginEnabled: true,
  updatedAtMs: 0,
};

export interface UserDirectoryEntry {
  uid: string;
  displayName: string;
  targetExam: string;
  authProvider: AuthProviderKind;
  contactHint: string;
  email: string;
  phoneNumber: string;
  photoDataUrl: string;
  platform: UserPlatformKind;
  language: Language;
  totalStudyMinutes: number;
  currentStreak: number;
  lastActiveAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminUserControl {
  uid: string;
  status: UserAccessStatus;
  note: string;
  updatedAtMs: number;
}

const APP_CONFIG_DOC_REF = () => doc(db, 'appConfig', 'global');

function toMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  const ts = value as Partial<Timestamp>;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return 0;
}

function safeStr(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .trim()
    .slice(0, maxLen);
}

function safeNum(value: unknown, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function detectCurrentPlatform(): UserPlatformKind {
  if (isNativeAndroidApp()) return 'android_apk';
  if (typeof window !== 'undefined') {
    try {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as { standalone?: boolean }).standalone === true;
      if (standalone) return 'pwa';
    } catch {
      // ignore matchMedia failures
    }
  }
  return 'web';
}

function parseAppConfig(raw: Record<string, unknown> | undefined): GlobalAppConfig {
  if (!raw) return DEFAULT_APP_CONFIG;
  const toneRaw = String(raw.announcementTone || 'info');
  const tone: AnnouncementTone =
    toneRaw === 'warning' || toneRaw === 'success' ? toneRaw : 'info';

  return {
    maintenanceMode: Boolean(raw.maintenanceMode),
    maintenanceMessage: safeStr(raw.maintenanceMessage, 300),
    announcementEnabled: Boolean(raw.announcementEnabled),
    announcementTitle: safeStr(raw.announcementTitle, 100),
    announcementBody: safeStr(raw.announcementBody, 300),
    announcementTone: tone,
    groupStudyEnabled: raw.groupStudyEnabled !== false,
    mockTestsEnabled: raw.mockTestsEnabled !== false,
    googleLoginEnabled: raw.googleLoginEnabled !== false,
    emailLoginEnabled: raw.emailLoginEnabled !== false,
    phoneLoginEnabled: raw.phoneLoginEnabled !== false,
    guestLoginEnabled: raw.guestLoginEnabled !== false,
    updatedAtMs: toMs(raw.updatedAt),
  };
}

export function subscribeGlobalAppConfig(
  onUpdate: (config: GlobalAppConfig) => void
): Unsubscribe {
  return onSnapshot(
    APP_CONFIG_DOC_REF(),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(DEFAULT_APP_CONFIG);
        return;
      }
      onUpdate(parseAppConfig(snapshot.data() as Record<string, unknown>));
    },
    () => {
      // Fail open to defaults if offline or rules not yet initialized
      onUpdate(DEFAULT_APP_CONFIG);
    }
  );
}

export async function saveGlobalAppConfig(config: Omit<GlobalAppConfig, 'updatedAtMs'>): Promise<void> {
  await setDoc(APP_CONFIG_DOC_REF(), {
    maintenanceMode: Boolean(config.maintenanceMode),
    maintenanceMessage: safeStr(config.maintenanceMessage, 300),
    announcementEnabled: Boolean(config.announcementEnabled),
    announcementTitle: safeStr(config.announcementTitle, 100),
    announcementBody: safeStr(config.announcementBody, 300),
    announcementTone:
      config.announcementTone === 'warning' || config.announcementTone === 'success'
        ? config.announcementTone
        : 'info',
    groupStudyEnabled: Boolean(config.groupStudyEnabled),
    mockTestsEnabled: Boolean(config.mockTestsEnabled),
    googleLoginEnabled: Boolean(config.googleLoginEnabled),
    emailLoginEnabled: Boolean(config.emailLoginEnabled),
    phoneLoginEnabled: Boolean(config.phoneLoginEnabled),
    guestLoginEnabled: Boolean(config.guestLoginEnabled),
    updatedAt: serverTimestamp(),
  });
}

export async function syncOwnDirectoryHeartbeat(params: {
  user: User;
  displayName: string;
  targetExam: string;
  profilePhoneNumber?: string;
  photoDataUrl?: string;
  language: Language;
  totalStudyMinutes: number;
  currentStreak: number;
}): Promise<void> {
  const { user } = params;
  if (!user?.uid) return;

  const ref = doc(db, 'userDirectory', user.uid);
  const existing = await getDoc(ref);

  const authProvider = getAuthProviderType(user);
  const contactHint = safeStr(getMaskedContactHint(user), 80);
  const rawEmail = safeStr(user.email || '', 120);
  const rawPhone = safeStr(user.phoneNumber || params.profilePhoneNumber || '', 32);
  const rawPhotoCandidate = (params.photoDataUrl || user.photoURL || '').trim();
  const photoDataUrl =
    rawPhotoCandidate.length <= 35000 &&
    (rawPhotoCandidate.startsWith('data:image/') || rawPhotoCandidate.startsWith('https://'))
      ? rawPhotoCandidate
      : '';
  const cleanedName =
    safeStr(params.displayName || user.displayName || (user.isAnonymous ? 'Guest Student' : 'Student'), 80) ||
    'Student';
  const cleanedExam = safeStr(params.targetExam, 100);
  const platform = detectCurrentPlatform();

  const sharedPayload = {
    displayName: cleanedName,
    targetExam: cleanedExam,
    authProvider,
    contactHint,
    email: rawEmail,
    phoneNumber: rawPhone,
    photoDataUrl,
    platform,
    language: params.language === 'en' ? 'en' : 'hi',
    totalStudyMinutes: safeNum(params.totalStudyMinutes, 0, 1000000),
    currentStreak: safeNum(params.currentStreak, 0, 3650),
    lastActiveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (existing.exists()) {
    await setDoc(
      ref,
      {
        uid: user.uid,
        ...sharedPayload,
        createdAt: existing.data().createdAt,
      },
      { merge: false }
    );
  } else {
    await setDoc(ref, {
      uid: user.uid,
      ...sharedPayload,
      createdAt: serverTimestamp(),
    });
  }
}

export function subscribeOwnAdminControl(
  uid: string,
  onUpdate: (control: AdminUserControl | null) => void
): Unsubscribe {
  const ref = doc(db, 'adminUserControls', uid);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(null);
        return;
      }
      const d = snapshot.data();
      onUpdate({
        uid: String(d.uid || uid),
        status: d.status === 'restricted' ? 'restricted' : 'active',
        note: safeStr(d.note, 240),
        updatedAtMs: toMs(d.updatedAt),
      });
    },
    () => {
      onUpdate(null);
    }
  );
}

// =========================================================================
// Owner-Admin Queries (Enforced by Firestore Rules isAdmin())
// =========================================================================
export async function fetchAllDirectoryEntries(): Promise<UserDirectoryEntry[]> {
  const snap = await getDocs(query(collection(db, 'userDirectory'), limit(500)));
  const rows: UserDirectoryEntry[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    const providerRaw = String(d.authProvider || 'other');
    const authProvider: AuthProviderKind =
      providerRaw === 'google' ||
      providerRaw === 'password' ||
      providerRaw === 'phone' ||
      providerRaw === 'anonymous'
        ? providerRaw
        : 'other';
    const platRaw = String(d.platform || 'web');
    const platform: UserPlatformKind =
      platRaw === 'android_apk' || platRaw === 'pwa' ? platRaw : 'web';

    rows.push({
      uid: String(d.uid || docSnap.id),
      displayName: safeStr(d.displayName || 'Student', 80),
      targetExam: safeStr(d.targetExam, 100),
      authProvider,
      contactHint: safeStr(d.contactHint, 80),
      email: safeStr(d.email, 120),
      phoneNumber: safeStr(d.phoneNumber, 32),
      photoDataUrl:
        typeof d.photoDataUrl === 'string' &&
        d.photoDataUrl.length <= 35000 &&
        (d.photoDataUrl.startsWith('data:image/') || d.photoDataUrl.startsWith('https://'))
          ? d.photoDataUrl
          : '',
      platform,
      language: d.language === 'en' ? 'en' : 'hi',
      totalStudyMinutes: safeNum(d.totalStudyMinutes, 0, 1000000),
      currentStreak: safeNum(d.currentStreak, 0, 3650),
      lastActiveAtMs: toMs(d.lastActiveAt),
      createdAtMs: toMs(d.createdAt),
      updatedAtMs: toMs(d.updatedAt),
    });
  });

  rows.sort((a, b) => b.lastActiveAtMs - a.lastActiveAtMs);
  return rows;
}

export async function fetchAllAdminUserControls(): Promise<Record<string, AdminUserControl>> {
  const snap = await getDocs(query(collection(db, 'adminUserControls'), limit(500)));
  const map: Record<string, AdminUserControl> = {};
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    const uid = String(d.uid || docSnap.id);
    map[uid] = {
      uid,
      status: d.status === 'restricted' ? 'restricted' : 'active',
      note: safeStr(d.note, 240),
      updatedAtMs: toMs(d.updatedAt),
    };
  });
  return map;
}

export async function setAdminUserControl(params: {
  uid: string;
  status: UserAccessStatus;
  note: string;
}): Promise<void> {
  await setDoc(doc(db, 'adminUserControls', params.uid), {
    uid: params.uid,
    status: params.status === 'restricted' ? 'restricted' : 'active',
    note: safeStr(params.note, 240),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDirectoryEntry(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'userDirectory', uid));
}
