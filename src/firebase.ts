import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signOut,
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
}

interface LakshyaNativeBridgeApi {
  isNativeAndroid?: () => boolean;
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

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.LakshyaNative?.isNativeAndroid?.() === true;
  } catch {
    return false;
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

function createCodedAuthError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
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

      if (result?.code === 'cancelled') {
        reject(createCodedAuthError('auth/popup-closed-by-user', result.message || 'Sign-in cancelled.'));
        return;
      }

      if (result?.code === 'sha1_missing') {
        reject(
          createCodedAuthError(
            'native/sha1-missing',
            result.message || 'Android APK SHA-1 fingerprint is not registered in Firebase Console.'
          )
        );
        return;
      }

      reject(createCodedAuthError('native/auth-error', result?.message || 'Native Google Sign-In failed.'));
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
          error instanceof Error ? error.message : 'Failed to start native Google Sign-In.'
        )
      );
    }
  });
}

export async function signInWithGoogleAccount(): Promise<User> {
  if (isNativeAndroidApp()) {
    const serverClientId = firebaseConfig.oAuthClientId || '';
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
