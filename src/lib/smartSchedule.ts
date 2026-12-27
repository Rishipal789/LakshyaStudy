import type { Language, StudyTarget, TargetPriority, TimeSlot } from '../types';

export type ScheduleStartMode = 'now' | 'morning';

export interface SmartScheduledItem {
  target: StudyTarget;
  effectivePriority: TargetPriority;
  suggestedSlot: TimeSlot;
  suggestedTime: string; // HH:MM 24h
  endTime: string; // HH:MM 24h
  breakAfterMinutes: number;
  reasonHi: string;
  reasonEn: string;
}

export interface SmartSchedulePlan {
  items: SmartScheduledItem[];
  totalStudyMinutes: number;
  totalBreakMinutes: number;
  startTime: string;
  finishTime: string;
  counts: Record<TargetPriority, number>;
}

const PRIORITY_WEIGHT: Record<TargetPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export function getEffectivePriority(target: Pick<StudyTarget, 'priority'>): TargetPriority {
  return target.priority || 'medium';
}

export function getNextPriority(current: TargetPriority): TargetPriority {
  if (current === 'low') return 'medium';
  if (current === 'medium') return 'high';
  return 'low';
}

export function getPriorityMeta(
  priority: TargetPriority,
  lang: Language
): { label: string; shortLabel: string; textClass: string } {
  if (priority === 'high') {
    return {
      label: lang === 'hi' ? 'उच्च प्राथमिकता' : 'High Priority',
      shortLabel: lang === 'hi' ? 'उच्च' : 'High',
      textClass: 'text-rose-700 font-semibold',
    };
  }
  if (priority === 'low') {
    return {
      label: lang === 'hi' ? 'कम प्राथमिकता' : 'Low Priority',
      shortLabel: lang === 'hi' ? 'कम' : 'Low',
      textClass: 'text-slate-500 font-medium',
    };
  }
  return {
    label: lang === 'hi' ? 'मध्यम प्राथमिकता' : 'Medium Priority',
    shortLabel: lang === 'hi' ? 'मध्यम' : 'Medium',
    textClass: 'text-amber-700 font-medium',
  };
}

function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function minutesToTimeSlot(totalMinutes: number): TimeSlot {
  const hour = Math.floor(totalMinutes / 60);
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  if (hour < 21) return 'evening';
  return 'night';
}

function computeInitialStartMinutes(isToday: boolean, mode: ScheduleStartMode, now: Date): number {
  if (!isToday || mode === 'morning') {
    return 8 * 60; // 08:00 AM balanced morning start
  }
  const currentMins = now.getHours() * 60 + now.getMinutes();
  // Round up to next clean 15-minute boundary
  const rounded = Math.ceil(currentMins / 15) * 15;
  // Before 06:30, suggest starting at 07:00; after 22:00, clamp sensibly so tasks fit today
  if (rounded < 6 * 60 + 30) return 7 * 60;
  if (rounded > 22 * 60) return 21 * 60;
  return rounded;
}

/**
 * Generates a balanced study routine by reordering pending tasks based on:
 * 1. Priority leadership (High -> Medium -> Low)
 * 2. Cognitive load balancing (alternating deep focus >=45m blocks with lighter <45m sessions
 *    to avoid back-to-back fatigue while still tackling important work during peak energy)
 * 3. Subject variety (avoids repeating the exact same subject consecutively when alternatives exist)
 * 4. Recovery break pacing (10-15 min breaks between sessions + midday lunch gap)
 */
export function generateSmartSchedule(
  targets: StudyTarget[],
  options: { isToday: boolean; startMode: ScheduleStartMode; now?: Date }
): SmartSchedulePlan {
  const pending = targets.filter((t) => !t.completed);
  const counts: Record<TargetPriority, number> = { high: 0, medium: 0, low: 0 };

  for (const item of pending) {
    counts[getEffectivePriority(item)] += 1;
  }

  if (pending.length === 0) {
    const startMins = computeInitialStartMinutes(options.isToday, options.startMode, options.now || new Date());
    const hhmm = minutesToHHMM(startMins);
    return {
      items: [],
      totalStudyMinutes: 0,
      totalBreakMinutes: 0,
      startTime: hhmm,
      finishTime: hhmm,
      counts,
    };
  }

  // Remaining pool for greedy balanced selection
  const pool = pending.map((target) => ({
    target,
    priority: getEffectivePriority(target),
    weight: PRIORITY_WEIGHT[getEffectivePriority(target)],
    duration: Math.max(5, target.durationMinutes || 30),
    isHeavy: (target.durationMinutes || 30) >= 45,
  }));

  const ordered: Array<{
    target: StudyTarget;
    priority: TargetPriority;
    duration: number;
    reasonHi: string;
    reasonEn: string;
  }> = [];

  let consecutiveHeavyMinutes = 0;
  let lastSubject: string | null = null;
  let lastWasHeavy = false;

  while (pool.length > 0) {
    const position = ordered.length;
    const needsBreather = consecutiveHeavyMinutes >= 75 || (lastWasHeavy && consecutiveHeavyMinutes >= 60);

    // Score every remaining candidate for the current slot
    let bestIdx = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      let score = 0;

      // Strong priority foundation (High leads peak energy, Low winds down)
      score += cand.weight * 40;

      if (position === 0) {
        // First session ("Eat the Frog"): favor high-priority substantial focus block
        if (cand.priority === 'high') score += 22;
        if (cand.duration >= 30 && cand.duration <= 75) score += 12;
        else if (cand.duration > 75) score += 8;
      } else if (needsBreather) {
        // After sustained heavy work, prefer a shorter / lighter session to sustain energy
        if (!cand.isHeavy) {
          score += 36;
          if (cand.duration <= 30) score += 10;
        } else {
          score -= 18;
        }
      } else {
        // Normal pacing: alternate heavy and light durations smoothly
        if (lastWasHeavy && !cand.isHeavy) {
          score += 18;
        } else if (!lastWasHeavy && cand.isHeavy) {
          score += 14;
        }
        // Slightly prefer tackling longer sessions earlier within the same priority tier
        score += Math.min(12, cand.duration / 8);
      }

      // Subject variety bonus: avoid two consecutive sessions of the same subject
      if (lastSubject && cand.target.subject !== lastSubject) {
        score += 14;
      } else if (lastSubject && cand.target.subject === lastSubject) {
        score -= 10;
      }

      // Deterministic tie-breaker: preserve earlier creation order
      score -= i * 0.01;

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const picked = pool.splice(bestIdx, 1)[0];

    let reasonHi: string;
    let reasonEn: string;
    if (position === 0 && picked.priority === 'high') {
      reasonHi = 'पीक फोकस · सबसे पहले उच्च प्राथमिकता वाला लक्ष्य';
      reasonEn = 'Peak focus · High-priority anchor session first';
    } else if (needsBreather && !picked.isHeavy) {
      reasonHi = 'बैलेंस ब्रेक · लंबे सेशन के बाद हल्का टारगेट';
      reasonEn = 'Energy balance · Lighter task after deep focus';
    } else if (picked.priority === 'high') {
      reasonHi = picked.isHeavy
        ? 'उच्च प्राथमिकता · गहन अभ्यास सत्र'
        : 'उच्च प्राथमिकता · तेज़ फोकस सत्र';
      reasonEn = picked.isHeavy
        ? 'High priority · Deep focus block'
        : 'High priority · Focused quick win';
    } else if (picked.priority === 'low') {
      reasonHi = 'कम प्राथमिकता · हल्का रिवीज़न और समापन';
      reasonEn = 'Low priority · Light review & wind-down';
    } else if (lastSubject && picked.target.subject !== lastSubject) {
      reasonHi = 'विषय विविधता · दिमाग तरोताज़ा रखने के लिए संतुलित क्रम';
      reasonEn = 'Subject variety · Keeps mental freshness high';
    } else {
      reasonHi = 'मध्यम प्राथमिकता · नियमित प्रगति सत्र';
      reasonEn = 'Medium priority · Steady progress block';
    }

    ordered.push({
      target: picked.target,
      priority: picked.priority,
      duration: picked.duration,
      reasonHi,
      reasonEn,
    });

    if (picked.isHeavy) {
      consecutiveHeavyMinutes += picked.duration;
      lastWasHeavy = true;
    } else {
      consecutiveHeavyMinutes = 0;
      lastWasHeavy = false;
    }
    lastSubject = picked.target.subject;
  }

  // Assign realistic start/end times and breaks
  const now = options.now || new Date();
  let cursor = computeInitialStartMinutes(options.isToday, options.startMode, now);
  const startTime = minutesToHHMM(cursor);

  const items: SmartScheduledItem[] = [];
  let totalStudyMinutes = 0;
  let totalBreakMinutes = 0;

  // Compute remaining total minutes to scale breaks gently if day is very full
  const rawTotalStudy = ordered.reduce((acc, item) => acc + item.duration, 0);
  const availableUntilNight = Math.max(60, 23 * 60 + 30 - cursor);
  const tightSchedule = rawTotalStudy + ordered.length * 12 > availableUntilNight;

  ordered.forEach((entry, index) => {
    // Natural midday lunch gap if scheduling from morning and crossing 13:00
    if (
      options.startMode === 'morning' &&
      index > 0 &&
      cursor >= 12 * 60 + 45 &&
      cursor < 13 * 60 + 45 &&
      !tightSchedule
    ) {
      cursor = 14 * 60;
    }

    const startMins = Math.min(cursor, 23 * 60 + 30);
    const endMins = Math.min(startMins + entry.duration, 23 * 60 + 55);
    const isLast = index === ordered.length - 1;
    const breakAfterMinutes = isLast
      ? 0
      : tightSchedule
        ? 5
        : entry.duration >= 45
          ? 15
          : 10;

    items.push({
      target: entry.target,
      effectivePriority: entry.priority,
      suggestedSlot: minutesToTimeSlot(startMins),
      suggestedTime: minutesToHHMM(startMins),
      endTime: minutesToHHMM(endMins),
      breakAfterMinutes,
      reasonHi: entry.reasonHi,
      reasonEn: entry.reasonEn,
    });

    totalStudyMinutes += entry.duration;
    totalBreakMinutes += breakAfterMinutes;
    cursor = endMins + breakAfterMinutes;
  });

  const finishTime = items.length > 0 ? items[items.length - 1].endTime : startTime;

  return {
    items,
    totalStudyMinutes,
    totalBreakMinutes,
    startTime,
    finishTime,
    counts,
  };
}

/**
 * Produces the updated targets array for a day after applying a SmartSchedulePlan:
 * - Reorders pending targets according to the balanced plan
 * - Updates their timeSlot, scheduledTime, and smartOrder
 * - Keeps completed targets intact at the end
 */
export function buildAppliedSmartTargets(
  allDayTargets: StudyTarget[],
  plan: SmartSchedulePlan
): StudyTarget[] {
  const planMap = new Map<string, { item: SmartScheduledItem; order: number }>();
  plan.items.forEach((item, idx) => {
    planMap.set(item.target.id, { item, order: idx });
  });

  const orderedPending: StudyTarget[] = plan.items.map((item, idx) => ({
    ...item.target,
    priority: item.effectivePriority,
    timeSlot: item.suggestedSlot,
    scheduledTime: item.suggestedTime,
    smartOrder: idx,
  }));

  const completedOrUnplanned = allDayTargets
    .filter((t) => !planMap.has(t.id))
    .map((t) => ({ ...t }));

  return [...orderedPending, ...completedOrUnplanned];
}
