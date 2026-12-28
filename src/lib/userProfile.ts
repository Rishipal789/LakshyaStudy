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

export function isSafeAvatarUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 35000) return false;
  return trimmed.startsWith('data:image/') || trimmed.startsWith('https://');
}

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
    const out: UserProfile = {
      name,
      targetExam,
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
    if (isSafeAvatarUrl(parsed.photoDataUrl)) {
      out.photoDataUrl = parsed.photoDataUrl.trim();
    }
    if (typeof parsed.phoneNumber === 'string' && parsed.phoneNumber.trim()) {
      out.phoneNumber = parsed.phoneNumber.trim().slice(0, 32);
    }
    return out;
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

export async function compressAvatarFileToDataUrl(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick an image under 10 MB.');
  }

  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        try {
          const SIZE = 160;
          const canvas = document.createElement('canvas');
          canvas.width = SIZE;
          canvas.height = SIZE;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Image processing is not supported on this device.'));
            return;
          }

          // Center-crop square avatar
          const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
          const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, SIZE, SIZE);

          let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          if (dataUrl.length > 32000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.52);
          }
          if (dataUrl.length > 35000) {
            reject(new Error('Compressed image is still too large. Please pick a simpler photo.'));
            return;
          }
          resolve(dataUrl);
        } catch {
          reject(new Error('Could not process profile photo.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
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
