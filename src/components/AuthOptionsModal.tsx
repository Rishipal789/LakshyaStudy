import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserRound,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import {
  clearPhoneRecaptchaVerifier,
  createPhoneRecaptchaVerifier,
  normalizePhoneToE164,
  sendAccountPasswordReset,
  sendPhoneOtpCode,
  signInAsGuestAccount,
  signInWithEmailAccount,
  signUpWithEmailAccount,
  verifyPhoneOtpCode,
  type ConfirmationResult,
} from '../firebase';
import { DEFAULT_APP_CONFIG, type GlobalAppConfig } from '../lib/adminControl';
import { GoogleLogoIcon } from './GoogleAccountControl';
import { ProfileAvatarPicker } from './ProfileAvatarPicker';

export type AuthModalTab = 'email' | 'guest' | 'phone';
export type AuthEmailMode = 'signin' | 'signup' | 'reset';

export const FIREBASE_PROVIDERS_CONSOLE_URL =
  'https://console.firebase.google.com/project/ungoogly-castle-6drm3/authentication/providers';

const RECAPTCHA_CONTAINER_ID = 'lakshya-auth-phone-recaptcha';
const RESEND_COOLDOWN_SEC = 30;
const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'UAE +971' },
  { code: '+977', label: 'NP +977' },
  { code: '+880', label: 'BD +880' },
  { code: '+61', label: 'AU +61' },
  { code: '+65', label: 'SG +65' },
];

interface AuthErrorInfo {
  message: string;
  showConsoleLink?: boolean;
}

interface AuthOptionsModalProps {
  isOpen: boolean;
  lang: Language;
  initialTab?: AuthModalTab;
  initialEmailMode?: AuthEmailMode;
  appConfig?: GlobalAppConfig;
  googleBusy?: boolean;
  onGoogleSignIn?: () => void;
  onSaveProfilePartial?: (partial: {
    name?: string;
    photoDataUrl?: string;
    phoneNumber?: string;
  }) => void;
  onClose: () => void;
  onSignedIn: () => void;
}

function getFriendlyAuthError(err: unknown, lang: Language): AuthErrorInfo {
  const isHi = lang === 'hi';
  const coded = err as { code?: string };
  const code = coded?.code || '';

  switch (code) {
    case 'auth/invalid-email':
      return {
        message: isHi ? 'कृपया सही ईमेल पता दर्ज करें।' : 'Please enter a valid email address.',
      };
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return {
        message: isHi
          ? 'ईमेल या पासवर्ड गलत है। अगर आप नए हैं तो "नया खाता बनाएं" चुनें।'
          : 'Incorrect email or password. If you are new, switch to "Create Account".',
      };
    case 'auth/email-already-in-use':
      return {
        message: isHi
          ? 'यह ईमेल पहले से रजिस्टर है। कृपया "लॉगिन" टैब चुनें या पासवर्ड रीसेट करें।'
          : 'This email is already registered. Please switch to "Sign In" or reset your password.',
      };
    case 'auth/weak-password':
      return {
        message: isHi
          ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
          : 'Password must be at least 6 characters long.',
      };
    case 'auth/operation-not-allowed':
      return {
        message: isHi
          ? 'यह लॉगिन विकल्प अभी Firebase Console में बंद है। इसे चालू करने के लिए नीचे लिंक खोलें (या Google से लॉगिन करें)।'
          : 'This sign-in method is currently disabled in Firebase Console. Enable it once via the link below (or use Google Sign-In).',
        showConsoleLink: true,
      };
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return {
        message: isHi
          ? 'कृपया सही मोबाइल नंबर दर्ज करें (उदा. 9876543210)।'
          : 'Please enter a valid mobile number (e.g. 9876543210).',
      };
    case 'auth/billing-not-enabled':
      return {
        message: isHi
          ? 'लाइव SMS OTP के लिए Firebase Blaze प्लान चाहिए। तुरंत लॉगिन के लिए Email, Guest या Google विकल्प चुनें।'
          : 'Live SMS OTP requires Firebase Blaze billing. Use Email, Guest, or Google Sign-In for instant access.',
      };
    case 'auth/quota-exceeded':
      return {
        message: isHi
          ? 'आज का SMS कोटा पूरा हो गया है। कृपया Email या Guest से लॉगिन करें।'
          : 'Daily SMS quota reached. Please sign in using Email or Guest.',
      };
    case 'auth/too-many-requests':
      return {
        message: isHi
          ? 'बहुत बार प्रयास किया गया। कृपया कुछ मिनट बाद कोशिश करें।'
          : 'Too many attempts. Please wait a few minutes and try again.',
      };
    case 'auth/captcha-check-failed':
      return {
        message: isHi
          ? 'सुरक्षा जाँच (reCAPTCHA) पूरी नहीं हुई। कृपया फिर से सत्यापित करें।'
          : 'reCAPTCHA verification failed. Please verify again.',
      };
    case 'auth/invalid-verification-code':
      return {
        message: isHi
          ? 'गलत OTP है। कृपया 6-अंकों का सही OTP दर्ज करें।'
          : 'Invalid OTP. Please enter the correct 6-digit code.',
      };
    case 'auth/code-expired':
      return {
        message: isHi
          ? 'OTP समाप्त हो गया है। कृपया नया OTP मंगाएं।'
          : 'This OTP has expired. Please request a new code.',
      };
    case 'auth/network-request-failed':
      return {
        message: isHi
          ? 'इंटरनेट कनेक्शन की समस्या आई। कृपया नेटवर्क जाँचकर फिर कोशिश करें।'
          : 'Network error. Please check your connection and try again.',
      };
    default: {
      const tag = code ? ` [${code}]` : '';
      return {
        message: isHi
          ? `लॉगिन पूरा नहीं हो सका। कृपया दूसरा विकल्प आज़माएं।${tag}`
          : `Could not complete sign-in. Please try another option.${tag}`,
      };
    }
  }
}

export function AuthOptionsModal({
  isOpen,
  lang,
  initialTab = 'email',
  initialEmailMode = 'signup',
  appConfig = DEFAULT_APP_CONFIG,
  googleBusy = false,
  onGoogleSignIn,
  onSaveProfilePartial,
  onClose,
  onSignedIn,
}: AuthOptionsModalProps) {
  const isHi = lang === 'hi';

  const enabledTabs = useMemo<AuthModalTab[]>(
    () => [
      ...(appConfig.emailLoginEnabled ? (['email'] as const) : []),
      ...(appConfig.guestLoginEnabled ? (['guest'] as const) : []),
      ...(appConfig.phoneLoginEnabled ? (['phone'] as const) : []),
    ],
    [appConfig.emailLoginEnabled, appConfig.guestLoginEnabled, appConfig.phoneLoginEnabled]
  );

  const resolveInitialTab = useCallback((): AuthModalTab => {
    if (enabledTabs.includes(initialTab)) return initialTab;
    return enabledTabs[0] || 'guest';
  }, [enabledTabs, initialTab]);

  const [tab, setTab] = useState<AuthModalTab>(resolveInitialTab);
  const [emailMode, setEmailMode] = useState<AuthEmailMode>(initialEmailMode);
  const [name, setName] = useState('');
  const [optionalPhone, setOptionalPhone] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestPhotoDataUrl, setGuestPhotoDataUrl] = useState<string | undefined>(undefined);

  const [phoneStep, setPhoneStep] = useState<'phone' | 'otp'>('phone');
  const [countryCode, setCountryCode] = useState('+91');
  const [localNumber, setLocalNumber] = useState('');
  const [e164Phone, setE164Phone] = useState('');
  const [otp, setOtp] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [recaptchaStatus, setRecaptchaStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const [recaptchaKey, setRecaptchaKey] = useState(0);

  const [busy, setBusy] = useState(false);
  const [errorInfo, setErrorInfo] = useState<AuthErrorInfo | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const verifierRef = useRef<ReturnType<typeof createPhoneRecaptchaVerifier> | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;

    if (justOpened) {
      setTab(resolveInitialTab());
      setEmailMode(initialEmailMode);
      setErrorInfo(null);
      setSuccessMsg(null);
      setBusy(false);
      setConfirmPassword('');
      setPhoneStep('phone');
      setOtp('');
    } else if (!isOpen) {
      clearPhoneRecaptchaVerifier();
      verifierRef.current = null;
      confirmationRef.current = null;
      setResendSeconds(0);
      setRecaptchaStatus('idle');
    }
  }, [isOpen, resolveInitialTab, initialEmailMode]);

  useEffect(() => {
    if (!isOpen || tab !== 'phone' || phoneStep !== 'phone') {
      clearPhoneRecaptchaVerifier();
      verifierRef.current = null;
      return;
    }

    let cancelled = false;
    setRecaptchaStatus('loading');

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      const el = document.getElementById(RECAPTCHA_CONTAINER_ID);
      if (!el) return;
      try {
        const verifier = createPhoneRecaptchaVerifier(RECAPTCHA_CONTAINER_ID);
        verifierRef.current = verifier;
        await verifier.render();
        if (!cancelled) setRecaptchaStatus('ready');
      } catch {
        if (!cancelled) setRecaptchaStatus('error');
      }
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, tab, phoneStep, recaptchaKey]);

  useEffect(() => {
    return () => clearPhoneRecaptchaVerifier();
  }, []);

  useEffect(() => {
    if (!isOpen || tab !== 'phone' || phoneStep !== 'otp' || resendSeconds <= 0) return;
    const id = window.setInterval(() => {
      setResendSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, tab, phoneStep, resendSeconds]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorInfo(null);
    setSuccessMsg(null);

    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setErrorInfo({
        message: isHi ? 'कृपया सही ईमेल पता दर्ज करें।' : 'Please enter a valid email address.',
      });
      return;
    }

    setBusy(true);
    try {
      if (emailMode === 'reset') {
        await sendAccountPasswordReset(cleanedEmail);
        setSuccessMsg(
          isHi
            ? 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है। इनबॉक्स या स्पैम फ़ोल्डर जाँचें।'
            : 'Password reset link sent! Please check your inbox or spam folder.'
        );
        return;
      }

      if (password.length < 6) {
        setErrorInfo({
          message: isHi
            ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
            : 'Password must be at least 6 characters long.',
        });
        return;
      }

      if (emailMode === 'signup') {
        if (password !== confirmPassword) {
          setErrorInfo({
            message: isHi
              ? 'दोनों पासवर्ड एक जैसे नहीं हैं। कृपया दोबारा जाँचें।'
              : 'Passwords do not match. Please re-enter them carefully.',
          });
          return;
        }
        const cleanedName = name.trim().slice(0, 60);
        const cleanedPhone = optionalPhone.trim().slice(0, 24);
        await signUpWithEmailAccount(cleanedEmail, password, cleanedName);
        if (onSaveProfilePartial && (cleanedName || photoDataUrl || cleanedPhone)) {
          onSaveProfilePartial({
            name: cleanedName || undefined,
            photoDataUrl,
            phoneNumber: cleanedPhone || undefined,
          });
        }
      } else {
        await signInWithEmailAccount(cleanedEmail, password);
      }
      onSignedIn();
      onClose();
    } catch (err) {
      setErrorInfo(getFriendlyAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleGuestSignIn = async () => {
    setErrorInfo(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await signInAsGuestAccount();
      const cleanedName = guestName.trim().slice(0, 60);
      const cleanedPhone = guestPhone.trim().slice(0, 24);
      if (onSaveProfilePartial && (cleanedName || guestPhotoDataUrl || cleanedPhone)) {
        onSaveProfilePartial({
          name: cleanedName || undefined,
          photoDataUrl: guestPhotoDataUrl,
          phoneNumber: cleanedPhone || undefined,
        });
      }
      onSignedIn();
      onClose();
    } catch (err) {
      setErrorInfo(getFriendlyAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorInfo(null);
    const formatted = normalizePhoneToE164(countryCode, localNumber);
    if (!formatted) {
      setErrorInfo({
        message: isHi
          ? 'कृपया सही मोबाइल नंबर दर्ज करें (उदा. 9876543210)।'
          : 'Please enter a valid mobile number (e.g. 9876543210).',
      });
      return;
    }

    setBusy(true);
    try {
      let verifier = verifierRef.current;
      if (!verifier) {
        verifier = createPhoneRecaptchaVerifier(RECAPTCHA_CONTAINER_ID);
        verifierRef.current = verifier;
      }
      const confirmation = await sendPhoneOtpCode(formatted, verifier);
      confirmationRef.current = confirmation;
      setE164Phone(formatted);
      setOtp('');
      setPhoneStep('otp');
      setResendSeconds(RESEND_COOLDOWN_SEC);
      clearPhoneRecaptchaVerifier();
      verifierRef.current = null;
    } catch (err) {
      setErrorInfo(getFriendlyAuthError(err, lang));
      clearPhoneRecaptchaVerifier();
      verifierRef.current = null;
      setRecaptchaKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorInfo(null);
    const cleanedOtp = otp.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setErrorInfo({
        message: isHi ? 'कृपया 6-अंकों का सही OTP दर्ज करें।' : 'Please enter the 6-digit OTP code.',
      });
      return;
    }
    if (!confirmationRef.current) {
      setPhoneStep('phone');
      setRecaptchaKey((k) => k + 1);
      setErrorInfo({
        message: isHi ? 'OTP समाप्त हो गया। फिर से मंगाएं।' : 'OTP expired. Please request a new one.',
      });
      return;
    }

    setBusy(true);
    try {
      await verifyPhoneOtpCode(confirmationRef.current, cleanedOtp);
      onSignedIn();
      onClose();
    } catch (err) {
      setErrorInfo(getFriendlyAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const switchTab = (next: AuthModalTab) => {
    if (busy) return;
    setTab(next);
    setErrorInfo(null);
    setSuccessMsg(null);
  };

  const renderErrorBox = () => {
    if (!errorInfo) return null;
    return (
      <div
        role="alert"
        className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
      >
        <p className="leading-relaxed">{errorInfo.message}</p>
        {errorInfo.showConsoleLink && (
          <a
            href={FIREBASE_PROVIDERS_CONSOLE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-800 dark:bg-rose-600 dark:hover:bg-rose-500"
          >
            <span>
              {isHi
                ? 'Firebase Auth Providers खोलें'
                : 'Open Firebase Auth Providers'}
            </span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-options-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (!busy) onClose();
            }}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-r from-blue-50/90 via-indigo-50/40 to-white px-5 py-4 dark:border-slate-800 dark:from-slate-800/90 dark:via-slate-900 dark:to-slate-900">
              <div className="min-w-0">
                <h2
                  id="auth-options-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  {tab === 'email' && emailMode === 'signup'
                    ? isHi
                      ? 'नया खाता बनाएं (Sign Up)'
                      : 'Create Your Account'
                    : isHi
                      ? 'LakshyaStudy में लॉगिन करें'
                      : 'Sign in to LakshyaStudy'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {isHi
                    ? 'कोई भी विकल्प चुनें — सभी में पूरे स्टडी फीचर्स मिलते हैं'
                    : 'Choose any option — every method unlocks full study features'}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label={isHi ? 'बंद करें' : 'Close'}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[calc(100vh-140px)] overflow-y-auto px-5 py-4 space-y-4">
              {/* Quick Google Button */}
              {appConfig.googleLoginEnabled && onGoogleSignIn && (
                <>
                  <button
                    type="button"
                    disabled={busy || googleBusy}
                    onClick={() => {
                      onClose();
                      onGoogleSignIn();
                    }}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    {googleBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    ) : (
                      <GoogleLogoIcon className="h-4 w-4 shrink-0" />
                    )}
                    <span>{isHi ? 'Google से जारी रखें' : 'Continue with Google'}</span>
                  </button>

                  {enabledTabs.length > 0 && (
                    <div className="flex items-center gap-3">
                      <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                      <span className="text-[11px] font-medium text-slate-400">
                        {isHi ? 'या नीचे चुनें' : 'or choose below'}
                      </span>
                      <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                    </div>
                  )}
                </>
              )}

              {/* Tab Switcher */}
              {enabledTabs.length > 0 && (
                <div className="grid grid-flow-col auto-cols-fr gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-950/70">
                  {appConfig.emailLoginEnabled && (
                    <button
                      type="button"
                      onClick={() => switchTab('email')}
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                        tab === 'email'
                          ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-800 dark:text-blue-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span>{isHi ? 'ईमेल' : 'Email'}</span>
                    </button>
                  )}
                  {appConfig.guestLoginEnabled && (
                    <button
                      type="button"
                      onClick={() => switchTab('guest')}
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                        tab === 'guest'
                          ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <UserRound className="h-3.5 w-3.5 shrink-0" />
                      <span>{isHi ? 'गेस्ट' : 'Guest'}</span>
                    </button>
                  )}
                  {appConfig.phoneLoginEnabled && (
                    <button
                      type="button"
                      onClick={() => switchTab('phone')}
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                        tab === 'phone'
                          ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-800 dark:text-indigo-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5 shrink-0" />
                      <span>OTP</span>
                    </button>
                  )}
                </div>
              )}

              {/* Email & Password Tab */}
              {tab === 'email' && appConfig.emailLoginEnabled && (
                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div className="flex items-center gap-3 border-b border-slate-200 pb-2 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode('signup');
                        setErrorInfo(null);
                        setSuccessMsg(null);
                      }}
                      className={`text-xs font-semibold transition-colors ${
                        emailMode === 'signup'
                          ? 'text-blue-700 underline underline-offset-4 dark:text-blue-400'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {isHi ? 'नया खाता बनाएं' : 'Create Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode('signin');
                        setErrorInfo(null);
                        setSuccessMsg(null);
                      }}
                      className={`text-xs font-semibold transition-colors ${
                        emailMode === 'signin'
                          ? 'text-blue-700 underline underline-offset-4 dark:text-blue-400'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {isHi ? 'लॉगिन' : 'Sign In'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode('reset');
                        setErrorInfo(null);
                        setSuccessMsg(null);
                      }}
                      className={`ml-auto text-[11px] font-medium transition-colors ${
                        emailMode === 'reset'
                          ? 'text-blue-700 underline underline-offset-4 dark:text-blue-400'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {isHi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                    </button>
                  </div>

                  {emailMode === 'signup' && (
                    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                      <ProfileAvatarPicker
                        lang={lang}
                        name={name}
                        value={photoDataUrl}
                        onChange={setPhotoDataUrl}
                      />
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="auth-email-name"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                          >
                            {isHi ? 'आपका नाम' : 'Full Name'}
                          </label>
                          <input
                            id="auth-email-name"
                            type="text"
                            maxLength={60}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={isHi ? 'जैसे: राहुल शर्मा' : 'e.g. Rahul Sharma'}
                            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="auth-email-phone"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                          >
                            {isHi ? 'मोबाइल (वैकल्पिक)' : 'Phone (optional)'}
                          </label>
                          <input
                            id="auth-email-phone"
                            type="tel"
                            inputMode="tel"
                            maxLength={24}
                            value={optionalPhone}
                            onChange={(e) => setOptionalPhone(e.target.value)}
                            placeholder="+91 98765 43210"
                            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email-input"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {isHi ? 'ईमेल पता' : 'Email Address'}
                    </label>
                    <input
                      id="auth-email-input"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorInfo) setErrorInfo(null);
                      }}
                      placeholder="you@example.com"
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {emailMode !== 'reset' && (
                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="auth-password-input"
                          className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {isHi ? 'पासवर्ड' : 'Password'}
                        </label>
                        <div className="relative">
                          <input
                            id="auth-password-input"
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete={
                              emailMode === 'signup' ? 'new-password' : 'current-password'
                            }
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (errorInfo) setErrorInfo(null);
                            }}
                            placeholder={isHi ? 'कम से कम 6 अक्षर' : 'At least 6 characters'}
                            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-10 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {emailMode === 'signup' && (
                        <div>
                          <label
                            htmlFor="auth-confirm-password-input"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                          >
                            {isHi ? 'पासवर्ड की पुष्टि करें' : 'Confirm Password'}
                          </label>
                          <input
                            id="auth-confirm-password-input"
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              if (errorInfo) setErrorInfo(null);
                            }}
                            placeholder={isHi ? 'पासवर्ड फिर से लिखें' : 'Re-enter your password'}
                            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {renderErrorBox()}

                  {successMsg && (
                    <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {successMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : emailMode === 'reset' ? (
                      <KeyRound className="h-4 w-4" />
                    ) : (
                      <Mail className="h-4 w-4" />
                    )}
                    <span>
                      {emailMode === 'signin'
                        ? isHi
                          ? 'ईमेल से लॉगिन करें'
                          : 'Sign In with Email'
                        : emailMode === 'signup'
                          ? isHi
                            ? 'नया खाता बनाएं और शुरू करें'
                            : 'Create Account & Start'
                          : isHi
                            ? 'रीसेट लिंक भेजें'
                            : 'Send Reset Link'}
                    </span>
                  </button>
                </form>
              )}

              {/* Guest Tab */}
              {tab === 'guest' && appConfig.guestLoginEnabled && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white dark:bg-emerald-600">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                          {isHi ? 'बिना पासवर्ड के तुरंत शुरू करें' : 'Instant Guest Access'}
                        </p>
                        <p className="text-[11px] leading-relaxed text-emerald-900/85 dark:text-emerald-300/90">
                          {isHi
                            ? 'अपना नाम और फ़ोटो जोड़ें (वैकल्पिक) और 1-क्लिक में सभी फीचर्स अनलॉक करें।'
                            : 'Add your name & photo (optional) and jump in with full feature access.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <ProfileAvatarPicker
                      lang={lang}
                      name={guestName}
                      value={guestPhotoDataUrl}
                      onChange={setGuestPhotoDataUrl}
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="auth-guest-name"
                          className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {isHi ? 'आपका नाम' : 'Display Name'}
                        </label>
                        <input
                          id="auth-guest-name"
                          type="text"
                          maxLength={60}
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder={isHi ? 'जैसे: अमन वर्मा' : 'e.g. Aman Verma'}
                          className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="auth-guest-phone"
                          className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {isHi ? 'मोबाइल (वैकल्पिक)' : 'Phone (optional)'}
                        </label>
                        <input
                          id="auth-guest-phone"
                          type="tel"
                          inputMode="tel"
                          maxLength={24}
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  {renderErrorBox()}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGuestSignIn}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserRound className="h-4 w-4" />
                    )}
                    <span>{isHi ? 'गेस्ट के रूप में शुरू करें' : 'Continue as Guest'}</span>
                  </button>

                  <p className="text-center text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {isHi
                      ? 'ध्यान दें: फोन बदलने से पहले JSON बैकअप लें या Google / ईमेल खाते से लॉगिन करें।'
                      : 'Tip: Export a backup or sign in with Google/Email later to sync across devices.'}
                  </p>
                </div>
              )}

              {/* Phone OTP Tab */}
              {tab === 'phone' && appConfig.phoneLoginEnabled && (
                phoneStep === 'phone' ? (
                  <form onSubmit={handleSendOtp} className="space-y-3.5">
                    <div className="flex gap-2">
                      <select
                        aria-label={isHi ? 'देश कोड' : 'Country code'}
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="min-h-[42px] w-[104px] shrink-0 rounded-xl border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1 min-w-0">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={12}
                          required
                          value={localNumber}
                          onChange={(e) => setLocalNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
                          placeholder={isHi ? '10 अंकों का नंबर' : '10-digit number'}
                          className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="flex min-h-[78px] items-center justify-center overflow-x-auto">
                        <div id={RECAPTCHA_CONTAINER_ID} key={recaptchaKey} />
                      </div>
                      {recaptchaStatus === 'loading' && (
                        <p className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>{isHi ? 'कैप्चा लोड हो रहा है...' : 'Loading verification...'}</span>
                        </p>
                      )}
                      {recaptchaStatus === 'error' && (
                        <button
                          type="button"
                          onClick={() => setRecaptchaKey((k) => k + 1)}
                          className="mt-1 inline-flex w-full items-center justify-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>{isHi ? 'कैप्चा फिर से लोड करें' : 'Reload verification'}</span>
                        </button>
                      )}
                    </div>

                    {renderErrorBox()}

                    <button
                      type="submit"
                      disabled={busy || localNumber.length < 7}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-60 dark:bg-indigo-600 dark:text-white dark:hover:bg-indigo-500"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
                      <span>{isHi ? 'OTP भेजें' : 'Send OTP'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                    <p className="text-center text-xs text-slate-600 dark:text-slate-400">
                      {isHi ? 'OTP भेजा गया:' : 'OTP sent to'} <strong>{e164Phone}</strong>
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="min-h-[50px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    {renderErrorBox()}
                    <button
                      type="submit"
                      disabled={busy || otp.length !== 6}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      <span>{isHi ? 'सत्यापित करें और लॉगिन करें' : 'Verify & Sign In'}</span>
                    </button>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneStep('phone');
                          setOtp('');
                          setErrorInfo(null);
                          setRecaptchaKey((k) => k + 1);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>{isHi ? 'नंबर बदलें' : 'Change number'}</span>
                      </button>
                      <span className="text-xs text-slate-500">
                        {resendSeconds > 0 ? `${resendSeconds}s` : ''}
                      </span>
                    </div>
                  </form>
                )
              )}

              {!appConfig.googleLoginEnabled && enabledTabs.length === 0 && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                  {isHi
                    ? 'अभी सभी लॉगिन विकल्प एडमिन द्वारा अस्थायी रूप से रोके गए हैं।'
                    : 'All sign-in options are temporarily paused by the administrator.'}
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
