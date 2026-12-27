import type { Language, UserProfile } from '../types';

const USER_PROFILE_STORAGE_KEY = 'lakshyastudy_user_profile_v1';

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

export interface TimeGreetingInfo {
  period: GreetingPeriod;
  salutation: string;
  message: string;
}

export const POPULAR_TARGET_EXAMS: string[] = [
  'UPSC CSE',
  'JEE Main / Adv',
  'NEET UG',
  'SSC CGL / CHSL',
  'Banking (IBPS / SBI)',
  'GATE',
  'CAT',
  'CUET',
  'Class 10 / 12 Boards',
  'State PCS',
  'NDA / CDS',
  'CA / CS',
];

export function loadUserProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile> | null;
    if (
      !parsed ||
      typeof parsed.name !== 'string' ||
      typeof parsed.targetExam !== 'string'
    ) {
      return null;
    }
    const name = parsed.name.trim();
    const targetExam = parsed.targetExam.trim();
    if (!name || !targetExam) return null;
    return {
      name,
      targetExam,
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function getGreetingPeriod(date: Date = new Date()): GreetingPeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function getTimeBasedGreeting(
  lang: Language,
  date: Date = new Date()
): TimeGreetingInfo {
  const period = getGreetingPeriod(date);

  if (lang === 'hi') {
    switch (period) {
      case 'morning':
        return {
          period,
          salutation: 'नमस्ते, सुप्रभात',
          message: 'नई सुबह, स्पष्ट लक्ष्य — आज की पढ़ाई की शानदार शुरुआत करें।',
        };
      case 'afternoon':
        return {
          period,
          salutation: 'नमस्ते, शुभ दोपहर',
          message: 'अपनी एकाग्रता बनाए रखें — हर फोकस सेशन आपको लक्ष्य के करीब लाता है।',
        };
      case 'evening':
        return {
          period,
          salutation: 'नमस्ते, शुभ संध्या',
          message: 'रिवीज़न करने, डाउट सुलझाने और आज के टारगेट्स पूरे करने का बेहतरीन समय।',
        };
      case 'night':
        return {
          period,
          salutation: 'नमस्ते, शुभ रात्रि',
          message: 'शांत रात में गहरी पढ़ाई — आज का लक्ष्य पूरा करें और भरपूर आराम भी लें।',
        };
    }
  }

  switch (period) {
    case 'morning':
      return {
        period,
        salutation: 'Hello, Good Morning',
        message: 'Fresh mind, clear goals — let’s make today’s study session count.',
      };
    case 'afternoon':
      return {
        period,
        salutation: 'Hello, Good Afternoon',
        message: 'Keep the momentum steady — one deep focus session at a time.',
      };
    case 'evening':
      return {
        period,
        salutation: 'Hello, Good Evening',
        message: 'Great time to revise key topics, clear doubts, and finish today’s targets.',
      };
    case 'night':
      return {
        period,
        salutation: 'Hello, Good Night',
        message: 'Quiet hours build strong results — wrap up your goals and rest well.',
      };
  }
}
