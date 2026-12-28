import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Crown,
  Flame,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Smartphone,
  Square,
  Trash2,
  Trophy,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type {
  DailyStudyRecord,
  FocusSessionLog,
  Language,
  StreakStats,
  SubjectId,
  UserProfile,
} from '../types';
import { getSubjectLabel } from '../i18n';
import { getLocalDateKey } from '../lib/studyStorage';
import type { AuthModalTab } from './AuthOptionsModal';
import { DEFAULT_APP_CONFIG, type GlobalAppConfig } from '../lib/adminControl';
import {
  LIVE_HEARTBEAT_INTERVAL_MS,
  computeStudyTotals,
  createStudyGroup,
  deleteGroupMessage,
  deleteOwnedStudyGroup,
  formatLiveClock,
  formatStudyDuration,
  getMemberAvatarGradient,
  getMemberInitials,
  getMemberLiveElapsedSeconds,
  getMemberPeriodMinutes,
  getMonthKey,
  getWeekStartKey,
  isMemberActivelyStudying,
  isValidInviteCodeFormat,
  joinStudyGroup,
  leaveStudyGroup,
  listPublicStudyGroups,
  lookupGroupByInviteCode,
  normalizeInviteCode,
  removeJoinedGroupRef,
  sendGroupMessage,
  subscribeGroupMembers,
  subscribeGroupMessages,
  subscribeJoinedGroups,
  subscribeStudyGroup,
  updateMemberLivePresence,
  updateStudyGroupSettings,
  type GroupVisibility,
  type JoinedGroupRef,
  type LeaderboardPeriod,
  type StudyGroup,
  type StudyGroupMember,
  type StudyGroupMessage,
} from '../lib/groupStudy';

interface GroupStudyViewProps {
  lang: Language;
  userProfile: UserProfile;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  authBusy: boolean;
  cloudReady: boolean;
  records: Record<string, DailyStudyRecord>;
  focusSessions: FocusSessionLog[];
  stats: StreakStats;
  appConfig?: GlobalAppConfig;
  onGoogleSignIn: () => void;
  onOpenAuthModal?: (tab: AuthModalTab) => void;
  onLogGroupFocusSession: (session: {
    title: string;
    subject: SubjectId;
    durationMinutes: number;
  }) => void;
}

const EXAM_FOCUS_PRESETS = [
  'SSC CGL',
  'SSC CHSL',
  'SSC MTS',
  'SSC CPO',
  'UPSC CSE',
  'JEE',
  'NEET',
  'Banking',
  'Railways',
  'Board Exam',
];

const SUBJECT_OPTIONS: SubjectId[] = ['math', 'english', 'gk', 'science', 'hindi', 'other'];

export function GroupStudyView({
  lang,
  userProfile,
  firebaseUser,
  authReady,
  authBusy,
  cloudReady,
  records,
  focusSessions,
  stats,
  appConfig = DEFAULT_APP_CONFIG,
  onGoogleSignIn,
  onOpenAuthModal,
  onLogGroupFocusSession,
}: GroupStudyViewProps) {
  const isHi = lang === 'hi';
  const uid = firebaseUser?.uid || null;
  const displayName = (userProfile.name || firebaseUser?.displayName || 'Student').trim().slice(0, 60);
  const targetExam = (userProfile.targetExam || '').trim().slice(0, 60);

  // Lobby & Navigation State
  const [joinedGroups, setJoinedGroups] = useState<JoinedGroupRef[]>([]);
  const [publicGroups, setPublicGroups] = useState<StudyGroup[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<StudyGroup | null>(null);
  const [groupMissing, setGroupMissing] = useState(false);
  const [members, setMembers] = useState<StudyGroupMember[]>([]);
  const [messages, setMessages] = useState<StudyGroupMessage[]>([]);

  // UI Controls
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<LeaderboardPeriod>('daily');
  const [inviteInput, setInviteInput] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);
  const [joiningPublicId, setJoiningPublicId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newExamFocus, setNewExamFocus] = useState(targetExam || 'SSC CGL');
  const [newVisibility, setNewVisibility] = useState<GroupVisibility>('private');
  const [newDailyGoal, setNewDailyGoal] = useState(240);
  const [creating, setCreating] = useState(false);

  // Room Settings Modal (Owner)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editExamFocus, setEditExamFocus] = useState('');
  const [editVisibility, setEditVisibility] = useState<GroupVisibility>('private');
  const [editDailyGoal, setEditDailyGoal] = useState(240);
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Live Study Session State
  const [sessionSubject, setSessionSubject] = useState<SubjectId>('math');
  const [sessionTask, setSessionTask] = useState('');
  const [isLiveStudying, setIsLiveStudying] = useState(false);
  const [liveStartedAtMs, setLiveStartedAtMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [syncingPresence, setSyncingPresence] = useState(false);

  // Chat State
  const [chatText, setChatText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const todayKey = getLocalDateKey(new Date(nowMs));
  const weekKey = getWeekStartKey(todayKey);
  const monthKey = getMonthKey(todayKey);

  const myTotals = useMemo(
    () => computeStudyTotals(records, focusSessions, getLocalDateKey()),
    [records, focusSessions]
  );

  // Keep latest totals/state accessible for heartbeat & auto-sync callbacks
  const latestRef = useRef({
    displayName,
    targetExam,
    myTotals,
    currentStreak: stats.currentStreak,
    isLiveStudying,
    sessionSubject,
    sessionTask,
    liveStartedAtMs,
  });
  latestRef.current = {
    displayName,
    targetExam,
    myTotals,
    currentStreak: stats.currentStreak,
    isLiveStudying,
    sessionSubject,
    sessionTask,
    liveStartedAtMs,
  };

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    if (!copiedCode) return;
    const t = window.setTimeout(() => setCopiedCode(null), 2200);
    return () => window.clearTimeout(t);
  }, [copiedCode]);

  // 1-second local clock tick strictly inside active room view (zero Firestore writes per second)
  useEffect(() => {
    if (!activeGroupId) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeGroupId]);

  // Subscribe to user's joined groups index
  useEffect(() => {
    if (!authReady || !cloudReady || !uid) {
      setJoinedGroups([]);
      return;
    }
    const unsub = subscribeJoinedGroups(uid, (items) => {
      setJoinedGroups(items);
    });
    return unsub;
  }, [authReady, cloudReady, uid]);

  // Fetch discoverable public study groups
  const loadPublicGroups = useCallback(async () => {
    if (!authReady || !uid) return;
    setLoadingPublic(true);
    try {
      const list = await listPublicStudyGroups();
      setPublicGroups(list);
    } catch {
      // handled in helper
    } finally {
      setLoadingPublic(false);
    }
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !cloudReady || !uid || activeGroupId) return;
    void loadPublicGroups();
  }, [authReady, cloudReady, uid, activeGroupId, loadPublicGroups]);

  // Subscribe to active group metadata, members (live presence + leaderboard), and chat messages
  useEffect(() => {
    if (!authReady || !cloudReady || !uid || !activeGroupId) {
      setActiveGroup(null);
      setGroupMissing(false);
      setMembers([]);
      setMessages([]);
      return;
    }

    const unsubGroup = subscribeStudyGroup(activeGroupId, (grp) => {
      setActiveGroup(grp);
      setGroupMissing(grp === null);
    });
    const unsubMembers = subscribeGroupMembers(activeGroupId, (list) => {
      setMembers(list);
    });
    const unsubMsgs = subscribeGroupMessages(activeGroupId, (list) => {
      setMessages(list);
    });

    return () => {
      unsubGroup();
      unsubMembers();
      unsubMsgs();
    };
  }, [authReady, cloudReady, uid, activeGroupId]);

  // Sync user's latest real study totals into the active room when entering or when totals change (debounced)
  const syncedFingerprintRef = useRef<string>('');
  useEffect(() => {
    if (!activeGroupId || !uid || !cloudReady) return;
    const isMember = members.some((m) => m.uid === uid);
    if (!isMember) return;

    const fp = [
      activeGroupId,
      myTotals.todayKey,
      myTotals.todayMinutes,
      myTotals.weekMinutes,
      myTotals.monthMinutes,
      stats.currentStreak,
      displayName,
      targetExam,
    ].join('|');
    if (syncedFingerprintRef.current === fp) return;

    const timer = window.setTimeout(async () => {
      syncedFingerprintRef.current = fp;
      const cur = latestRef.current;
      try {
        await updateMemberLivePresence({
          groupId: activeGroupId,
          uid,
          displayName: cur.displayName,
          targetExam: cur.targetExam,
          totals: cur.myTotals,
          currentStreak: cur.currentStreak,
          isStudying: cur.isLiveStudying,
          currentSubject: cur.isLiveStudying ? cur.sessionSubject : '',
          currentTask: cur.isLiveStudying ? cur.sessionTask : '',
          sessionStartedAtMs: cur.isLiveStudying ? cur.liveStartedAtMs : 0,
          lastHeartbeatMs: Date.now(),
        });
      } catch {
        // silent retry on next change
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [activeGroupId, uid, cloudReady, members.length, myTotals, stats.currentStreak, displayName, targetExam]);

  // Restore active studying state if user reloads inside same room
  useEffect(() => {
    if (!activeGroupId || !uid || isLiveStudying) return;
    const me = members.find((m) => m.uid === uid);
    if (me && isMemberActivelyStudying(me, Date.now())) {
      setIsLiveStudying(true);
      setLiveStartedAtMs(me.sessionStartedAtMs);
      if (SUBJECT_OPTIONS.includes(me.currentSubject as SubjectId)) {
        setSessionSubject(me.currentSubject as SubjectId);
      }
      if (me.currentTask) setSessionTask(me.currentTask);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroupId, uid, members.length]);

  // Live heartbeat every 60s while actively studying so peers see real live status
  useEffect(() => {
    if (!activeGroupId || !uid || !isLiveStudying || !cloudReady) return;
    const id = window.setInterval(() => {
      const cur = latestRef.current;
      void updateMemberLivePresence({
        groupId: activeGroupId,
        uid,
        displayName: cur.displayName,
        targetExam: cur.targetExam,
        totals: cur.myTotals,
        currentStreak: cur.currentStreak,
        isStudying: true,
        currentSubject: cur.sessionSubject,
        currentTask: cur.sessionTask,
        sessionStartedAtMs: cur.liveStartedAtMs,
        lastHeartbeatMs: Date.now(),
      }).catch(() => {});
    }, LIVE_HEARTBEAT_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [activeGroupId, uid, isLiveStudying, cloudReady]);

  // Scroll room chat to bottom on new message
  useEffect(() => {
    if (messages.length > 0) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length]);

  // Derived rankings & live stats
  const rankedMembers = useMemo(() => {
    const mapped = members.map((m) => {
      const liveNow = isMemberActivelyStudying(m, nowMs);
      const elapsedSec = getMemberLiveElapsedSeconds(m, nowMs);
      const dailyMins = getMemberPeriodMinutes(m, 'daily', todayKey, weekKey, monthKey, nowMs);
      const weeklyMins = getMemberPeriodMinutes(m, 'weekly', todayKey, weekKey, monthKey, nowMs);
      const monthlyMins = getMemberPeriodMinutes(m, 'monthly', todayKey, weekKey, monthKey, nowMs);
      const periodMins =
        leaderboardPeriod === 'daily'
          ? dailyMins
          : leaderboardPeriod === 'weekly'
            ? weeklyMins
            : monthlyMins;
      return { member: m, liveNow, elapsedSec, dailyMins, weeklyMins, monthlyMins, periodMins };
    });

    mapped.sort(
      (a, b) =>
        b.periodMins - a.periodMins ||
        Number(b.liveNow) - Number(a.liveNow) ||
        b.dailyMins - a.dailyMins ||
        a.member.displayName.localeCompare(b.member.displayName)
    );
    return mapped;
  }, [members, nowMs, todayKey, weekKey, monthKey, leaderboardPeriod]);

  const liveStudyingMembers = useMemo(
    () => rankedMembers.filter((item) => item.liveNow),
    [rankedMembers]
  );

  const myRankEntry = useMemo(
    () => rankedMembers.findIndex((item) => item.member.uid === uid),
    [rankedMembers, uid]
  );

  const myRankedRow = myRankEntry >= 0 ? rankedMembers[myRankEntry] : null;
  const leaderMinutes = Math.max(rankedMembers[0]?.periodMins || 0, 1);

  const chartData = useMemo(() => {
    return rankedMembers.slice(0, 6).map((row) => ({
      name:
        row.member.displayName.length > 10
          ? `${row.member.displayName.slice(0, 9)}…`
          : row.member.displayName,
      daily: row.dailyMins,
      weekly: row.weeklyMins,
      monthly: row.monthlyMins,
      activeVal: row.periodMins,
    }));
  }, [rankedMembers]);

  const joinedIdsSet = useMemo(
    () => new Set(joinedGroups.map((g) => g.groupId)),
    [joinedGroups]
  );

  const isOwner = Boolean(activeGroup && uid && activeGroup.ownerId === uid);

  // Handlers
  const handleCopyInviteCode = useCallback(
    async (code: string) => {
      try {
        await navigator.clipboard.writeText(code);
        setCopiedCode(code);
        showToast(
          'ok',
          isHi ? `इनवाइट कोड ${code} कॉपी हो गया!` : `Invite code ${code} copied!`
        );
      } catch {
        showToast('err', isHi ? 'कोड कॉपी नहीं हो पाया' : 'Could not copy code');
      }
    },
    [isHi, showToast]
  );

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !newName.trim()) return;
    setCreating(true);
    try {
      const created = await createStudyGroup({
        uid,
        displayName,
        targetExam,
        name: newName.trim(),
        description: newDesc.trim(),
        examFocus: newExamFocus.trim() || targetExam || 'SSC CGL',
        visibility: newVisibility,
        dailyGoalMinutes: newDailyGoal,
        totals: myTotals,
        currentStreak: stats.currentStreak,
      });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setActiveGroupId(created.id);
      showToast(
        'ok',
        isHi
          ? `ग्रुप "${created.name}" तैयार! कोड: ${created.inviteCode}`
          : `Group "${created.name}" created! Code: ${created.inviteCode}`
      );
    } catch {
      showToast(
        'err',
        isHi ? 'ग्रुप नहीं बन सका, कृपया दोबारा प्रयास करें।' : 'Could not create group. Please try again.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByInviteCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    const clean = normalizeInviteCode(inviteInput);
    if (!isValidInviteCodeFormat(clean)) {
      showToast(
        'err',
        isHi ? 'कृपया सही 6-अक्षर का इनवाइट कोड डालें।' : 'Please enter a valid 6-character invite code.'
      );
      return;
    }
    setJoiningByCode(true);
    try {
      const found = await lookupGroupByInviteCode(clean);
      if (!found) {
        showToast(
          'err',
          isHi ? `कोड ${clean} से कोई ग्रुप नहीं मिला।` : `No study group found with code ${clean}.`
        );
        return;
      }
      await joinStudyGroup({
        uid,
        displayName,
        targetExam,
        groupId: found.groupId,
        inviteCode: found.inviteCode,
        name: found.name,
        examFocus: found.examFocus,
        visibility: found.visibility,
        totals: myTotals,
        currentStreak: stats.currentStreak,
      });
      setInviteInput('');
      setActiveGroupId(found.groupId);
      showToast(
        'ok',
        isHi ? `"${found.name}" में आपका स्वागत है!` : `Joined "${found.name}"!`
      );
    } catch {
      showToast(
        'err',
        isHi ? 'ग्रुप जॉइन करने में समस्या आई।' : 'Could not join this group. Please retry.'
      );
    } finally {
      setJoiningByCode(false);
    }
  };

  const handleJoinPublicGroup = async (grp: StudyGroup) => {
    if (!uid) return;
    setJoiningPublicId(grp.id);
    try {
      await joinStudyGroup({
        uid,
        displayName,
        targetExam,
        groupId: grp.id,
        inviteCode: grp.inviteCode,
        name: grp.name,
        examFocus: grp.examFocus,
        visibility: grp.visibility,
        totals: myTotals,
        currentStreak: stats.currentStreak,
      });
      setActiveGroupId(grp.id);
      showToast('ok', isHi ? `"${grp.name}" जॉइन हो गया!` : `Joined "${grp.name}"!`);
    } catch {
      showToast('err', isHi ? 'जॉइन नहीं हो सका।' : 'Could not join group.');
    } finally {
      setJoiningPublicId(null);
    }
  };

  const handleStartLiveStudy = async () => {
    if (!activeGroupId || !uid) return;
    const startMs = Date.now();
    const taskClean = sessionTask.trim().slice(0, 100);
    setIsLiveStudying(true);
    setLiveStartedAtMs(startMs);
    setNowMs(startMs);
    try {
      await updateMemberLivePresence({
        groupId: activeGroupId,
        uid,
        displayName,
        targetExam,
        totals: myTotals,
        currentStreak: stats.currentStreak,
        isStudying: true,
        currentSubject: sessionSubject,
        currentTask: taskClean,
        sessionStartedAtMs: startMs,
        lastHeartbeatMs: startMs,
      });
      const subjLabel = getSubjectLabel(sessionSubject, lang, true);
      await sendGroupMessage({
        groupId: activeGroupId,
        senderUid: uid,
        senderName: displayName,
        text: taskClean
          ? isHi
            ? `लाइव पढ़ाई शुरू: ${subjLabel} — ${taskClean}`
            : `Started live study: ${subjLabel} — ${taskClean}`
          : isHi
            ? `लाइव पढ़ाई शुरू: ${subjLabel}`
            : `Started live study: ${subjLabel}`,
        kind: 'checkin',
      });
    } catch {
      showToast('err', isHi ? 'लाइव स्टेटस अपडेट नहीं हो पाया।' : 'Could not update live status.');
    }
  };

  const handleStopAndSaveLiveStudy = async () => {
    if (!activeGroupId || !uid || !isLiveStudying) return;
    const endMs = Date.now();
    const elapsedSec = Math.max(0, Math.floor((endMs - liveStartedAtMs) / 1000));
    const loggedMins = Math.floor(elapsedSec / 60);
    const subj = sessionSubject;
    const subjLabel = getSubjectLabel(subj, lang, true);
    const title = sessionTask.trim()
      ? `${subjLabel} — ${sessionTask.trim()}`
      : isHi
        ? `ग्रुप स्टडी (${subjLabel})`
        : `Group Study (${subjLabel})`;

    setIsLiveStudying(false);
    setLiveStartedAtMs(0);

    let updatedTotals = myTotals;
    if (loggedMins >= 1) {
      onLogGroupFocusSession({
        title,
        subject: subj,
        durationMinutes: Math.min(360, loggedMins),
      });
      // Immediately reflect logged minutes in group leaderboard so user sees zero lag
      const optimisticSession: FocusSessionLog = {
        id: 'opt',
        date: getLocalDateKey(),
        title,
        subject: subj,
        durationMinutes: Math.min(360, loggedMins),
        strictMode: false,
        completedAt: new Date().toISOString(),
      };
      updatedTotals = computeStudyTotals(records, [optimisticSession, ...focusSessions]);
    }

    try {
      await updateMemberLivePresence({
        groupId: activeGroupId,
        uid,
        displayName,
        targetExam,
        totals: updatedTotals,
        currentStreak: stats.currentStreak,
        isStudying: false,
        currentSubject: '',
        currentTask: '',
        sessionStartedAtMs: 0,
        lastHeartbeatMs: endMs,
      });

      if (loggedMins >= 1) {
        await sendGroupMessage({
          groupId: activeGroupId,
          senderUid: uid,
          senderName: displayName,
          text: isHi
            ? `सेशन पूरा: ${formatStudyDuration(loggedMins, lang)} (${subjLabel})`
            : `Completed ${formatStudyDuration(loggedMins, lang)} (${subjLabel})`,
          kind: 'checkin',
        });
        showToast(
          'ok',
          isHi
            ? `${formatStudyDuration(loggedMins, lang)} लीडरबोर्ड और स्टडी टाइम में जुड़ गए!`
            : `${formatStudyDuration(loggedMins, lang)} saved to your study time & leaderboard!`
        );
      } else {
        showToast(
          'ok',
          isHi
            ? 'लाइव सेशन बंद हुआ (सेव के लिए कम से कम 1 मिनट पढ़ें)।'
            : 'Live session ended (study at least 1 min to log).'
        );
      }
    } catch {
      showToast('err', isHi ? 'सेशन सिंक करने में समस्या आई।' : 'Could not sync completed session.');
    }
  };

  const handleManualSyncTotals = async () => {
    if (!activeGroupId || !uid) return;
    setSyncingPresence(true);
    try {
      const fresh = computeStudyTotals(records, focusSessions, getLocalDateKey());
      await updateMemberLivePresence({
        groupId: activeGroupId,
        uid,
        displayName,
        targetExam,
        totals: fresh,
        currentStreak: stats.currentStreak,
        isStudying: isLiveStudying,
        currentSubject: isLiveStudying ? sessionSubject : '',
        currentTask: isLiveStudying ? sessionTask : '',
        sessionStartedAtMs: isLiveStudying ? liveStartedAtMs : 0,
        lastHeartbeatMs: Date.now(),
      });
      showToast(
        'ok',
        isHi ? 'आपका आज, सप्ताह और महीने का समय सिंक हो गया!' : 'Daily, weekly & monthly totals synced!'
      );
    } catch {
      showToast('err', isHi ? 'सिंक नहीं हो पाया।' : 'Sync failed.');
    } finally {
      setSyncingPresence(false);
    }
  };

  const handleSendChat = async (e?: React.FormEvent, presetText?: string, kind: 'chat' | 'cheer' = 'chat') => {
    if (e) e.preventDefault();
    if (!activeGroupId || !uid) return;
    const text = (presetText ?? chatText).trim();
    if (!text) return;
    setSendingMsg(true);
    try {
      await sendGroupMessage({
        groupId: activeGroupId,
        senderUid: uid,
        senderName: displayName,
        text,
        kind,
      });
      if (!presetText) setChatText('');
    } catch {
      showToast('err', isHi ? 'मैसेज भेजा नहीं जा सका।' : 'Could not send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleOpenSettings = () => {
    if (!activeGroup) return;
    setEditName(activeGroup.name);
    setEditDesc(activeGroup.description);
    setEditExamFocus(activeGroup.examFocus);
    setEditVisibility(activeGroup.visibility);
    setEditDailyGoal(activeGroup.dailyGoalMinutes);
    setSettingsOpen(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !uid || !editName.trim()) return;
    setSavingSettings(true);
    try {
      await updateStudyGroupSettings({
        uid,
        groupId: activeGroup.id,
        inviteCode: activeGroup.inviteCode,
        name: editName.trim(),
        description: editDesc.trim(),
        examFocus: editExamFocus.trim(),
        visibility: editVisibility,
        dailyGoalMinutes: editDailyGoal,
        ownerName: displayName,
      });
      setSettingsOpen(false);
      showToast('ok', isHi ? 'ग्रुप सेटिंग्स अपडेट हो गईं!' : 'Group settings updated!');
    } catch {
      showToast('err', isHi ? 'सेटिंग्स सेव नहीं हो सकीं।' : 'Could not update group settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmLeaveOrDelete = async () => {
    if (!activeGroupId || !uid) return;
    setLeaving(true);
    try {
      if (isOwner && activeGroup) {
        await deleteOwnedStudyGroup({
          uid,
          groupId: activeGroup.id,
          inviteCode: activeGroup.inviteCode,
        });
        showToast('ok', isHi ? 'ग्रुप हटा दिया गया।' : 'Study group deleted.');
      } else {
        await leaveStudyGroup({ uid, groupId: activeGroupId });
        showToast('ok', isHi ? 'आप ग्रुप से बाहर आ गए।' : 'Left study group.');
      }
      setConfirmLeaveOpen(false);
      setIsLiveStudying(false);
      setLiveStartedAtMs(0);
      setActiveGroupId(null);
    } catch {
      showToast('err', isHi ? 'कार्य पूरा नहीं हो सका।' : 'Action failed. Please try again.');
    } finally {
      setLeaving(false);
    }
  };

  // =========================================================================
  // Auth Gate: Real multi-user sync requires verified Google Sign-In
  // =========================================================================
  if (!authReady) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 p-8 dark:border-slate-800 dark:bg-slate-900/75">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          {isHi ? 'ग्रुप स्टडी लोड हो रहा है...' : 'Loading Group Study...'}
        </p>
      </div>
    );
  }

  if (!uid) {
    return (
      <section className="rounded-xl border border-slate-200/80 bg-white/85 p-6 shadow-xs sm:p-10 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm">
            <Users className="h-7 w-7" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {isHi ? 'लाइव ग्रुप स्टडी रूम्स' : 'Live Group Study Rooms'}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            {isHi
              ? 'दोस्तों या परीक्षा साथियों के साथ एक ही समय में लाइव पढ़ाई करें। रोज़ाना, साप्ताहिक और मासिक स्टडी टाइम लीडरबोर्ड से स्वस्थ प्रतिस्पर्धा और सही माहौल बनाएं।'
              : 'Join friends or fellow aspirants in real-time study rooms. Track each other live while studying and compete across daily, weekly, and monthly study time leaderboards.'}
          </p>

          <div className="mt-7 grid gap-4 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <Clock className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                {isHi ? 'लाइव को-स्टडी टाइमर' : 'Live Co-Study Timer'}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {isHi
                  ? 'देखें कौन अभी कौन-सा विषय पढ़ रहा है और कितनी देर से।'
                  : 'See who is studying right now, their subject, and live timer.'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <Trophy className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                {isHi ? 'डेली · वीकली · मंथली रैंक' : 'Daily, Weekly & Monthly'}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {isHi
                  ? 'हर ग्रुप में कुल पढ़ाई समय के आधार पर लाइव लीडरबोर्ड।'
                  : 'Real-time study time rankings that keep everyone accountable.'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <Lock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                {isHi ? 'प्राइवेट व पब्लिक ग्रुप्स' : 'Private & Public Rooms'}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {isHi
                  ? '6-अक्षर इनवाइट कोड से अपने दोस्तों का अलग रूम बनाएं।'
                  : 'Create an invite-only squad room with a 6-character code or join open rooms.'}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
            {appConfig.googleLoginEnabled && (
              <button
                type="button"
                disabled={authBusy}
                onClick={onGoogleSignIn}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
              >
                <LogIn className="h-4 w-4" />
                <span>
                  {authBusy
                    ? isHi
                      ? 'लॉगिन हो रहा है...'
                      : 'Signing in...'
                    : isHi
                      ? 'Google से लॉगिन'
                      : 'Google Sign-In'}
                </span>
              </button>
            )}
            {onOpenAuthModal && appConfig.emailLoginEnabled && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => onOpenAuthModal('email')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-5 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap dark:border-blue-700/70 dark:bg-blue-950/60 dark:text-blue-200"
              >
                <Mail className="h-4 w-4" />
                <span>{isHi ? 'ईमेल / पासवर्ड' : 'Email / Password'}</span>
              </button>
            )}
            {onOpenAuthModal && appConfig.guestLoginEnabled && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => onOpenAuthModal('guest')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <UserRound className="h-4 w-4" />
                <span>{isHi ? 'गेस्ट के रूप में जुड़ें' : 'Join as Guest'}</span>
              </button>
            )}
            {onOpenAuthModal && appConfig.phoneLoginEnabled && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => onOpenAuthModal('phone')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-2.5 text-sm font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60 whitespace-nowrap dark:border-indigo-700/70 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                <Smartphone className="h-4 w-4" />
                <span>{isHi ? 'मोबाइल OTP' : 'Mobile OTP'}</span>
              </button>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            {isHi
              ? 'आपका ईमेल या मोबाइल नंबर कभी किसी ग्रुप सदस्य को नहीं दिखता — केवल नाम, लक्ष्य परीक्षा और पढ़ाई का समय साझा होता है।'
              : 'Your email or mobile number is never shared in rooms — only your display name, exam focus, and study time.'}
          </p>
        </div>
      </section>
    );
  }

  // =========================================================================
  // Active Live Study Room View
  // =========================================================================
  if (activeGroupId) {
    const myElapsedSec = isLiveStudying && liveStartedAtMs > 0
      ? Math.max(0, Math.floor((nowMs - liveStartedAtMs) / 1000))
      : 0;
    const goalMins = activeGroup?.dailyGoalMinutes || 240;
    const myTodayDisplayMins = (myRankedRow?.dailyMins ?? myTotals.todayMinutes);
    const goalPct = Math.min(100, Math.round((myTodayDisplayMins / Math.max(goalMins, 1)) * 100));

    return (
      <div className="space-y-5">
        {/* Toast feedback */}
        <AnimatePresence>
          {feedback && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
                feedback.kind === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Room missing notice (if owner deleted it) */}
        {groupMissing ? (
          <section className="rounded-xl border border-slate-200 bg-white/85 p-8 text-center dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {isHi ? 'यह स्टडी ग्रुप अब उपलब्ध नहीं है' : 'This study group is no longer available'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {isHi ? 'संभवतः ग्रुप के ऑनर ने इसे हटा दिया है।' : 'The group owner may have deleted it.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  await removeJoinedGroupRef(uid, activeGroupId);
                  setActiveGroupId(null);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isHi ? 'मेरी सूची से हटाएं' : 'Remove from My Groups'}
              </button>
              <button
                type="button"
                onClick={() => setActiveGroupId(null)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {isHi ? 'वापस जाएं' : 'Back to Lobby'}
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Room Top Bar */}
            <section className="rounded-xl border border-slate-200/80 bg-white/85 p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveGroupId(null)}
                    aria-label={isHi ? 'लॉबी में वापस जाएं' : 'Back to Lobby'}
                    className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>{activeGroup?.examFocus || targetExam || 'All Exams'}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeGroup?.visibility === 'private'
                          ? isHi
                            ? 'प्राइवेट रूम'
                            : 'Private Room'
                          : isHi
                            ? 'पब्लिक रूम'
                            : 'Public Room'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {members.length || activeGroup?.memberCount || 1}{' '}
                        {isHi ? 'सदस्य' : 'members'}
                      </span>
                    </div>
                    <h2 className="mt-0.5 truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                      {activeGroup?.name || (isHi ? 'लोड हो रहा है...' : 'Loading room...')}
                    </h2>
                    {activeGroup?.description && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {activeGroup.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeGroup?.inviteCode && (
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteCode(activeGroup.inviteCode)}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100 whitespace-nowrap dark:border-blue-500/35 dark:bg-blue-950/50 dark:text-blue-200"
                    >
                      <span className="font-mono tracking-widest">{activeGroup.inviteCode}</span>
                      {copiedCode === activeGroup.inviteCode ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={syncingPresence}
                    onClick={() => void handleManualSyncTotals()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingPresence ? 'animate-spin' : ''}`} />
                    <span>{isHi ? 'समय सिंक' : 'Sync'}</span>
                  </button>

                  {isOwner && (
                    <button
                      type="button"
                      onClick={handleOpenSettings}
                      aria-label={isHi ? 'ग्रुप सेटिंग्स' : 'Group Settings'}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setConfirmLeaveOpen(true)}
                    aria-label={isOwner ? (isHi ? 'ग्रुप हटाएं' : 'Delete Group') : (isHi ? 'ग्रुप छोड़ें' : 'Leave Group')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    {isOwner ? <Trash2 className="h-3.5 w-3.5" /> : <LogOut className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </section>

            {/* Full-width 4-KPI Strip */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-emerald-200/80 bg-white/85 p-4 dark:border-emerald-900/60 dark:bg-slate-900/80">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isHi ? 'अभी लाइव पढ़ाई' : 'Studying Live Now'}
                </p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                    {liveStudyingMembers.length}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    / {members.length || 1}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isHi ? 'आपका आज' : 'Your Today'}
                </p>
                <p className="mt-1.5 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                  {formatStudyDuration(myTodayDisplayMins, lang)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {goalPct}% · {formatStudyDuration(goalMins, lang)} {isHi ? 'लक्ष्य' : 'goal'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isHi ? 'इस सप्ताह (सोम–रवि)' : 'Your This Week'}
                </p>
                <p className="mt-1.5 font-mono-num text-2xl font-bold text-blue-700 dark:text-blue-400">
                  {formatStudyDuration(myRankedRow?.weeklyMins ?? myTotals.weekMinutes, lang)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {isHi ? 'रैंक' : 'Rank'} #{myRankEntry >= 0 ? myRankEntry + 1 : '–'} (
                  {leaderboardPeriod === 'daily'
                    ? isHi
                      ? 'आज'
                      : 'Today'
                    : leaderboardPeriod === 'weekly'
                      ? isHi
                        ? 'सप्ताह'
                        : 'Week'
                      : isHi
                        ? 'माह'
                        : 'Month'}
                  )
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isHi ? 'इस महीने कुल' : 'Your This Month'}
                </p>
                <p className="mt-1.5 font-mono-num text-2xl font-bold text-indigo-700 dark:text-indigo-400">
                  {formatStudyDuration(myRankedRow?.monthlyMins ?? myTotals.monthMinutes, lang)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {stats.currentStreak} {isHi ? 'दिन स्ट्रीक' : 'day streak'}
                </p>
              </div>
            </div>

            {/* Two-Column Room Layout */}
            <div className="grid gap-5 lg:grid-cols-12 items-start">
              {/* Left / Main Stage: Live Session + Competitive Leaderboard */}
              <div className="space-y-5 lg:col-span-8">
                {/* Live Co-Study Desk */}
                <section className="rounded-xl border border-slate-200/80 bg-white/85 p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {isHi ? 'लाइव स्टडी सेशन' : 'Live Study Session'}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {isHi
                          ? 'टाइमर शुरू करते ही ग्रुप के सभी सदस्यों को आपका विषय और लाइव समय दिखेगा।'
                          : 'Start studying to go live in this room. Completed minutes save straight to your streak & leaderboard.'}
                      </p>
                    </div>
                    <div
                      className={`font-mono-num text-3xl font-bold tracking-tight ${
                        isLiveStudying
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {formatLiveClock(myElapsedSec)}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-12">
                    <select
                      value={sessionSubject}
                      disabled={isLiveStudying}
                      onChange={(e) => setSessionSubject(e.target.value as SubjectId)}
                      className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 disabled:opacity-60 sm:col-span-4 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {SUBJECT_OPTIONS.map((subj) => (
                        <option key={subj} value={subj}>
                          {getSubjectLabel(subj, lang, true)}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={sessionTask}
                      disabled={isLiveStudying}
                      maxLength={100}
                      onChange={(e) => setSessionTask(e.target.value)}
                      placeholder={
                        isHi
                          ? 'अभी क्या पढ़ रहे हैं? (जैसे: Percentage PYQs)'
                          : 'What are you studying? (e.g. Trigonometry PYQs)'
                      }
                      className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 disabled:opacity-60 sm:col-span-5 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />

                    {isLiveStudying ? (
                      <button
                        type="button"
                        onClick={() => void handleStopAndSaveLiveStudy()}
                        className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 sm:col-span-3 whitespace-nowrap"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>{isHi ? 'रोकें व सेव' : 'Stop & Save'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStartLiveStudy()}
                        className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 sm:col-span-3 whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>{isHi ? 'लाइव शुरू' : 'Go Live'}</span>
                      </button>
                    )}
                  </div>

                  {/* Active Live Desk Strip */}
                  <div className="mt-5 border-t border-slate-200/70 pt-4 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {isHi ? 'अभी साथ में लाइव पढ़ रहे सदस्य' : 'Studying together right now'}
                    </p>
                    {liveStudyingMembers.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {isHi
                          ? 'अभी कोई सदस्य लाइव नहीं है — पहला सेशन शुरू करके माहौल बनाएं!'
                          : 'Nobody is live yet — start your session to set the pace for the group.'}
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                        {liveStudyingMembers.map(({ member, elapsedSec }) => (
                          <div
                            key={member.uid}
                            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/55 px-3.5 py-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${getMemberAvatarGradient(
                                  member.uid
                                )}`}
                              >
                                {getMemberInitials(member.displayName)}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                  {member.displayName}
                                  {member.uid === uid && (
                                    <span className="ml-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                      ({isHi ? 'आप' : 'You'})
                                    </span>
                                  )}
                                </p>
                                <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                                  {SUBJECT_OPTIONS.includes(member.currentSubject as SubjectId)
                                    ? getSubjectLabel(member.currentSubject as SubjectId, lang, true)
                                    : member.currentSubject || (isHi ? 'अध्ययन' : 'Studying')}
                                  {member.currentTask ? ` · ${member.currentTask}` : ''}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono-num shrink-0 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                              {formatLiveClock(elapsedSec)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* Competitive Leaderboard */}
                <section className="rounded-xl border border-slate-200/80 bg-white/85 p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {isHi ? 'ग्रुप लीडरबोर्ड' : 'Group Leaderboard'}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {leaderboardPeriod === 'daily'
                          ? isHi
                            ? `आज (${todayKey}) की कुल पढ़ाई के अनुसार रैंक`
                            : `Ranked by today's study time (${todayKey})`
                          : leaderboardPeriod === 'weekly'
                            ? isHi
                              ? `इस सप्ताह (${weekKey} से) की कुल पढ़ाई के अनुसार रैंक`
                              : `Ranked by this week's study time (since ${weekKey})`
                            : isHi
                              ? `इस महीने (${monthKey}) की कुल पढ़ाई के अनुसार रैंक`
                              : `Ranked by this month's study time (${monthKey})`}
                      </p>
                    </div>

                    {/* Segmented Period Switcher */}
                    <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                      {(
                        [
                          { id: 'daily', labelHi: 'आज', labelEn: 'Daily' },
                          { id: 'weekly', labelHi: 'सप्ताह', labelEn: 'Weekly' },
                          { id: 'monthly', labelHi: 'माह', labelEn: 'Monthly' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setLeaderboardPeriod(tab.id)}
                          className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            leaderboardPeriod === tab.id
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {isHi ? tab.labelHi : tab.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Top 3 Podium */}
                  {rankedMembers.length >= 2 && (
                    <div className="mt-5 grid gap-3 sm:grid-cols-3">
                      {rankedMembers.slice(0, 3).map((row, idx) => {
                        const medalTone =
                          idx === 0
                            ? 'border-amber-300/90 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-950/30'
                            : idx === 1
                              ? 'border-slate-300/90 bg-slate-50/80 dark:border-slate-600 dark:bg-slate-800/50'
                              : 'border-orange-200/90 bg-orange-50/60 dark:border-orange-700/40 dark:bg-orange-950/25';
                        return (
                          <div key={row.member.uid} className={`rounded-xl border p-3.5 ${medalTone}`}>
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                                {idx === 0 ? (
                                  <Crown className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                ) : (
                                  <Trophy className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                                )}
                                #{idx + 1}
                              </span>
                              {row.liveNow && (
                                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  LIVE
                                </span>
                              )}
                            </div>
                            <p className="mt-2 truncate text-sm font-bold text-slate-900 dark:text-white">
                              {row.member.displayName}
                            </p>
                            <p className="mt-0.5 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
                              {formatStudyDuration(row.periodMins, lang)}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                              {row.member.currentStreak} {isHi ? 'दिन स्ट्रीक' : 'day streak'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Full Ranked List with Progress Bars */}
                  <div className="mt-5 divide-y divide-slate-200/70 dark:divide-slate-800">
                    {rankedMembers.map((row, idx) => {
                      const pctOfLeader = Math.min(100, Math.round((row.periodMins / leaderMinutes) * 100));
                      const isMe = row.member.uid === uid;
                      const isRowOwner = row.member.role === 'owner';
                      return (
                        <div
                          key={row.member.uid}
                          className={`py-3.5 first:pt-1 last:pb-1 ${
                            isMe ? 'bg-blue-50/45 -mx-2 px-2 rounded-lg dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="font-mono-num w-6 shrink-0 text-sm font-bold text-slate-500 dark:text-slate-400">
                                {idx + 1}
                              </span>
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${getMemberAvatarGradient(
                                  row.member.uid
                                )}`}
                              >
                                {getMemberInitials(row.member.displayName)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                    {row.member.displayName}
                                  </span>
                                  {isMe && (
                                    <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                                      {isHi ? 'आप' : 'You'}
                                    </span>
                                  )}
                                  {isRowOwner && (
                                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                      {isHi ? 'एडमिन' : 'Owner'}
                                    </span>
                                  )}
                                  {row.liveNow && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      LIVE {formatLiveClock(row.elapsedSec)}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                  {row.member.targetExam && <span>{row.member.targetExam}</span>}
                                  {row.member.targetExam && <span aria-hidden="true">·</span>}
                                  <span>
                                    {isHi ? 'आज' : 'Day'}: {formatStudyDuration(row.dailyMins, lang)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {isHi ? 'सप्ताह' : 'Wk'}: {formatStudyDuration(row.weeklyMins, lang)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {isHi ? 'माह' : 'Mo'}: {formatStudyDuration(row.monthlyMins, lang)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0 pl-9 sm:pl-0">
                              <div className="text-right">
                                <p className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                                  {formatStudyDuration(row.periodMins, lang)}
                                </p>
                                <p className="flex items-center justify-end gap-1 text-[11px] font-medium text-amber-700 tabular-nums dark:text-amber-400">
                                  <Flame className="h-3 w-3" />
                                  {row.member.currentStreak}d
                                </p>
                              </div>
                              {!isMe && (
                                <button
                                  type="button"
                                  disabled={sendingMsg}
                                  onClick={() =>
                                    void handleSendChat(
                                      undefined,
                                      isHi
                                        ? `शाबाश ${row.member.displayName}! शानदार पढ़ाई चल रही है`
                                        : `Great pace, ${row.member.displayName}! Keep pushing`,
                                      'cheer'
                                    )
                                  }
                                  className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                  {isHi ? 'प्रोत्साहित करें' : 'Cheer'}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 ml-9 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                idx === 0
                                  ? 'bg-amber-500'
                                  : isMe
                                    ? 'bg-blue-600'
                                    : 'bg-indigo-500/80'
                              }`}
                              style={{ width: `${row.periodMins > 0 ? Math.max(4, pctOfLeader) : 0}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* Right Side Deck: Chart + Live Room Chat */}
              <div className="space-y-5 lg:col-span-4">
                {/* Comparison Chart */}
                <section className="rounded-xl border border-slate-200/80 bg-white/85 p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {leaderboardPeriod === 'daily'
                      ? isHi
                        ? 'आज की तुलना (मिनट)'
                        : 'Today Comparison (min)'
                      : leaderboardPeriod === 'weekly'
                        ? isHi
                          ? 'साप्ताहिक तुलना (मिनट)'
                          : 'Weekly Comparison (min)'
                        : isHi
                          ? 'मासिक तुलना (मिनट)'
                          : 'Monthly Comparison (min)'}
                  </h3>
                  <div className="mt-3 h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [
                            formatStudyDuration(Number(val) || 0, lang),
                            isHi ? 'पढ़ाई' : 'Study',
                          ]}
                        />
                        <Bar dataKey="activeVal" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                {/* Live Room Chat & Check-ins */}
                <section className="flex h-[460px] flex-col rounded-xl border border-slate-200/80 bg-white/85 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
                  <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-3 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isHi ? 'रूम चैट और चेक-इन' : 'Room Chat & Check-ins'}
                      </h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                      {messages.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
                    {messages.length === 0 ? (
                      <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                        {isHi
                          ? 'अभी कोई संदेश नहीं है। अपना आज का लक्ष्य लिखकर शुरुआत करें!'
                          : 'No messages yet. Drop your target for today to kick things off!'}
                      </p>
                    ) : (
                      messages.map((msg) => {
                        const isMine = msg.senderUid === uid;
                        const canDelete = isMine || isOwner;
                        const toneClass =
                          msg.kind === 'checkin'
                            ? 'border-emerald-200/80 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-100'
                            : msg.kind === 'cheer'
                              ? 'border-amber-200/80 bg-amber-50/70 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-100'
                              : isMine
                                ? 'border-blue-200/80 bg-blue-50/80 text-slate-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-slate-100'
                                : 'border-slate-200/80 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100';
                        return (
                          <div
                            key={msg.id}
                            className={`rounded-xl border px-3 py-2 text-xs ${toneClass}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {msg.senderName}
                                {isMine && ` (${isHi ? 'आप' : 'You'})`}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] opacity-65 tabular-nums">
                                  {new Date(msg.createdAtMs).toLocaleTimeString(
                                    isHi ? 'hi-IN' : 'en-IN',
                                    { hour: '2-digit', minute: '2-digit' }
                                  )}
                                </span>
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => void deleteGroupMessage(activeGroupId, msg.id)}
                                    aria-label={isHi ? 'हटाएं' : 'Delete message'}
                                    className="opacity-50 hover:opacity-100"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed">
                              {msg.text}
                            </p>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatBottomRef} />
                  </div>

                  {/* Quick Cheers */}
                  <div className="flex flex-wrap gap-1.5 border-t border-slate-200/60 px-3 pt-2.5 dark:border-slate-800">
                    {(isHi
                      ? ['लक्ष्य पर फोकस रखो!', '50 मिनट स्लॉट शुरू', 'ब्रेक के बाद मिलता हूँ']
                      : ['Stay locked in!', 'Starting 50m sprint', 'Short break, brb']
                    ).map((qText) => (
                      <button
                        key={qText}
                        type="button"
                        disabled={sendingMsg}
                        onClick={() => void handleSendChat(undefined, qText, 'cheer')}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {qText}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={(e) => void handleSendChat(e)} className="flex items-center gap-2 p-3">
                    <input
                      type="text"
                      value={chatText}
                      maxLength={500}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder={isHi ? 'संदेश या लक्ष्य लिखें...' : 'Send a message or goal...'}
                      className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !chatText.trim()}
                      aria-label={isHi ? 'भेजें' : 'Send'}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </section>
              </div>
            </div>
          </>
        )}

        {/* Owner Room Settings Modal */}
        <AnimatePresence>
          {settingsOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
              <motion.form
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                onSubmit={handleSaveSettings}
                className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {isHi ? 'ग्रुप सेटिंग्स' : 'Group Settings'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isHi ? 'ग्रुप का नाम' : 'Group Name'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isHi ? 'परीक्षा फ़ोकस' : 'Exam Focus'}
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={editExamFocus}
                      onChange={(e) => setEditExamFocus(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isHi ? 'विवरण' : 'Description'}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={240}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isHi ? 'दैनिक लक्ष्य (मिनट)' : 'Daily Goal (min)'}
                      </label>
                      <input
                        type="number"
                        min={15}
                        max={720}
                        value={editDailyGoal}
                        onChange={(e) => setEditDailyGoal(Number(e.target.value) || 240)}
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isHi ? 'विज़िबिलिटी' : 'Visibility'}
                      </label>
                      <select
                        value={editVisibility}
                        onChange={(e) => setEditVisibility(e.target.value as GroupVisibility)}
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        <option value="private">{isHi ? 'प्राइवेट (कोड से)' : 'Private (Code)'}</option>
                        <option value="public">{isHi ? 'पब्लिक (खोजें)' : 'Public (Open)'}</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    {isHi ? 'रद्द करें' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="min-h-[40px] rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    {savingSettings ? (isHi ? 'सेव...' : 'Saving...') : (isHi ? 'सेव करें' : 'Save')}
                  </button>
                </div>
              </motion.form>
            </div>
          )}
        </AnimatePresence>

        {/* Confirm Leave / Delete Modal */}
        <AnimatePresence>
          {confirmLeaveOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
              >
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {isOwner
                    ? isHi
                      ? 'यह ग्रुप हमेशा के लिए हटाएं?'
                      : 'Delete this study group?'
                    : isHi
                      ? 'यह ग्रुप छोड़ें?'
                      : 'Leave this study group?'}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {isOwner
                    ? isHi
                      ? 'ग्रुप हटने के बाद इनवाइट कोड बंद हो जाएगा। आपका व्यक्तिगत स्टडी डेटा सुरक्षित रहेगा।'
                      : 'The invite code will stop working. Your personal study records stay safe.'
                    : isHi
                      ? 'आप बाद में इनवाइट कोड से दोबारा जॉइन कर सकते हैं। आपका स्टडी डेटा सुरक्षित रहेगा।'
                      : 'You can rejoin anytime using the invite code. Your personal study time stays safe.'}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmLeaveOpen(false)}
                    className="min-h-[38px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    {isHi ? 'रद्द करें' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={leaving}
                    onClick={() => void handleConfirmLeaveOrDelete()}
                    className="min-h-[38px] rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {leaving
                      ? '...'
                      : isOwner
                        ? isHi
                          ? 'हाँ, हटाएं'
                          : 'Delete'
                        : isHi
                          ? 'हाँ, छोड़ें'
                          : 'Leave'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // =========================================================================
  // Group Study Lobby View (My Groups + Join Code + Discover Public Groups)
  // =========================================================================
  return (
    <div className="space-y-6">
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
              feedback.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="p-0.5 opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero Header + Quick Join Bar */}
      <section className="rounded-xl border border-slate-200/80 bg-white/85 p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
              {isHi ? 'ग्रुप स्टडी और लाइव लीडरबोर्ड' : 'Group Study & Live Leaderboard'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {isHi
                ? 'एक साथ लाइव पढ़ाई करें और रोज़ाना, साप्ताहिक व मासिक कुल पढ़ाई समय की तुलना करें।'
                : 'Study together live and track daily, weekly, and monthly totals side-by-side.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{isHi ? 'नया ग्रुप बनाएं' : 'Create Group'}</span>
          </button>
        </div>

        {/* Join by 6-char invite code */}
        <form
          onSubmit={(e) => void handleJoinByInviteCode(e)}
          className="mt-5 flex flex-col gap-2.5 border-t border-slate-200/70 pt-5 sm:flex-row sm:items-center dark:border-slate-800"
        >
          <input
            type="text"
            value={inviteInput}
            maxLength={6}
            onChange={(e) => setInviteInput(normalizeInviteCode(e.target.value))}
            placeholder={
              isHi ? '6-अक्षर इनवाइट कोड डालें (जैसे: A7K9P2)' : 'Enter 6-character invite code (e.g. A7K9P2)'
            }
            className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-white px-4 font-mono text-sm uppercase tracking-widest text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <button
            type="submit"
            disabled={joiningByCode || inviteInput.length !== 6}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
          >
            <LogIn className="h-4 w-4" />
            <span>{joiningByCode ? (isHi ? 'जुड़ रहे हैं...' : 'Joining...') : (isHi ? 'कोड से जॉइन' : 'Join Room')}</span>
          </button>
        </form>
      </section>

      {/* Personal Study Totals Strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isHi ? 'आपका आज' : 'Your Today'}
          </p>
          <p className="mt-1 font-mono-num text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
            {formatStudyDuration(myTotals.todayMinutes, lang)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isHi ? 'इस सप्ताह' : 'This Week'}
          </p>
          <p className="mt-1 font-mono-num text-xl font-bold text-blue-700 sm:text-2xl dark:text-blue-400">
            {formatStudyDuration(myTotals.weekMinutes, lang)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isHi ? 'इस महीने' : 'This Month'}
          </p>
          <p className="mt-1 font-mono-num text-xl font-bold text-indigo-700 sm:text-2xl dark:text-indigo-400">
            {formatStudyDuration(myTotals.monthMinutes, lang)}
          </p>
        </div>
      </div>

      {/* My Joined Groups */}
      <section className="rounded-xl border border-slate-200/80 bg-white/85 p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          {isHi ? 'मेरे स्टडी ग्रुप्स' : 'My Study Groups'}
        </h3>
        {joinedGroups.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300/80 p-6 text-center dark:border-slate-700">
            <Users className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              {isHi
                ? 'आप अभी किसी स्टडी ग्रुप में शामिल नहीं हैं।'
                : "You haven't joined any study groups yet."}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isHi
                ? 'नया ग्रुप बनाकर अपने दोस्तों को कोड भेजें, या नीचे पब्लिक रूम जॉइन करें।'
                : 'Create your own room and share the invite code, or join a public group below.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {joinedGroups.map((grp) => (
              <div
                key={grp.groupId}
                className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{grp.examFocus}</span>
                    <span className="inline-flex shrink-0 items-center gap-1">
                      {grp.visibility === 'private' ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Globe className="h-3 w-3" />
                      )}
                      {grp.visibility === 'private'
                        ? isHi
                          ? 'प्राइवेट'
                          : 'Private'
                        : isHi
                          ? 'पब्लिक'
                          : 'Public'}
                    </span>
                  </div>
                  <h4 className="mt-1.5 truncate text-base font-bold text-slate-900 dark:text-white">
                    {grp.name}
                  </h4>
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteCode(grp.inviteCode)}
                      className="inline-flex items-center gap-1 font-mono font-bold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {grp.inviteCode}
                      {copiedCode === grp.inviteCode ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>{grp.role === 'owner' ? (isHi ? 'एडमिन' : 'Owner') : (isHi ? 'सदस्य' : 'Member')}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveGroupId(grp.groupId)}
                  className="mt-4 inline-flex min-h-[38px] w-full items-center justify-center rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  {isHi ? 'लाइव रूम खोलें' : 'Enter Live Room'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Discover Public Study Groups */}
      <section className="rounded-xl border border-slate-200/80 bg-white/85 p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isHi ? 'पब्लिक स्टडी रूम्स खोजें' : 'Discover Public Study Groups'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isHi
                ? 'अन्य अभ्यर्थियों द्वारा बनाए गए खुले ग्रुप्स में तुरंत जुड़ें'
                : 'Open study rooms created by real learners preparing alongside you'}
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPublic}
            onClick={() => void loadPublicGroups()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingPublic ? 'animate-spin' : ''}`} />
            <span>{isHi ? 'रिफ्रेश' : 'Refresh'}</span>
          </button>
        </div>

        {loadingPublic ? (
          <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {isHi ? 'पब्लिक ग्रुप्स खोजे जा रहे हैं...' : 'Loading public rooms...'}
          </p>
        ) : publicGroups.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {isHi
              ? 'अभी कोई पब्लिक ग्रुप नहीं बना है। ऊपर से पहला पब्लिक ग्रुप बनाएं!'
              : 'No public groups yet. Create the first open study room above!'}
          </p>
        ) : (
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {publicGroups.map((grp) => {
              const alreadyJoined = joinedIdsSet.has(grp.id);
              return (
                <div
                  key={grp.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{grp.examFocus}</span>
                      <span className="shrink-0 tabular-nums">
                        {grp.memberCount} {isHi ? 'सदस्य' : 'members'}
                      </span>
                    </div>
                    <h4 className="mt-1.5 truncate text-base font-bold text-slate-900 dark:text-white">
                      {grp.name}
                    </h4>
                    {grp.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                        {grp.description}
                      </p>
                    )}
                    <p className="mt-2 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {isHi ? 'दैनिक लक्ष्य' : 'Daily goal'}: {formatStudyDuration(grp.dailyGoalMinutes, lang)} ·{' '}
                      {isHi ? 'एडमिन' : 'by'} {grp.ownerName}
                    </p>
                  </div>

                  {alreadyJoined ? (
                    <button
                      type="button"
                      onClick={() => setActiveGroupId(grp.id)}
                      className="mt-4 inline-flex min-h-[38px] w-full items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200"
                    >
                      {isHi ? 'लाइव रूम खोलें' : 'Open Room'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={joiningPublicId === grp.id}
                      onClick={() => void handleJoinPublicGroup(grp)}
                      className="mt-4 inline-flex min-h-[38px] w-full items-center justify-center rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
                    >
                      {joiningPublicId === grp.id
                        ? isHi
                          ? 'जुड़ रहे हैं...'
                          : 'Joining...'
                        : isHi
                          ? 'ग्रुप जॉइन करें'
                          : 'Join Group'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create Group Modal */}
      <AnimatePresence>
        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <motion.form
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onSubmit={handleCreateGroup}
              className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {isHi ? 'नया स्टडी ग्रुप बनाएं' : 'Create Study Group'}
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isHi ? 'ग्रुप का नाम' : 'Group Name'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={isHi ? 'जैसे: SSC CGL 2026 Warriors' : 'e.g. SSC CGL 2026 Warriors'}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isHi ? 'परीक्षा फ़ोकस' : 'Exam Focus'}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={newExamFocus}
                    onChange={(e) => setNewExamFocus(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {EXAM_FOCUS_PRESETS.slice(0, 6).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setNewExamFocus(preset)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${
                          newExamFocus === preset
                            ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isHi ? 'संक्षिप्त विवरण (वैकल्पिक)' : 'Short Description (optional)'}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder={
                      isHi
                        ? 'जैसे: रोज़ सुबह 6 बजे से 10 बजे तक लाइव पढ़ाई'
                        : 'e.g. Daily 6–10 AM deep focus squad'
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isHi ? 'दैनिक लक्ष्य (मिनट)' : 'Daily Goal (min)'}
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={720}
                      value={newDailyGoal}
                      onChange={(e) => setNewDailyGoal(Number(e.target.value) || 240)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isHi ? 'रूम का प्रकार' : 'Visibility'}
                    </label>
                    <select
                      value={newVisibility}
                      onChange={(e) => setNewVisibility(e.target.value as GroupVisibility)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="private">{isHi ? 'प्राइवेट (केवल कोड)' : 'Private (Code Only)'}</option>
                      <option value="public">{isHi ? 'पब्लिक (सभी के लिए)' : 'Public (Open)'}</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={creating || !newName.trim()}
                  className="min-h-[40px] rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {creating ? (isHi ? 'बन रहा है...' : 'Creating...') : (isHi ? 'ग्रुप बनाएं' : 'Create')}
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
