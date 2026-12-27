import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gift,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import type { Language, StreakStats, UserProfile } from '../types';
import {
  computeDisciplineAnalytics,
  DISCIPLINE_RANKS,
  loadDisciplineState,
  saveDisciplineState,
  type DisciplineCategory,
  type DisciplineDayEntry,
  type DisciplineRule,
  type DisciplineState,
  type DisciplineStatus,
  type PersonalRewardPerk,
} from '../lib/disciplineStorage';
import {
  createId,
  formatReadableDate,
  getLocalDateKey,
  offsetDateKey,
} from '../lib/studyStorage';

type DisciplineInnerTab = 'checkin' | 'trends' | 'perks';

interface DisciplineViewProps {
  lang: Language;
  studyStats: StreakStats;
  userProfile?: UserProfile | null;
}

const CATEGORY_LABELS: Record<DisciplineCategory, { en: string; hi: string; text: string }> = {
  study: { en: 'Study', hi: 'पढ़ाई', text: 'text-blue-700' },
  focus: { en: 'Focus', hi: 'फोकस', text: 'text-violet-700' },
  health: { en: 'Health', hi: 'स्वास्थ्य', text: 'text-emerald-700' },
  mindset: { en: 'Mindset', hi: 'माइंडसेट', text: 'text-amber-700' },
};

export function DisciplineView({ lang, studyStats, userProfile }: DisciplineViewProps) {
  const isHi = lang === 'hi';
  const todayKey = getLocalDateKey();

  const [state, setState] = useState<DisciplineState>(loadDisciplineState);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [innerTab, setInnerTab] = useState<DisciplineInnerTab>('checkin');

  // Add custom rule state
  const [addRuleOpen, setAddRuleOpen] = useState(false);
  const [newRuleText, setNewRuleText] = useState('');
  const [newRuleCategory, setNewRuleCategory] = useState<DisciplineCategory>('study');

  // Add personal reward state
  const [addRewardOpen, setAddRewardOpen] = useState(false);
  const [newRewardTitle, setNewRewardTitle] = useState('');
  const [newRewardGoalType, setNewRewardGoalType] = useState<'streak' | 'xp' | 'perfectDays'>('streak');
  const [newRewardGoalValue, setNewRewardGoalValue] = useState('5');
  const [rewardToast, setRewardToast] = useState<string | null>(null);

  useEffect(() => {
    saveDisciplineState(state);
  }, [state]);

  useEffect(() => {
    if (!rewardToast) return;
    const t = window.setTimeout(() => setRewardToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [rewardToast]);

  const analytics = useMemo(
    () => computeDisciplineAnalytics(state, studyStats, selectedDate),
    [state, studyStats, selectedDate]
  );

  const activeEntry: DisciplineDayEntry = state.logs[selectedDate] || {
    date: selectedDate,
    statuses: {},
    missReasons: {},
    biggestWin: '',
    distractionFix: '',
    updatedAt: new Date().toISOString(),
  };

  const updateDayEntry = (updater: (entry: DisciplineDayEntry) => DisciplineDayEntry) => {
    setState((prev) => {
      const existing: DisciplineDayEntry = prev.logs[selectedDate] || {
        date: selectedDate,
        statuses: {},
        missReasons: {},
        biggestWin: '',
        distractionFix: '',
        updatedAt: new Date().toISOString(),
      };
      const next = {
        ...updater(existing),
        date: selectedDate,
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        logs: {
          ...prev.logs,
          [selectedDate]: next,
        },
      };
    });
  };

  const handleSetRuleStatus = (ruleId: string, nextStatus: DisciplineStatus) => {
    updateDayEntry((entry) => {
      const cur = entry.statuses[ruleId];
      const finalStatus: DisciplineStatus = cur === nextStatus ? 'pending' : nextStatus;
      return {
        ...entry,
        statuses: {
          ...entry.statuses,
          [ruleId]: finalStatus,
        },
      };
    });
  };

  const handleChangeMissReason = (ruleId: string, reason: string) => {
    updateDayEntry((entry) => ({
      ...entry,
      missReasons: {
        ...entry.missReasons,
        [ruleId]: reason,
      },
    }));
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newRuleText.trim();
    if (!cleaned) return;
    const rule: DisciplineRule = {
      id: createId('drule'),
      labelEn: cleaned,
      labelHi: cleaned,
      category: newRuleCategory,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      rules: [...prev.rules, rule],
    }));
    setNewRuleText('');
    setAddRuleOpen(false);
  };

  const handleDeleteRule = (ruleId: string) => {
    setState((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== ruleId),
    }));
  };

  const handleAddPersonalReward = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newRewardTitle.trim();
    const val = Math.max(1, Math.min(10000, Math.round(Number(newRewardGoalValue) || 1)));
    if (!cleaned) return;
    const reward: PersonalRewardPerk = {
      id: createId('rwd'),
      title: cleaned,
      goalType: newRewardGoalType,
      goalValue: val,
      claimed: false,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      rewards: [reward, ...prev.rewards],
    }));
    setNewRewardTitle('');
    setAddRewardOpen(false);
  };

  const handleClaimReward = (reward: PersonalRewardPerk) => {
    setState((prev) => ({
      ...prev,
      rewards: prev.rewards.map((r) =>
        r.id === reward.id
          ? { ...r, claimed: !r.claimed, claimedAt: !r.claimed ? new Date().toISOString() : undefined }
          : r
      ),
    }));
    if (!reward.claimed) {
      setRewardToast(
        isHi
          ? `बधाई हो! आपने "${reward.title}" रिवॉर्ड अनलॉक और क्लेम कर लिया।`
          : `Well earned! You claimed "${reward.title}".`
      );
    }
  };

  const handleDeleteReward = (rewardId: string) => {
    setState((prev) => ({
      ...prev,
      rewards: prev.rewards.filter((r) => r.id !== rewardId),
    }));
  };

  const didRules = state.rules.filter((r) => activeEntry.statuses[r.id] === 'done');
  const missedRules = state.rules.filter((r) => activeEntry.statuses[r.id] === 'missed');

  const isFutureDate = selectedDate > todayKey;

  const getRewardProgress = (r: PersonalRewardPerk): { current: number; pct: number; ready: boolean } => {
    const current =
      r.goalType === 'streak'
        ? Math.max(analytics.currentStreak, analytics.bestStreak)
        : r.goalType === 'xp'
          ? analytics.totalXp
          : analytics.perfectDaysCount;
    const pct = Math.min(100, Math.round((current / Math.max(1, r.goalValue)) * 100));
    return { current, pct, ready: current >= r.goalValue };
  };

  const trendBadge =
    analytics.trend === 'improving'
      ? {
          icon: TrendingUp,
          text: isHi
            ? `सुधार हो रहा है (${analytics.deltaPct !== null ? `+${analytics.deltaPct}%` : ''})`
            : `Improving (${analytics.deltaPct !== null ? `+${analytics.deltaPct}%` : ''})`,
          cls: 'text-emerald-700',
          bgCls: 'bg-emerald-50 border-emerald-200',
        }
      : analytics.trend === 'declining'
        ? {
            icon: TrendingDown,
            text: isHi
              ? `थोड़ा फोकस बढ़ाएं (${analytics.deltaPct !== null ? `${analytics.deltaPct}%` : ''})`
              : `Needs Focus (${analytics.deltaPct !== null ? `${analytics.deltaPct}%` : ''})`,
            cls: 'text-rose-700',
            bgCls: 'bg-rose-50 border-rose-200',
          }
        : analytics.trend === 'steady'
          ? {
              icon: Minus,
              text: isHi ? 'स्थिर प्रगति (Steady)' : 'Holding Steady',
              cls: 'text-blue-700',
              bgCls: 'bg-blue-50 border-blue-200',
            }
          : {
              icon: Sparkles,
              text: isHi ? 'आज का चेक-इन शुरू करें' : 'Log 2+ days to track trend',
              cls: 'text-indigo-700',
              bgCls: 'bg-indigo-50 border-indigo-200',
            };
  const TrendIcon = trendBadge.icon;

  return (
    <div className="space-y-6">
      {/* Top Discipline Hero Scoreboard */}
      <section className="overflow-hidden rounded-xl border border-emerald-200/80 bg-white shadow-xs">
        <div className="bg-gradient-to-r from-emerald-50/85 via-teal-50/45 to-white px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-800">
                <span>
                  {isHi ? `लेवल ${analytics.rank.level}` : `Level ${analytics.rank.level}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{isHi ? analytics.rank.titleHi : analytics.rank.titleEn}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{analytics.totalXp} XP</span>
              </div>
              <h2 className="mt-1 flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
                <span>
                  {userProfile?.name
                    ? isHi
                      ? `${userProfile.name} का अनुशासन ट्रैकर`
                      : `${userProfile.name}'s Discipline Tracker`
                    : isHi
                      ? 'डेली अनुशासन और प्रगति ट्रैकर'
                      : 'Daily Discipline & Focus Tracker'}
                </span>
              </h2>
              <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                {isHi
                  ? 'आज आपने क्या किया और क्या नहीं किया — ईमानदारी से ट्रैक करें, सुधार देखें और रिवॉर्ड अनलॉक करें'
                  : 'Honestly log what you did and didn’t do today, verify if you’re improving, and unlock focus perks'}
              </p>
            </div>

            {/* Live Improvement Verdict */}
            <div
              className={`inline-flex shrink-0 items-center gap-2 self-start rounded-xl border px-3.5 py-2 text-xs font-semibold ${trendBadge.bgCls} ${trendBadge.cls}`}
            >
              <TrendIcon className="h-4 w-4 shrink-0" />
              <span>{trendBadge.text}</span>
            </div>
          </div>

          {/* 4-Column Compact Metrics Strip */}
          <div className="mt-5 grid grid-cols-2 divide-x divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 bg-white/85 sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {selectedDate === todayKey
                  ? isHi ? 'आज का स्कोर' : "Today's Score"
                  : isHi ? 'दिन का स्कोर' : 'Day Score'}
              </p>
              <p className="mt-0.5 font-mono-num text-xl font-bold text-emerald-700">
                {analytics.todayScore}%
              </p>
            </div>

            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {isHi ? 'अनुशासन स्ट्रीक' : 'Discipline Streak'}
              </p>
              <p className="mt-0.5 flex items-center gap-1 font-mono-num text-xl font-bold text-amber-700">
                <span className="relative flex h-4 w-4 items-center justify-center">
                  {analytics.currentStreak > 0 && (
                    <span
                      aria-hidden="true"
                      className="flame-halo-active pointer-events-none absolute inset-0 rounded-full bg-amber-400/35 blur-[4px]"
                    />
                  )}
                  <Flame
                    className={`relative h-4 w-4 ${
                      analytics.currentStreak > 0
                        ? 'flame-pulse-active fill-amber-400/25 text-amber-500'
                        : 'text-amber-400'
                    }`}
                  />
                </span>
                {analytics.currentStreak}
                <span className="text-xs font-medium text-slate-500">
                  {isHi ? 'दिन' : 'd'}
                </span>
              </p>
            </div>

            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {isHi ? 'किया / नहीं किया' : "Did / Didn't Do"}
              </p>
              <p className="mt-0.5 font-mono-num text-xl font-bold text-slate-900">
                <span className="text-emerald-700">{analytics.todayDone}</span>
                <span className="mx-1 text-sm text-slate-400">/</span>
                <span className="text-rose-600">{analytics.todayMissed}</span>
              </p>
            </div>

            <div className="px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500">
                {isHi ? 'अनलॉक पर्क्स' : 'Perks Unlocked'}
              </p>
              <p className="mt-0.5 font-mono-num text-xl font-bold text-indigo-700">
                {analytics.unlockedPerksCount}
                <span className="text-xs font-medium text-slate-500">
                  {' '}/ {analytics.perks.length}
                </span>
              </p>
            </div>
          </div>

          {/* Rank XP Progress Bar */}
          <div className="mt-3.5">
            <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
              <span>
                {isHi
                  ? `रैंक प्रगति: ${analytics.rank.titleHi}`
                  : `Rank Progress: ${analytics.rank.titleEn}`}
              </span>
              <span className="font-mono-num">
                {analytics.rank.nextXp
                  ? `${analytics.totalXp} / ${analytics.rank.nextXp} XP`
                  : isHi
                    ? 'अधिकतम रैंक प्राप्त!'
                    : 'Max Rank Achieved!'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${analytics.rankProgressPct}%` }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600"
              />
            </div>
          </div>
        </div>

        {/* Segmented Inner Tabs */}
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-t border-slate-100 bg-slate-50/70 px-4 py-2 sm:px-6">
          {(
            [
              { id: 'checkin', icon: CheckCircle2, label: isHi ? 'आज का चेक-इन' : "Today's Check-In" },
              { id: 'trends', icon: TrendingUp, label: isHi ? 'क्या सुधार हो रहा है?' : 'Am I Improving?' },
              { id: 'perks', icon: Gift, label: isHi ? 'पर्क्स व रिवॉर्ड्स' : 'Perks & Rewards' },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = innerTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInnerTab(tab.id)}
                className={`relative z-10 inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  active ? 'text-emerald-800' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="disciplineInnerTabPill"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                    className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-white shadow-xs"
                  />
                )}
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Reward Claim Toast */}
      <AnimatePresence>
        {rewardToast && (
          <motion.div
            key="reward-claimed-toast"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50/50 to-white px-5 py-3 shadow-xs"
          >
            <div className="flex items-center gap-2.5 text-xs font-semibold text-amber-900 sm:text-sm">
              <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{rewardToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setRewardToast(null)}
              aria-label="Close"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {/* ==================== TAB 1: TODAY'S CHECK-IN ==================== */}
        {innerTab === 'checkin' && (
          <motion.div
            key="disc-tab-checkin"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {/* Date Bar + Add Custom Rule */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDate(offsetDateKey(selectedDate, -1))}
                  aria-label="Previous day"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[140px] text-center text-sm font-semibold text-slate-900">
                  {formatReadableDate(selectedDate, lang)}
                </span>
                <button
                  type="button"
                  disabled={selectedDate >= todayKey}
                  onClick={() => setSelectedDate(offsetDateKey(selectedDate, 1))}
                  aria-label="Next day"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                {selectedDate !== todayKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayKey)}
                    className="ml-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    {isHi ? 'आज' : 'Today'}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setAddRuleOpen((prev) => !prev)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                {isHi ? 'नया नियम जोड़ें' : 'Add Habit / Rule'}
              </button>
            </div>

            {/* Inline Add Custom Rule Form */}
            <AnimatePresence>
              {addRuleOpen && (
                <motion.form
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  onSubmit={handleAddRule}
                  className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 min-w-0">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {isHi ? 'अपना अनुशासन नियम लिखें' : 'Your Discipline Rule / Daily Habit'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={newRuleText}
                      onChange={(e) => setNewRuleText(e.target.value)}
                      placeholder={
                        isHi
                          ? 'जैसे: 3 लीटर पानी पिया / अख़बार पढ़ा / कोई जंक फ़ूड नहीं'
                          : 'e.g. No Instagram after 9 PM / Read 20 pages / Drink 3L water'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div className="sm:w-36">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {isHi ? 'श्रेणी' : 'Category'}
                    </label>
                    <select
                      value={newRuleCategory}
                      onChange={(e) => setNewRuleCategory(e.target.value as DisciplineCategory)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="study">{isHi ? 'पढ़ाई' : 'Study'}</option>
                      <option value="focus">{isHi ? 'फोकस' : 'Focus'}</option>
                      <option value="health">{isHi ? 'स्वास्थ्य' : 'Health'}</option>
                      <option value="mindset">{isHi ? 'माइंडसेट' : 'Mindset'}</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="min-h-[38px] rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                    >
                      {isHi ? 'जोड़ें' : 'Add'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddRuleOpen(false)}
                      className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      {isHi ? 'बंद' : 'Cancel'}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Daily Checklist: Did vs Didn't Do */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <h3 className="text-sm font-bold text-slate-900">
                  {isHi
                    ? 'आज के अनुशासन नियम (ईमानदारी से चुनें)'
                    : 'Daily Discipline Checklist (Be Honest)'}
                </h3>
                <span className="text-xs font-medium text-slate-500 font-mono-num">
                  {analytics.todayDone} {isHi ? 'किया' : 'did'} · {analytics.todayMissed}{' '}
                  {isHi ? 'नहीं किया' : 'missed'} · {analytics.todayPending}{' '}
                  {isHi ? 'बाकी' : 'pending'}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {state.rules.map((rule) => {
                  const status: DisciplineStatus = activeEntry.statuses[rule.id] || 'pending';
                  const cat = CATEGORY_LABELS[rule.category] || CATEGORY_LABELS.study;
                  return (
                    <div
                      key={rule.id}
                      className={`flex flex-col gap-3 px-5 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                        status === 'done'
                          ? 'bg-emerald-50/40'
                          : status === 'missed'
                            ? 'bg-rose-50/35'
                            : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">
                          <span className={cat.text}>{isHi ? cat.hi : cat.en}</span>
                          {status === 'done' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 font-semibold">+15 XP</span>
                            </>
                          )}
                        </div>
                        <p
                          className={`mt-0.5 text-sm font-medium ${
                            status === 'done'
                              ? 'text-slate-900'
                              : status === 'missed'
                                ? 'text-rose-900'
                                : 'text-slate-800'
                          }`}
                        >
                          {isHi ? rule.labelHi : rule.labelEn}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isFutureDate}
                          onClick={() => handleSetRuleStatus(rule.id, 'done')}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                            status === 'done'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-700'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isHi ? 'किया' : 'Did'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isFutureDate}
                          onClick={() => handleSetRuleStatus(rule.id, 'missed')}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                            status === 'missed'
                              ? 'border-rose-600 bg-rose-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-rose-400 hover:text-rose-700'
                          }`}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{isHi ? 'नहीं किया' : "Didn't Do"}</span>
                        </button>

                        {!rule.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRule(rule.id)}
                            aria-label="Delete rule"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Live Split Summary: What I Did Today vs What I Did Not Do Today */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* What I Did Today */}
              <section className="overflow-hidden rounded-xl border border-emerald-200/80 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-emerald-100 bg-gradient-to-r from-emerald-50/75 to-white px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>{isHi ? 'आज मैंने क्या किया' : 'What I Did Today'}</span>
                  </h3>
                  <span className="font-mono-num text-xs font-bold text-emerald-700">
                    {didRules.length}
                  </span>
                </div>
                <div className="p-5">
                  {didRules.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {isHi
                        ? 'ऊपर दिए गए नियमों में से जो आज पूरा किया उसे "किया" मार्क करें।'
                        : 'Mark habits as "Did" above to celebrate your wins here.'}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {didRules.map((r) => (
                        <li
                          key={r.id}
                          className="flex items-start gap-2.5 text-sm text-slate-800"
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span>{isHi ? r.labelHi : r.labelEn}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* What I Did Not Do Today + Honest Reason Input */}
              <section className="overflow-hidden rounded-xl border border-rose-200/80 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-rose-100 bg-gradient-to-r from-rose-50/75 to-white px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-rose-900">
                    <XCircle className="h-4 w-4 text-rose-600" />
                    <span>{isHi ? 'आज मैंने क्या नहीं किया' : 'What I Did Not Do Today'}</span>
                  </h3>
                  <span className="font-mono-num text-xs font-bold text-rose-700">
                    {missedRules.length}
                  </span>
                </div>
                <div className="p-5">
                  {missedRules.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {isHi
                        ? 'अभी कोई नियम छूटा हुआ मार्क नहीं है — अगर कुछ छूटा तो ईमानदारी से लिखें ताकि कल सुधार हो सके।'
                        : 'No missed habits logged for this day yet. Log misses honestly so you can fix the root cause.'}
                    </p>
                  ) : (
                    <div className="space-y-3.5">
                      {missedRules.map((r) => (
                        <div key={r.id} className="space-y-1.5">
                          <p className="flex items-start gap-2 text-sm font-medium text-rose-900">
                            <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                            <span>{isHi ? r.labelHi : r.labelEn}</span>
                          </p>
                          <input
                            type="text"
                            maxLength={140}
                            value={activeEntry.missReasons?.[r.id] || ''}
                            onChange={(e) => handleChangeMissReason(r.id, e.target.value)}
                            placeholder={
                              isHi
                                ? 'क्यों नहीं हो पाया? कल क्या सुधार करेंगे?'
                                : 'Why was this missed? What will you fix tomorrow?'
                            }
                            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Honest End-of-Day Reflection */}
            <section className="overflow-hidden rounded-xl border border-indigo-200/80 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-indigo-100 bg-gradient-to-r from-indigo-50/75 to-white px-5 py-3.5">
                <h3 className="text-sm font-bold text-slate-900">
                  {isHi
                    ? 'ईमानदार दैनिक समीक्षा (Auto-Saved · +10 XP)'
                    : 'Honest Daily Reflection (Auto-Saved · +10 XP)'}
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {isHi ? 'आज की सबसे बड़ी जीत / अच्छा काम' : "Today's Biggest Win"}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={activeEntry.biggestWin || ''}
                    onChange={(e) =>
                      updateDayEntry((entry) => ({ ...entry, biggestWin: e.target.value }))
                    }
                    placeholder={
                      isHi
                        ? 'जैसे: बिना फ़ोन छुए 2 घंटे मैथ्स के 35 सवाल हल किए...'
                        : 'e.g. Finished 35 Maths PYQs without touching my phone...'
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {isHi
                      ? 'किस चीज़ ने भटकाया और कल का सुधार क्या है?'
                      : 'What Distracted Me & Tomorrow’s Fix'}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={activeEntry.distractionFix || ''}
                    onChange={(e) =>
                      updateDayEntry((entry) => ({ ...entry, distractionFix: e.target.value }))
                    }
                    placeholder={
                      isHi
                        ? 'जैसे: दोपहर में रील्स में 30 मिनट गए — कल फ़ोन दूसरे कमरे में रखूंगा...'
                        : 'e.g. Lost 30 min scrolling — tomorrow I’ll keep my phone in another room...'
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {/* ==================== TAB 2: AM I IMPROVING? ==================== */}
        {innerTab === 'trends' && (
          <motion.div
            key="disc-tab-trends"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {/* 4-Column Trend Comparison */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  {isHi ? 'पिछले 7 दिन का औसत' : 'Last 7-Day Avg'}
                </p>
                <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-700">
                  {analytics.recent7Avg !== null ? `${analytics.recent7Avg}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  {isHi ? 'उससे पहले के 7 दिन' : 'Previous 7-Day Avg'}
                </p>
                <p className="mt-1 font-mono-num text-2xl font-bold text-slate-800">
                  {analytics.prev7Avg !== null ? `${analytics.prev7Avg}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  {isHi ? 'सर्वश्रेष्ठ स्ट्रीक' : 'Best Streak'}
                </p>
                <p className="mt-1 font-mono-num text-2xl font-bold text-amber-700">
                  {analytics.bestStreak} <span className="text-sm font-medium text-slate-500">{isHi ? 'दिन' : 'days'}</span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-medium text-slate-500">
                  {isHi ? '100% परफेक्ट दिन' : 'Perfect 100% Days'}
                </p>
                <p className="mt-1 font-mono-num text-2xl font-bold text-indigo-700">
                  {analytics.perfectDaysCount}
                </p>
              </div>
            </div>

            {/* 14-Day Recharts Bar Graph */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                    {isHi ? '14-दिन का अनुशासन स्कोर ग्राफ़' : '14-Day Discipline Score Trend'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isHi
                      ? '70% या उससे ज़्यादा स्कोर वाला दिन आपकी स्ट्रीक को जीवित रखता है'
                      : 'Scoring 70% or higher keeps your discipline streak alive'}
                  </p>
                </div>
                <span className={`text-xs font-semibold ${trendBadge.cls}`}>
                  {trendBadge.text}
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.last14Days.map((d) => ({ ...d, plotScore: d.score ?? 0 }))}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      unit="%"
                    />
                    <Tooltip
                      formatter={(val) => [`${val ?? 0}%`, isHi ? 'स्कोर' : 'Score']}
                      labelFormatter={(label) => `${isHi ? 'तारीख' : 'Date'}: ${label}`}
                    />
                    <ReferenceLine
                      y={70}
                      stroke="#059669"
                      strokeDasharray="4 4"
                      label={{
                        value: '70%',
                        position: 'insideTopRight',
                        fill: '#059669',
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="plotScore" radius={[6, 6, 0, 0]} maxBarSize={32}>
                      {analytics.last14Days.map((d) => (
                        <Cell
                          key={d.dateKey}
                          fill={
                            d.score === null
                              ? '#E2E8F0'
                              : d.score >= 80
                                ? '#059669'
                                : d.score >= 70
                                  ? '#2563EB'
                                  : d.score >= 40
                                    ? '#D97706'
                                    : '#E11D48'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Per-Habit Consistency Breakdown */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h3 className="text-sm font-bold text-slate-900">
                  {isHi
                    ? 'कौन सा नियम मज़बूत है और कहाँ सुधार चाहिए (पिछले 14 दिन)'
                    : 'Habit Consistency Breakdown (Last 14 Days)'}
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {analytics.ruleConsistency.map(({ rule, doneCount, loggedCount, ratePct }) => (
                  <div key={rule.id} className="px-5 py-3.5">
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-xs font-medium text-slate-800 sm:text-sm">
                        {isHi ? rule.labelHi : rule.labelEn}
                      </span>
                      <span className="shrink-0 font-mono-num text-xs font-semibold text-slate-700">
                        {loggedCount > 0 ? `${ratePct}% (${doneCount}/${loggedCount})` : '—'}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          ratePct >= 80
                            ? 'bg-emerald-600'
                            : ratePct >= 50
                              ? 'bg-blue-600'
                              : ratePct > 0
                                ? 'bg-amber-500'
                                : 'bg-slate-200'
                        }`}
                        style={{ width: `${loggedCount > 0 ? ratePct : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </motion.div>
        )}

        {/* ==================== TAB 3: PERKS & REWARDS ==================== */}
        {innerTab === 'perks' && (
          <motion.div
            key="disc-tab-perks"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {/* Rank Ladder */}
            <section className="rounded-xl border border-indigo-200/80 bg-white p-5 shadow-xs">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:text-base">
                <Trophy className="h-4 w-4 text-indigo-700" />
                <span>{isHi ? 'अनुशासन रैंक लैडर' : 'Discipline Rank Ladder'}</span>
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {DISCIPLINE_RANKS.map((r) => {
                  const unlocked = analytics.totalXp >= r.minXp;
                  const isCurrent = analytics.rank.level === r.level;
                  return (
                    <div
                      key={r.level}
                      className={`rounded-xl border p-3 text-center transition-colors ${
                        isCurrent
                          ? 'border-indigo-500 bg-indigo-50/75'
                          : unlocked
                            ? 'border-emerald-200 bg-emerald-50/50'
                            : 'border-slate-200 bg-slate-50/60 opacity-70'
                      }`}
                    >
                      <p className="font-mono-num text-[11px] font-bold text-slate-500">
                        Lv.{r.level}
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900">
                        {isHi ? r.titleHi : r.titleEn}
                      </p>
                      <p className="mt-1 font-mono-num text-[10px] text-slate-500">
                        {r.minXp}+ XP
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Built-in Unlockable Perks */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                {isHi
                  ? `अनलॉक होने वाले मोटिवेशन पर्क्स (${analytics.unlockedPerksCount}/${analytics.perks.length})`
                  : `Motivational Focus Perks (${analytics.unlockedPerksCount}/${analytics.perks.length})`}
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {analytics.perks.map((perk) => {
                  const pct = Math.min(100, Math.round((perk.progress / perk.target) * 100));
                  return (
                    <div
                      key={perk.id}
                      className={`rounded-xl border p-4 shadow-2xs ${
                        perk.unlocked
                          ? 'border-amber-200 bg-gradient-to-r from-amber-50/70 via-white to-white'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                              perk.unlocked
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {perk.unlocked ? (
                              <Award className="h-4 w-4" />
                            ) : (
                              <Lock className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900">
                              {isHi ? perk.titleHi : perk.titleEn}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {isHi ? perk.descHi : perk.descEn}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono-num text-xs font-bold text-amber-700">
                          +{perk.xpBonus} XP
                        </span>
                      </div>

                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500 font-mono-num">
                          <span>{perk.unlocked ? (isHi ? 'अनलॉक हो गया' : 'Unlocked') : (isHi ? 'प्रगति' : 'Progress')}</span>
                          <span>
                            {perk.progress} / {perk.target}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                          <div
                            className={`h-full rounded-full ${
                              perk.unlocked ? 'bg-amber-500' : 'bg-indigo-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Personal Real-Life Self-Rewards */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Gift className="h-4 w-4 text-rose-600" />
                    <span>
                      {isHi ? 'मेरे खुद के इनाम (Personal Rewards)' : 'My Personal Rewards'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isHi
                      ? 'अपने लिए असली इनाम सेट करें ताकि लक्ष्य हासिल करने का जोश बना रहे'
                      : 'Set real-life treats unlocked only when you hit your discipline milestones'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddRewardOpen((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isHi ? 'इनाम जोड़ें' : 'Add Reward'}
                </button>
              </div>

              <AnimatePresence>
                {addRewardOpen && (
                  <motion.form
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    onSubmit={handleAddPersonalReward}
                    className="flex flex-col gap-3 border-b border-slate-100 bg-rose-50/35 p-4 sm:flex-row sm:items-end"
                  >
                    <div className="flex-1">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        {isHi ? 'इनाम का नाम' : 'Reward Name'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={newRewardTitle}
                        onChange={(e) => setNewRewardTitle(e.target.value)}
                        placeholder={
                          isHi ? 'जैसे: पसंदीदा पिज़्ज़ा / नई किताब' : 'e.g. Weekend movie night / New book'
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:w-36">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        {isHi ? 'शर्त' : 'Goal Type'}
                      </label>
                      <select
                        value={newRewardGoalType}
                        onChange={(e) =>
                          setNewRewardGoalType(e.target.value as 'streak' | 'xp' | 'perfectDays')
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none"
                      >
                        <option value="streak">{isHi ? 'स्ट्रीक दिन' : 'Streak Days'}</option>
                        <option value="xp">{isHi ? 'कुल XP' : 'Total XP'}</option>
                        <option value="perfectDays">{isHi ? '100% दिन' : 'Perfect Days'}</option>
                      </select>
                    </div>
                    <div className="sm:w-24">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        {isHi ? 'लक्ष्य' : 'Target'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={newRewardGoalValue}
                        onChange={(e) => setNewRewardGoalValue(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-num text-slate-900 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[38px] rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      {isHi ? 'सेव करें' : 'Save'}
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>

              <div className="divide-y divide-slate-100">
                {state.rewards.map((reward) => {
                  const prog = getRewardProgress(reward);
                  const goalLabel =
                    reward.goalType === 'streak'
                      ? `${reward.goalValue} ${isHi ? 'दिन स्ट्रीक' : 'day streak'}`
                      : reward.goalType === 'xp'
                        ? `${reward.goalValue} XP`
                        : `${reward.goalValue} ${isHi ? 'परफेक्ट दिन' : 'perfect days'}`;

                  return (
                    <div
                      key={reward.id}
                      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900">{reward.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono-num">
                          {goalLabel} · {prog.current}/{reward.goalValue} ({prog.pct}%)
                        </p>
                        <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              reward.claimed
                                ? 'bg-emerald-600'
                                : prog.ready
                                  ? 'bg-rose-600'
                                  : 'bg-slate-400'
                            }`}
                            style={{ width: `${prog.pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={!prog.ready && !reward.claimed}
                          onClick={() => handleClaimReward(reward)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${
                            reward.claimed
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : prog.ready
                                ? 'bg-rose-600 text-white hover:bg-rose-700'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {reward.claimed ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              {isHi ? 'क्लेम हो गया' : 'Claimed'}
                            </>
                          ) : prog.ready ? (
                            <>
                              <Gift className="h-3.5 w-3.5" />
                              {isHi ? 'इनाम क्लेम करें' : 'Claim Reward'}
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              {isHi ? 'लॉक' : 'Locked'}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReward(reward.id)}
                          aria-label="Delete reward"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
