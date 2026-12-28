import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Moon,
  Phone,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  isOwnerAdminUser,
  OWNER_ADMIN_EMAIL,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  type AuthProviderKind,
} from '../firebase';
import {
  DEFAULT_APP_CONFIG,
  deleteDirectoryEntry,
  fetchAllAdminUserControls,
  fetchAllDirectoryEntries,
  saveGlobalAppConfig,
  setAdminUserControl,
  subscribeGlobalAppConfig,
  type AdminUserControl,
  type AnnouncementTone,
  type GlobalAppConfig,
  type UserDirectoryEntry,
  type UserPlatformKind,
} from '../lib/adminControl';
import { GoogleLogoIcon } from './GoogleAccountControl';
import { isSafeAvatarUrl } from '../lib/userProfile';

type AdminTab = 'overview' | 'users' | 'controls' | 'announcements';

const PROVIDER_META: Record<
  AuthProviderKind,
  { label: string; color: string; badgeClass: string }
> = {
  google: {
    label: 'Google',
    color: '#2563EB',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200',
  },
  password: {
    label: 'Email',
    color: '#7C3AED',
    badgeClass:
      'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-200',
  },
  phone: {
    label: 'Phone OTP',
    color: '#0891B2',
    badgeClass:
      'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-800/70 dark:bg-cyan-950/60 dark:text-cyan-200',
  },
  anonymous: {
    label: 'Guest',
    color: '#059669',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200',
  },
  other: {
    label: 'Other',
    color: '#64748B',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

const PLATFORM_LABEL: Record<UserPlatformKind, string> = {
  web: 'Web Browser',
  android_apk: 'Android APK',
  pwa: 'Installed PWA',
};

function formatDateTime(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatStudyHours(mins: number): string {
  if (!mins || mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function AdminConsoleApp() {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('lakshyastudy_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [entries, setEntries] = useState<UserDirectoryEntry[]>([]);
  const [controls, setControls] = useState<Record<string, AdminUserControl>>({});
  const [configDraft, setConfigDraft] = useState<Omit<GlobalAppConfig, 'updatedAtMs'>>({
    maintenanceMode: DEFAULT_APP_CONFIG.maintenanceMode,
    maintenanceMessage: DEFAULT_APP_CONFIG.maintenanceMessage,
    announcementEnabled: DEFAULT_APP_CONFIG.announcementEnabled,
    announcementTitle: DEFAULT_APP_CONFIG.announcementTitle,
    announcementBody: DEFAULT_APP_CONFIG.announcementBody,
    announcementTone: DEFAULT_APP_CONFIG.announcementTone,
    groupStudyEnabled: DEFAULT_APP_CONFIG.groupStudyEnabled,
    mockTestsEnabled: DEFAULT_APP_CONFIG.mockTestsEnabled,
    googleLoginEnabled: DEFAULT_APP_CONFIG.googleLoginEnabled,
    emailLoginEnabled: DEFAULT_APP_CONFIG.emailLoginEnabled,
    phoneLoginEnabled: DEFAULT_APP_CONFIG.phoneLoginEnabled,
    guestLoginEnabled: DEFAULT_APP_CONFIG.guestLoginEnabled,
  });
  const [savingConfig, setSavingConfig] = useState(false);

  // User filter state
  const [search, setSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | AuthProviderKind>('all');
  const [platformFilter, setPlatformFilter] = useState<'all' | UserPlatformKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'restricted'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'study' | 'streak' | 'joined'>('recent');

  // Selected user drawer state
  const [selectedUser, setSelectedUser] = useState<UserDirectoryEntry | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [userActionBusy, setUserActionBusy] = useState(false);
  const [deleteConfirmUid, setDeleteConfirmUid] = useState<string | null>(null);

  const isAdmin = isOwnerAdminUser(user);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('lakshyastudy_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [dark]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [dirRows, ctrlMap] = await Promise.all([
        fetchAllDirectoryEntries(),
        fetchAllAdminUserControls(),
      ]);
      setEntries(dirRows);
      setControls(ctrlMap);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load admin directory data.'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    loadAdminData();
    const unsubConfig = subscribeGlobalAppConfig((cfg) => {
      setConfigDraft({
        maintenanceMode: cfg.maintenanceMode,
        maintenanceMessage: cfg.maintenanceMessage,
        announcementEnabled: cfg.announcementEnabled,
        announcementTitle: cfg.announcementTitle,
        announcementBody: cfg.announcementBody,
        announcementTone: cfg.announcementTone,
        groupStudyEnabled: cfg.groupStudyEnabled,
        mockTestsEnabled: cfg.mockTestsEnabled,
        googleLoginEnabled: cfg.googleLoginEnabled,
        emailLoginEnabled: cfg.emailLoginEnabled,
        phoneLoginEnabled: cfg.phoneLoginEnabled,
        guestLoginEnabled: cfg.guestLoginEnabled,
      });
    });
    return () => unsubConfig();
  }, [isAdmin, loadAdminData]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogleAccount();
    } catch {
      setAuthError('Could not complete Google Sign-In. Please allow popups and try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutGoogleAccount();
      setEntries([]);
      setControls({});
      setSelectedUser(null);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveConfig = async (label: string) => {
    setSavingConfig(true);
    try {
      await saveGlobalAppConfig(configDraft);
      showToast(label);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to save app settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleOpenUserDrawer = (entry: UserDirectoryEntry) => {
    setSelectedUser(entry);
    setNoteDraft(controls[entry.uid]?.note || '');
    setDeleteConfirmUid(null);
  };

  const handleSaveUserStatus = async (status: 'active' | 'restricted') => {
    if (!selectedUser) return;
    setUserActionBusy(true);
    try {
      await setAdminUserControl({
        uid: selectedUser.uid,
        status,
        note: noteDraft,
      });
      setControls((prev) => ({
        ...prev,
        [selectedUser.uid]: {
          uid: selectedUser.uid,
          status,
          note: noteDraft.trim().slice(0, 240),
          updatedAtMs: Date.now(),
        },
      }));
      showToast(
        status === 'restricted'
          ? `Restricted access for ${selectedUser.displayName}`
          : `Restored access for ${selectedUser.displayName}`
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update user control.');
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleSaveUserNoteOnly = async () => {
    if (!selectedUser) return;
    const currentStatus = controls[selectedUser.uid]?.status || 'active';
    await handleSaveUserStatus(currentStatus);
  };

  const handleDeleteEntry = async (uid: string) => {
    setUserActionBusy(true);
    try {
      await deleteDirectoryEntry(uid);
      setEntries((prev) => prev.filter((row) => row.uid !== uid));
      setSelectedUser(null);
      setDeleteConfirmUid(null);
      showToast('Directory entry removed.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to delete directory entry.');
    } finally {
      setUserActionBusy(false);
    }
  };

  // KPI & Chart Analytics
  const analytics = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    let active24h = 0;
    let active7d = 0;
    let totalStudyMinutes = 0;
    let restrictedCount = 0;

    const providerCounts: Record<AuthProviderKind, number> = {
      google: 0,
      password: 0,
      phone: 0,
      anonymous: 0,
      other: 0,
    };
    const platformCounts: Record<UserPlatformKind, number> = {
      web: 0,
      android_apk: 0,
      pwa: 0,
    };

    for (const row of entries) {
      if (row.lastActiveAtMs && now - row.lastActiveAtMs <= dayMs) active24h += 1;
      if (row.lastActiveAtMs && now - row.lastActiveAtMs <= 7 * dayMs) active7d += 1;
      totalStudyMinutes += row.totalStudyMinutes || 0;
      if (controls[row.uid]?.status === 'restricted') restrictedCount += 1;
      providerCounts[row.authProvider] = (providerCounts[row.authProvider] || 0) + 1;
      platformCounts[row.platform] = (platformCounts[row.platform] || 0) + 1;
    }

    const providerChart = (['google', 'password', 'phone', 'anonymous'] as AuthProviderKind[]).map(
      (key) => ({
        name: PROVIDER_META[key].label,
        count: providerCounts[key],
        color: PROVIDER_META[key].color,
      })
    );

    const platformChart = [
      { name: 'Web Browser', count: platformCounts.web, color: '#3B82F6' },
      { name: 'Android APK', count: platformCounts.android_apk, color: '#10B981' },
      { name: 'Installed PWA', count: platformCounts.pwa, color: '#8B5CF6' },
    ];

    return {
      totalUsers: entries.length,
      active24h,
      active7d,
      totalStudyHours: Math.round((totalStudyMinutes / 60) * 10) / 10,
      restrictedCount,
      providerChart,
      platformChart,
    };
  }, [entries, controls]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = entries.filter((row) => {
      const status = controls[row.uid]?.status || 'active';
      if (providerFilter !== 'all' && row.authProvider !== providerFilter) return false;
      if (platformFilter !== 'all' && row.platform !== platformFilter) return false;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.displayName.toLowerCase().includes(q) ||
        row.targetExam.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.phoneNumber.toLowerCase().includes(q) ||
        row.contactHint.toLowerCase().includes(q) ||
        row.authProvider.toLowerCase().includes(q) ||
        row.uid.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'study':
          return b.totalStudyMinutes - a.totalStudyMinutes;
        case 'streak':
          return b.currentStreak - a.currentStreak;
        case 'joined':
          return b.createdAtMs - a.createdAtMs;
        default:
          return b.lastActiveAtMs - a.lastActiveAtMs;
      }
    });
    return list;
  }, [entries, controls, search, providerFilter, platformFilter, statusFilter, sortBy]);

  const handleExportCsv = () => {
    const headers = [
      'Name',
      'Email',
      'Phone Number',
      'Target Exam',
      'Sign-In Method',
      'Platform',
      'Language',
      'Study Minutes',
      'Streak (Days)',
      'Status',
      'Last Active',
      'UID Prefix',
    ];
    const lines = [headers.join(',')];
    for (const row of filteredEntries) {
      const status = controls[row.uid]?.status || 'active';
      lines.push(
        [
          row.displayName,
          row.email || '',
          row.phoneNumber || '',
          row.targetExam,
          PROVIDER_META[row.authProvider].label,
          PLATFORM_LABEL[row.platform],
          row.language.toUpperCase(),
          row.totalStudyMinutes,
          row.currentStreak,
          status,
          formatDateTime(row.lastActiveAtMs),
          row.uid.slice(0, 10),
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lakshyastudy-users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredEntries.length} users (with email & phone) to CSV.`);
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
      </div>
    );
  }

  // Dedicated Admin Login Gate
  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-blue-600">
              <Shield className="h-6 w-6" />
            </div>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
          <h1 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            LakshyaStudy Admin Console
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Owner-only workspace to monitor privacy-safe user activity, manage account access, toggle
            sign-in methods, and broadcast live announcements.
          </p>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            <p className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              Restricted to verified owner account
            </p>
            <p className="mt-1 font-mono text-[11px]">{OWNER_ADMIN_EMAIL}</p>
          </div>

          {authError && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={authBusy}
            onClick={handleSignIn}
            className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {authBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <GoogleLogoIcon className="h-4 w-4 shrink-0" />
            )}
            <span>Sign in with Owner Google Account</span>
          </button>

          <a
            href="/"
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <span>Return to Student App</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  // Authenticated non-owner access denied screen
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-7 shadow-xl dark:border-rose-900/60 dark:bg-slate-900">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
            Admin Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            You are signed in as{' '}
            <strong className="text-slate-900 dark:text-slate-200">
              {user.email || user.phoneNumber || 'Guest session'}
            </strong>
            . This console is locked exclusively to the platform owner account.
          </p>
          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={handleSignOut}
              disabled={authBusy}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
            <a
              href="/"
              className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <span>Student App</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-blue-600">
              <Shield className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                LakshyaStudy Admin
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Privacy-Safe Platform Control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAdminData}
              disabled={loading}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <a
              href="/"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <span className="hidden sm:inline">Open App</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle dark mode"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={authBusy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Nav Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {[
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'users', label: `Users (${analytics.totalUsers})`, icon: Users },
            { id: 'controls', label: 'App Controls', icon: Settings2 },
            { id: 'announcements', label: 'Announcements', icon: Megaphone },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AdminTab)}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
          >
            <span>{loadError}</span>
            <button type="button" onClick={() => setLoadError(null)} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Privacy & Access Notice */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            <strong>Owner-Only Contact Access:</strong> Full email addresses, phone numbers, and
            profile photos are visible exclusively to the verified owner account (
            <span className="font-mono">{OWNER_ADMIN_EMAIL}</span>). Passwords, private notes, and
            doubts are never stored.
          </span>
        </div>

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <KpiCard
                label="Total Users"
                value={String(analytics.totalUsers)}
                sub={`${analytics.restrictedCount} restricted`}
                icon={Users}
                tone="blue"
              />
              <KpiCard
                label="Active Last 24h"
                value={String(analytics.active24h)}
                sub={`${analytics.active7d} in last 7 days`}
                icon={Activity}
                tone="emerald"
              />
              <KpiCard
                label="Total Study Hours"
                value={`${analytics.totalStudyHours}h`}
                sub="Across all accounts"
                icon={Clock}
                tone="violet"
              />
              <KpiCard
                label="Maintenance Mode"
                value={configDraft.maintenanceMode ? 'ON' : 'OFF'}
                sub={configDraft.announcementEnabled ? 'Banner active' : 'No active banner'}
                icon={AlertTriangle}
                tone={configDraft.maintenanceMode ? 'rose' : 'slate'}
              />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Sign-In Methods Used
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  See which authentication providers students rely on most
                </p>
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.providerChart} layout="vertical" margin={{ left: 12, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={dark ? '#1E293B' : '#E2E8F0'} horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: dark ? '#94A3B8' : '#475569' }} />
                      <YAxis type="category" dataKey="name" width={78} tick={{ fontSize: 12, fill: dark ? '#E2E8F0' : '#0F172A' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: dark ? '#0F172A' : '#FFFFFF',
                          borderColor: dark ? '#334155' : '#E2E8F0',
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={24}>
                        {analytics.providerChart.map((item) => (
                          <Cell key={item.name} fill={item.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Platform Breakdown
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Distribution across Web Browser, Android APK, and Installed PWA
                </p>
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.platformChart} margin={{ left: -12, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={dark ? '#1E293B' : '#E2E8F0'} vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: dark ? '#E2E8F0' : '#0F172A' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: dark ? '#94A3B8' : '#475569' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: dark ? '#0F172A' : '#FFFFFF',
                          borderColor: dark ? '#334155' : '#E2E8F0',
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={44}>
                        {analytics.platformChart.map((item) => (
                          <Cell key={item.name} fill={item.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Recently Active Users
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('users')}
                  className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  View all →
                </button>
              </div>
              {entries.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No users recorded yet. As students sign in with Google, Email, Phone OTP, or
                  Guest, they will appear here automatically.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {entries.slice(0, 6).map((row) => (
                    <div
                      key={row.uid}
                      onClick={() => handleOpenUserDrawer(row)}
                      className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar name={row.displayName} photoDataUrl={row.photoDataUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {row.displayName}{' '}
                            <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                              {row.targetExam || 'No exam set'}
                            </span>
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                            {row.email || row.phoneNumber || row.contactHint} ·{' '}
                            {PLATFORM_LABEL[row.platform]} · Active{' '}
                            {formatDateTime(row.lastActiveAtMs)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${PROVIDER_META[row.authProvider].badgeClass}`}
                      >
                        {PROVIDER_META[row.authProvider].label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* USERS TAB */}
        {tab === 'users' && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, email, phone number, exam, or UID..."
                  className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Filter by provider"
                  value={providerFilter}
                  onChange={(e) => setProviderFilter(e.target.value as 'all' | AuthProviderKind)}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="all">All Methods</option>
                  <option value="google">Google</option>
                  <option value="password">Email</option>
                  <option value="phone">Phone OTP</option>
                  <option value="anonymous">Guest</option>
                </select>
                <select
                  aria-label="Filter by platform"
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value as 'all' | UserPlatformKind)}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="all">All Platforms</option>
                  <option value="web">Web Browser</option>
                  <option value="android_apk">Android APK</option>
                  <option value="pwa">Installed PWA</option>
                </select>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'restricted')}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="restricted">Restricted</option>
                </select>
                <select
                  aria-label="Sort users"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'study' | 'streak' | 'joined')}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="recent">Sort: Last Active</option>
                  <option value="study">Sort: Study Time</option>
                  <option value="streak">Sort: Streak</option>
                  <option value="joined">Sort: Joined Date</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredEntries.length === 0}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              {filteredEntries.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  {loading ? 'Loading users...' : 'No matching users found.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-950/70 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Email &amp; Phone</th>
                        <th className="px-4 py-3">Login Method</th>
                        <th className="px-4 py-3">Platform</th>
                        <th className="px-4 py-3">Study / Streak</th>
                        <th className="px-4 py-3">Last Active</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Control</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredEntries.map((row) => {
                        const status = controls[row.uid]?.status || 'active';
                        return (
                          <tr
                            key={row.uid}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <UserAvatar
                                  name={row.displayName}
                                  photoDataUrl={row.photoDataUrl}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900 dark:text-white">
                                    {row.displayName}
                                  </p>
                                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {row.targetExam || 'No exam set'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="space-y-0.5 text-[11px]">
                                <p className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                                  <Mail className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
                                  <span className="truncate max-w-[190px]" title={row.email || ''}>
                                    {row.email || '—'}
                                  </span>
                                </p>
                                <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                  <Phone className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                  <span className="font-mono whitespace-nowrap">
                                    {row.phoneNumber || '—'}
                                  </span>
                                </p>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${PROVIDER_META[row.authProvider].badgeClass}`}
                              >
                                {PROVIDER_META[row.authProvider].label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                              <span className="inline-flex items-center gap-1">
                                {row.platform === 'android_apk' && (
                                  <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
                                )}
                                {PLATFORM_LABEL[row.platform]}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                              {formatStudyHours(row.totalStudyMinutes)} · {row.currentStreak}d
                            </td>
                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                              {formatDateTime(row.lastActiveAtMs)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                  status === 'restricted'
                                    ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300'
                                }`}
                              >
                                {status === 'restricted' ? 'Restricted' : 'Active'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleOpenUserDrawer(row)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                              >
                                Manage
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* APP CONTROLS TAB */}
        {tab === 'controls' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Sign-In Method Switches
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Instantly show or hide login methods in the Student App (no rebuild needed)
                </p>
              </div>
              <ToggleRow
                label="Google Sign-In"
                description="Primary sign-in via Google accounts (Web & APK SHA-1)"
                checked={configDraft.googleLoginEnabled}
                onChange={(v) => setConfigDraft((p) => ({ ...p, googleLoginEnabled: v }))}
              />
              <ToggleRow
                label="Email & Password Login"
                description="Create account, sign in, and password reset emails"
                checked={configDraft.emailLoginEnabled}
                onChange={(v) => setConfigDraft((p) => ({ ...p, emailLoginEnabled: v }))}
              />
              <ToggleRow
                label="Guest Login (No Password)"
                description="1-click instant access for Web & Android APK users"
                checked={configDraft.guestLoginEnabled}
                onChange={(v) => setConfigDraft((p) => ({ ...p, guestLoginEnabled: v }))}
              />
              <ToggleRow
                label="Mobile Number OTP"
                description="Requires Phone provider + Blaze SMS enabled in Firebase Console"
                checked={configDraft.phoneLoginEnabled}
                onChange={(v) => setConfigDraft((p) => ({ ...p, phoneLoginEnabled: v }))}
              />
            </section>

            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Feature & Maintenance Controls
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Remotely pause sections or display a maintenance notice live
                </p>
              </div>
              <ToggleRow
                label="Group Study Rooms"
                description="Allow students to join and create competitive live study rooms"
                checked={configDraft.groupStudyEnabled}
                onChange={(v) => setConfigDraft((p) => ({ ...p, groupStudyEnabled: v }))}
              />
              <ToggleRow
                label="SSC Mock Test Platform"
                description="Enable timed CBT mock exams for students"
                checked={configDraft.mockTestsEnabled}
                onChange={(v) => setConfigDraft((p) => ({ ...p, mockTestsEnabled: v }))}
              />
              <ToggleRow
                label="Maintenance Mode"
                description="Shows a polite maintenance banner across the student app"
                checked={configDraft.maintenanceMode}
                onChange={(v) => setConfigDraft((p) => ({ ...p, maintenanceMode: v }))}
                danger
              />
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Maintenance Message
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={configDraft.maintenanceMessage}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </section>

            <div className="lg:col-span-2 flex justify-end">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveConfig('App controls published live to all users!')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {savingConfig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>Save & Publish Controls</span>
              </button>
            </div>
          </div>
        )}

        {/* ANNOUNCEMENTS TAB */}
        {tab === 'announcements' && (
          <div className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Live Broadcast Banner
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Display a real-time notice at the top of the student app for every active user
              </p>
            </div>

            <ToggleRow
              label="Show Announcement Banner"
              description="Immediately pushes the banner below to all connected devices"
              checked={configDraft.announcementEnabled}
              onChange={(v) => setConfigDraft((p) => ({ ...p, announcementEnabled: v }))}
            />

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Banner Tone
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['info', 'success', 'warning'] as AnnouncementTone[]).map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => setConfigDraft((p) => ({ ...p, announcementTone: tone }))}
                    className={`min-h-[38px] rounded-xl border text-xs font-semibold capitalize transition-colors ${
                      configDraft.announcementTone === tone
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {tone}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Title
              </label>
              <input
                type="text"
                maxLength={100}
                value={configDraft.announcementTitle}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, announcementTitle: e.target.value }))
                }
                placeholder="e.g. New Mock Tests Live!"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Message
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={configDraft.announcementBody}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, announcementBody: e.target.value }))
                }
                placeholder="Share updates, exam reminders, or login instructions..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Live Preview */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Preview in Student App
              </p>
              <div
                className={`rounded-xl border px-4 py-3 text-xs ${
                  configDraft.announcementTone === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200'
                    : configDraft.announcementTone === 'success'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200'
                }`}
              >
                <p className="font-bold">
                  {configDraft.announcementTitle || 'Announcement Title'}
                </p>
                <p className="mt-0.5 opacity-90">
                  {configDraft.announcementBody || 'Your broadcast message appears here.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => handleSaveConfig('Announcement updated live!')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {savingConfig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
                <span>Publish Announcement</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Per-User Management Drawer */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar
                  name={selectedUser.displayName}
                  photoDataUrl={selectedUser.photoDataUrl}
                  size="lg"
                />
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                    {selectedUser.displayName}
                  </h3>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {PROVIDER_META[selectedUser.authProvider].label} ·{' '}
                    {selectedUser.targetExam || 'No exam set'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close drawer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Contact Details (Admin-Only) */}
              <div className="space-y-2 rounded-xl border border-blue-200/70 bg-blue-50/40 p-3.5 dark:border-blue-900/50 dark:bg-blue-950/25">
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                  Contact Details (Owner Only)
                </p>
                <CopyableContactRow
                  icon={Mail}
                  label="Email"
                  value={selectedUser.email}
                  onCopied={() => showToast('Email copied to clipboard!')}
                />
                <CopyableContactRow
                  icon={Phone}
                  label="Phone"
                  value={selectedUser.phoneNumber}
                  mono
                  onCopied={() => showToast('Phone number copied to clipboard!')}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <InfoBox label="Target Exam" value={selectedUser.targetExam || 'Not set'} />
                <InfoBox label="Platform" value={PLATFORM_LABEL[selectedUser.platform]} />
                <InfoBox label="Study Time" value={formatStudyHours(selectedUser.totalStudyMinutes)} />
                <InfoBox label="Current Streak" value={`${selectedUser.currentStreak} days`} />
                <InfoBox label="Language" value={selectedUser.language.toUpperCase()} />
                <InfoBox label="UID Prefix" value={selectedUser.uid.slice(0, 12)} />
                <InfoBox label="Joined" value={formatDateTime(selectedUser.createdAtMs)} />
                <InfoBox label="Last Active" value={formatDateTime(selectedUser.lastActiveAtMs)} />
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  Private Admin Note (only you see this)
                </label>
                <textarea
                  rows={3}
                  maxLength={240}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Optional moderation note..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={userActionBusy}
                  onClick={handleSaveUserNoteOnly}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Note</span>
                </button>
              </div>

              <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Account Access Control
                </p>
                {(controls[selectedUser.uid]?.status || 'active') === 'restricted' ? (
                  <button
                    type="button"
                    disabled={userActionBusy}
                    onClick={() => handleSaveUserStatus('active')}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Restore User Access</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={userActionBusy}
                    onClick={() => handleSaveUserStatus('restricted')}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    <Ban className="h-4 w-4" />
                    <span>Restrict User Access</span>
                  </button>
                )}

                {deleteConfirmUid === selectedUser.uid ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/40">
                    <p className="font-semibold text-rose-800 dark:text-rose-200">
                      Remove this user from the directory list?
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        disabled={userActionBusy}
                        onClick={() => handleDeleteEntry(selectedUser.uid)}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmUid(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmUid(selectedUser.uid)}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove Directory Entry</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'blue' | 'emerald' | 'violet' | 'rose' | 'slate';
}) {
  const toneClass =
    tone === 'blue'
      ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
      : tone === 'emerald'
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
        : tone === 'violet'
          ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
          : tone === 'rose'
            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${toneClass}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{sub}</p>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  danger = false,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/50">
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900 dark:text-white">{label}</p>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked
            ? danger
              ? 'bg-rose-600'
              : 'bg-blue-600'
            : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/50">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 truncate font-semibold text-slate-900 dark:text-slate-100">{value}</p>
    </div>
  );
}

function UserAvatar({
  name,
  photoDataUrl,
  size = 'sm',
}: {
  name: string;
  photoDataUrl?: string;
  size?: 'sm' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const src = !failed && isSafeAvatarUrl(photoDataUrl) ? photoDataUrl : '';
  const initial = (name || 'U').trim().charAt(0).toUpperCase();
  const dim = size === 'lg' ? 'h-12 w-12 text-base' : 'h-8 w-8 text-xs';

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700`}
      />
    );
  }
  return (
    <div
      className={`flex ${dim} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-700 to-indigo-600 font-bold text-white`}
    >
      {initial}
    </div>
  );
}

function CopyableContactRow({
  icon: Icon,
  label,
  value,
  mono = false,
  onCopied,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string;
  mono?: boolean;
  onCopied: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const cleaned = (value || '').trim();

  const handleCopy = async () => {
    if (!cleaned) return;
    try {
      await navigator.clipboard.writeText(cleaned);
      setCopied(true);
      onCopied();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/80 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {label}
          </p>
          <p
            className={`truncate text-xs font-semibold text-slate-900 dark:text-slate-100 ${
              mono ? 'font-mono' : ''
            }`}
          >
            {cleaned || 'Not provided'}
          </p>
        </div>
      </div>
      {cleaned && (
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${label}`}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      )}
    </div>
  );
}
