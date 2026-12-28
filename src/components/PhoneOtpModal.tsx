import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { UI_TEXT } from '../i18n';
import {
  clearPhoneRecaptchaVerifier,
  createPhoneRecaptchaVerifier,
  normalizePhoneToE164,
  sendPhoneOtpCode,
  verifyPhoneOtpCode,
  type ConfirmationResult,
} from '../firebase';

const RECAPTCHA_CONTAINER_ID = 'lakshya-phone-recaptcha-container';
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

interface PhoneOtpModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
  onVerified: () => void;
}

function getFriendlyPhoneError(error: unknown, lang: Language): string {
  const t = UI_TEXT[lang];
  const coded = error as { code?: string; message?: string };
  const code = coded?.code || '';

  switch (code) {
    case 'auth/invalid-phone-number':
      return t.phoneErrInvalidNumber;
    case 'auth/missing-phone-number':
      return t.phoneErrInvalidNumber;
    case 'auth/operation-not-allowed':
      return t.phoneErrNotEnabled;
    case 'auth/billing-not-enabled':
      return t.phoneErrBilling;
    case 'auth/quota-exceeded':
      return t.phoneErrQuota;
    case 'auth/too-many-requests':
      return t.phoneErrTooMany;
    case 'auth/captcha-check-failed':
      return t.phoneErrCaptcha;
    case 'auth/invalid-verification-code':
      return t.phoneErrInvalidOtp;
    case 'auth/code-expired':
      return t.phoneErrExpiredOtp;
    case 'auth/network-request-failed':
      return t.phoneErrNetwork;
    case 'auth/unauthorized-domain':
      return t.phoneErrDomain;
    default: {
      const tag = code ? ` [${code}]` : '';
      return `${t.phoneErrGeneric}${tag}`;
    }
  }
}

export function PhoneOtpModal({ isOpen, lang, onClose, onVerified }: PhoneOtpModalProps) {
  const t = UI_TEXT[lang];
  const isHi = lang === 'hi';

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [countryCode, setCountryCode] = useState('+91');
  const [localNumber, setLocalNumber] = useState('');
  const [e164Phone, setE164Phone] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [recaptchaStatus, setRecaptchaStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const [recaptchaKey, setRecaptchaKey] = useState(0);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const verifierRef = useRef<ReturnType<typeof createPhoneRecaptchaVerifier> | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  const resetAll = useCallback(() => {
    clearPhoneRecaptchaVerifier();
    verifierRef.current = null;
    confirmationRef.current = null;
    setStep('phone');
    setOtp('');
    setError(null);
    setBusy(false);
    setResendSeconds(0);
    setRecaptchaStatus('idle');
  }, []);

  // Reset cleanly whenever modal closes
  useEffect(() => {
    if (!isOpen) {
      resetAll();
      return;
    }
    const timer = window.setTimeout(() => {
      if (step === 'phone') phoneInputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen, resetAll, step]);

  // Mount visible reCAPTCHA widget when modal is open on the phone step
  useEffect(() => {
    if (!isOpen || step !== 'phone') return;

    let cancelled = false;
    setRecaptchaStatus('loading');

    const mountTimer = window.setTimeout(async () => {
      if (cancelled) return;
      const el = document.getElementById(RECAPTCHA_CONTAINER_ID);
      if (!el) return;
      try {
        const verifier = createPhoneRecaptchaVerifier(RECAPTCHA_CONTAINER_ID);
        verifierRef.current = verifier;
        await verifier.render();
        if (!cancelled) {
          setRecaptchaStatus('ready');
        }
      } catch {
        if (!cancelled) {
          setRecaptchaStatus('error');
        }
      }
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(mountTimer);
    };
  }, [isOpen, step, recaptchaKey]);

  // Cleanup verifier on unmount
  useEffect(() => {
    return () => {
      clearPhoneRecaptchaVerifier();
    };
  }, []);

  // Resend countdown timer
  useEffect(() => {
    if (!isOpen || step !== 'otp' || resendSeconds <= 0) return;
    const id = window.setInterval(() => {
      setResendSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, step, resendSeconds]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busy, onClose]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const formatted = normalizePhoneToE164(countryCode, localNumber);
    if (!formatted) {
      setError(t.phoneErrInvalidNumber);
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
      setStep('otp');
      setResendSeconds(RESEND_COOLDOWN_SEC);
      clearPhoneRecaptchaVerifier();
      verifierRef.current = null;
      window.setTimeout(() => otpInputRef.current?.focus(), 120);
    } catch (err) {
      setError(getFriendlyPhoneError(err, lang));
      // Refresh reCAPTCHA cleanly so user can retry immediately
      clearPhoneRecaptchaVerifier();
      verifierRef.current = null;
      setRecaptchaKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedOtp = otp.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setError(t.phoneErrInvalidOtp);
      return;
    }

    if (!confirmationRef.current) {
      setError(t.phoneErrExpiredOtp);
      setStep('phone');
      setRecaptchaKey((k) => k + 1);
      return;
    }

    setBusy(true);
    try {
      await verifyPhoneOtpCode(confirmationRef.current, cleanedOtp);
      onVerified();
      onClose();
    } catch (err) {
      setError(getFriendlyPhoneError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleBackToPhone = () => {
    if (busy) return;
    setError(null);
    setOtp('');
    confirmationRef.current = null;
    setResendSeconds(0);
    setStep('phone');
    setRecaptchaKey((k) => k + 1);
  };

  const handleDigitsOnlyPhone = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 12);
    setLocalNumber(digits);
    if (error) setError(null);
  };

  const handleDigitsOnlyOtp = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 6);
    setOtp(digits);
    if (error) setError(null);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="phone-otp-modal-title"
        >
          {/* Backdrop */}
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

          {/* Modal Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-white px-5 py-4 dark:border-slate-800 dark:from-slate-800/90 dark:via-slate-900 dark:to-slate-900">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs dark:bg-blue-600">
                  {step === 'phone' ? (
                    <Smartphone className="h-5 w-5" />
                  ) : (
                    <ShieldCheck className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2
                    id="phone-otp-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    {step === 'phone' ? t.phoneModalTitle : t.phoneOtpStepTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {step === 'phone' ? t.phoneModalSub : `${t.phoneOtpSentTo} ${e164Phone}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label={isHi ? 'बंद करें' : 'Close'}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="max-h-[calc(100vh-140px)] overflow-y-auto px-5 py-5">
              {step === 'phone' ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div>
                    <label
                      htmlFor="phone-auth-number"
                      className="mb-1.5 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      {t.phoneNumberLabel}
                    </label>
                    <div className="flex gap-2">
                      <select
                        aria-label={isHi ? 'देश कोड' : 'Country code'}
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="min-h-[44px] w-[108px] shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                          ref={phoneInputRef}
                          id="phone-auth-number"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          maxLength={12}
                          required
                          value={localNumber}
                          onChange={(e) => handleDigitsOnlyPhone(e.target.value)}
                          placeholder={t.phoneNumberPlaceholder}
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm font-semibold tracking-wider text-slate-900 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Live Firebase reCAPTCHA verification box */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {t.phoneCaptchaHint}
                    </p>
                    <div className="flex min-h-[78px] items-center justify-center overflow-x-auto">
                      <div id={RECAPTCHA_CONTAINER_ID} key={recaptchaKey} />
                    </div>
                    {recaptchaStatus === 'loading' && (
                      <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{isHi ? 'सुरक्षा जाँच लोड हो रही है...' : 'Loading verification...'}</span>
                      </p>
                    )}
                    {recaptchaStatus === 'error' && (
                      <button
                        type="button"
                        onClick={() => setRecaptchaKey((k) => k + 1)}
                        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{isHi ? 'कैप्चा फिर से लोड करें' : 'Reload verification'}</span>
                      </button>
                    )}
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="select-text whitespace-pre-line break-words rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy || localNumber.length < 7}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{t.phoneSendingOtp}</span>
                      </>
                    ) : (
                      <>
                        <Smartphone className="h-4 w-4" />
                        <span>{t.phoneSendOtpBtn}</span>
                      </>
                    )}
                  </button>

                  <p className="text-center text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.phoneAllFeaturesHint}
                  </p>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div>
                    <label
                      htmlFor="phone-auth-otp"
                      className="mb-1.5 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      {t.phoneOtpLabel}
                    </label>
                    <input
                      ref={otpInputRef}
                      id="phone-auth-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => handleDigitsOnlyOtp(e.target.value)}
                      placeholder="••••••"
                      className="min-h-[52px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 placeholder:text-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-600"
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="select-text whitespace-pre-line break-words rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy || otp.length !== 6}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{t.phoneVerifyingOtp}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t.phoneVerifyOtpBtn}</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleBackToPhone}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{t.phoneChangeNumberBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy || resendSeconds > 0}
                      onClick={handleBackToPhone}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:text-slate-400 disabled:hover:bg-transparent dark:text-blue-400 dark:hover:bg-blue-950/40 dark:disabled:text-slate-500"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>
                        {resendSeconds > 0
                          ? `${t.phoneResendIn} ${resendSeconds}s`
                          : t.phoneResendOtpBtn}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
