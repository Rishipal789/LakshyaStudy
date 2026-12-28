import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      phoneNumber: auth.currentUser?.phoneNumber,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

interface NativeAuthCallbackResult {
  ok: boolean;
  idToken?: string;
  code?: string;
  message?: string;
  statusCode?: number;
  sha1?: string;
}

interface LakshyaNativeBridgeApi {
  isNativeAndroid?: () => boolean;
  getAppSha1?: () => string;
  setSystemBarAppearance?: (isDark: boolean) => void;
  startGoogleSignIn?: (serverClientId: string) => void;
  signOutGoogle?: () => void;
}

declare global {
  interface Window {
    LakshyaNative?: LakshyaNativeBridgeApi;
    __lakshyaNativeAuthCallback?: (result: NativeAuthCallbackResult) => void;
  }
}

export interface CodedAuthError extends Error {
  code: string;
  statusCode?: number;
  sha1?: string;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.LakshyaNative?.isNativeAndroid?.() === true;
  } catch {
    return false;
  }
}

export function getNativeAndroidSha1(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.LakshyaNative?.getAppSha1?.() || '';
  } catch {
    return '';
  }
}

export function syncNativeSystemBars(isDark: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.LakshyaNative?.setSystemBarAppearance?.(isDark);
  } catch {
    // ignore non-native bridge calls
  }
}

function createCodedAuthError(
  code: string,
  message: string,
  extra?: { statusCode?: number; sha1?: string }
): CodedAuthError {
  const err = new Error(message) as CodedAuthError;
  err.code = code;
  if (typeof extra?.statusCode === 'number') err.statusCode = extra.statusCode;
  if (extra?.sha1) err.sha1 = extra.sha1;
  return err;
}

function requestNativeAndroidIdToken(serverClientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const startFn = window.LakshyaNative?.startGoogleSignIn;
    if (!startFn) {
      reject(createCodedAuthError('native/unavailable', 'Native Google Sign-In bridge unavailable.'));
      return;
    }

    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      delete window.__lakshyaNativeAuthCallback;
      reject(createCodedAuthError('native/timeout', 'Google Sign-In timed out.'));
    }, 90_000);

    window.__lakshyaNativeAuthCallback = (result) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      delete window.__lakshyaNativeAuthCallback;

      if (result?.ok && typeof result.idToken === 'string' && result.idToken.length > 0) {
        resolve(result.idToken);
        return;
      }

      const sha1 = result?.sha1 || getNativeAndroidSha1() || undefined;
      const statusCode = typeof result?.statusCode === 'number' ? result.statusCode : undefined;

      if (result?.code === 'cancelled') {
        reject(createCodedAuthError('auth/popup-closed-by-user', result.message || 'Sign-in cancelled.'));
        return;
      }

      if (result?.code === 'network') {
        reject(createCodedAuthError('auth/network-request-failed', result.message || 'Network error.', { statusCode }));
        return;
      }

      if (result?.code === 'in_progress') {
        reject(createCodedAuthError('native/in-progress', result.message || 'Sign-in already in progress.', { statusCode }));
        return;
      }

      if (result?.code === 'play_services_unavailable') {
        reject(
          createCodedAuthError(
            'native/play-services-unavailable',
            result.message || 'Google Play Services is unavailable or needs an update.',
            { statusCode }
          )
        );
        return;
      }

      if (result?.code === 'no_token') {
        reject(
          createCodedAuthError(
            'native/no-token',
            result.message || 'Google did not return an ID token.',
            { sha1 }
          )
        );
        return;
      }

      if (result?.code === 'sha1_missing') {
        reject(
          createCodedAuthError(
            'native/sha1-missing',
            result.message || 'Android APK SHA-1 fingerprint is not registered in Firebase Console.',
            { statusCode, sha1 }
          )
        );
        return;
      }

      reject(
        createCodedAuthError(
          'native/auth-error',
          result?.message || 'Native Google Sign-In failed.',
          { statusCode, sha1 }
        )
      );
    };

    try {
      startFn(serverClientId);
    } catch (error) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      delete window.__lakshyaNativeAuthCallback;
      reject(
        createCodedAuthError(
          'native/auth-error',
          error instanceof Error ? error.message : 'Failed to start native Google Sign-In.',
          { sha1: getNativeAndroidSha1() || undefined }
        )
      );
    }
  });
}

export async function signInWithGoogleAccount(): Promise<User> {
  if (isNativeAndroidApp()) {
    const serverClientId = (firebaseConfig.oAuthClientId || '').trim();
    const idToken = await requestNativeAndroidIdToken(serverClientId);
    const credential = GoogleAuthProvider.credential(idToken);
    const result = await signInWithCredential(auth, credential);
    return result.user;
  }

  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutGoogleAccount(): Promise<void> {
  try {
    window.LakshyaNative?.signOutGoogle?.();
  } catch {
    // ignore native sign-out error
  }
  await signOut(auth);
}

// =========================================================================
// Phone Number + OTP Authentication (Firebase Auth)
// =========================================================================
const E164_REGEX = /^\+[1-9][0-9]{7,14}$/;
let activePhoneRecaptchaVerifier: RecaptchaVerifier | null = null;

export const OWNER_ADMIN_EMAIL = 'rishilko55555@gmail.com';

export type AuthProviderKind = 'google' | 'password' | 'phone' | 'anonymous' | 'other';

export function isOwnerAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export function isGuestAuthUser(user: User | null | undefined): boolean {
  return Boolean(user?.isAnonymous);
}

export function getAuthProviderType(user: User | null | undefined): AuthProviderKind {
  if (!user) return 'other';
  if (user.isAnonymous) return 'anonymous';
  const ids = (user.providerData || []).map((p) => p.providerId);
  if (ids.includes('google.com')) return 'google';
  if (ids.includes('password')) return 'password';
  if (ids.includes('phone')) return 'phone';
  if (user.phoneNumber && !user.email) return 'phone';
  if (user.email) return 'password';
  return 'other';
}

export function getMaskedContactHint(user: User | null | undefined): string {
  if (!user) return '';
  if (user.isAnonymous) return 'Guest session';
  if (user.email) {
    const clean = user.email.trim();
    const [local = '', domain = ''] = clean.split('@');
    if (!domain) return '***';
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }
  if (user.phoneNumber) {
    const digits = user.phoneNumber.trim();
    if (digits.length <= 4) return '••••';
    const head = digits.startsWith('+') ? digits.slice(0, 3) : '';
    const tail = digits.slice(-4);
    return `${head} ••••••${tail}`.trim();
  }
  return 'Verified account';
}

export function getAuthUserDisplayLabel(user: User | null | undefined): string {
  if (!user) return '';
  if (user.isAnonymous) return 'Guest Student';
  return (user.email || user.phoneNumber || '').trim();
}

export function isPhoneAuthUser(user: User | null | undefined): boolean {
  return Boolean(user && !user.isAnonymous && !user.email && user.phoneNumber);
}

export async function signInWithEmailAccount(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim().toLowerCase();
  const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return credential.user;
}

export async function signUpWithEmailAccount(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const cleanEmail = email.trim().toLowerCase();
  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const cleanName = (displayName || '').trim().slice(0, 60);
  if (cleanName) {
    try {
      await updateProfile(credential.user, { displayName: cleanName });
    } catch {
      // non-fatal profile name update
    }
  }
  return credential.user;
}

export async function sendAccountPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function signInAsGuestAccount(): Promise<User> {
  const credential = await signInAnonymously(auth);
  return credential.user;
}

export function normalizePhoneToE164(countryCode: string, localNumber: string): string | null {
  const codeDigits = countryCode.replace(/\D/g, '');
  const localDigits = localNumber.replace(/\D/g, '').replace(/^0+/, '');
  if (!codeDigits || !localDigits) return null;
  const candidate = `+${codeDigits}${localDigits}`;
  return E164_REGEX.test(candidate) ? candidate : null;
}

export function clearPhoneRecaptchaVerifier(): void {
  if (activePhoneRecaptchaVerifier) {
    try {
      activePhoneRecaptchaVerifier.clear();
    } catch {
      // ignore if container already unmounted
    }
    activePhoneRecaptchaVerifier = null;
  }
}

export function createPhoneRecaptchaVerifier(containerId: string): RecaptchaVerifier {
  clearPhoneRecaptchaVerifier();
  const container = document.getElementById(containerId);
  if (container) {
    container.innerHTML = '';
  }
  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'normal',
  });
  activePhoneRecaptchaVerifier = verifier;
  return verifier;
}

export async function sendPhoneOtpCode(
  e164Phone: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  if (!E164_REGEX.test(e164Phone)) {
    throw createCodedAuthError('auth/invalid-phone-number', 'Invalid mobile number format.');
  }
  return await signInWithPhoneNumber(auth, e164Phone, verifier);
}

export async function verifyPhoneOtpCode(
  confirmation: ConfirmationResult,
  otp: string
): Promise<User> {
  const cleanedOtp = otp.replace(/\D/g, '');
  if (cleanedOtp.length !== 6) {
    throw createCodedAuthError('auth/invalid-verification-code', 'Please enter a valid 6-digit OTP.');
  }
  const credential = await confirmation.confirm(cleanedOtp);
  return credential.user;
}

export type { ConfirmationResult };
