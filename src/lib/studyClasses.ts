import type { SubjectId } from '../types';
import { buildYouTubeMusicEmbedUrl, parseYouTubeMusicUrl } from './youtube';

export type StudyPlatformId =
  | 'youtube'
  | 'pw'
  | 'unacademy'
  | 'khan'
  | 'nptel'
  | 'coursera'
  | 'studyiq'
  | 'drishti'
  | 'vimeo'
  | 'gdrive'
  | 'other';

export interface SavedStudyClass {
  id: string;
  title: string;
  url: string;
  platform: StudyPlatformId;
  subject: SubjectId;
  createdAt: string;
}

export interface StudyPlatformPreset {
  id: StudyPlatformId;
  name: string;
  homeUrl: string;
  hintHi: string;
  hintEn: string;
  embedSupported: boolean;
}

export const STUDY_PLATFORM_PRESETS: StudyPlatformPreset[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    homeUrl: 'https://www.youtube.com',
    hintHi: 'ऐप के अंदर सीधा वीडियो व प्लेलिस्ट प्लेबैक',
    hintEn: 'Direct in-app video & playlist playback',
    embedSupported: true,
  },
  {
    id: 'pw',
    name: 'Physics Wallah (PW)',
    homeUrl: 'https://www.pw.live/study',
    hintHi: 'PW ऐप/वेब क्लास + लाइव वॉच ट्रैकिंग',
    hintEn: 'PW live & recorded batch classes + watch timer',
    embedSupported: false,
  },
  {
    id: 'unacademy',
    name: 'Unacademy',
    homeUrl: 'https://unacademy.com',
    hintHi: 'Unacademy लाइव क्लास + बैकग्राउंड वॉच ट्रैकर',
    hintEn: 'Unacademy classes + background watch tracker',
    embedSupported: false,
  },
  {
    id: 'khan',
    name: 'Khan Academy',
    homeUrl: 'https://www.khanacademy.org',
    hintHi: 'मुफ़्त मैथ व साइंस लेसन',
    hintEn: 'Free Math & Science lessons',
    embedSupported: false,
  },
  {
    id: 'nptel',
    name: 'NPTEL / SWAYAM',
    homeUrl: 'https://nptel.ac.in',
    hintHi: 'IIT / IISc लेक्चर व कोर्स',
    hintEn: 'IIT / IISc lectures & courses',
    embedSupported: false,
  },
  {
    id: 'studyiq',
    name: 'StudyIQ',
    homeUrl: 'https://www.studyiq.com',
    hintHi: 'UPSC, SSC व स्टेट PCS क्लासेस',
    hintEn: 'UPSC, SSC & State PCS classes',
    embedSupported: false,
  },
  {
    id: 'drishti',
    name: 'Drishti IAS',
    homeUrl: 'https://www.drishtiias.com',
    hintHi: 'UPSC व हिन्दी माध्यम स्टडी',
    hintEn: 'UPSC & Hindi medium study',
    embedSupported: false,
  },
  {
    id: 'coursera',
    name: 'Coursera / Udemy',
    homeUrl: 'https://www.coursera.org',
    hintHi: 'ऑनलाइन सर्टिफिकेट व स्किल कोर्स',
    hintEn: 'Online courses & lectures',
    embedSupported: false,
  },
];

export interface ResolvedClassMedia {
  platform: StudyPlatformId;
  platformLabel: string;
  embedUrl: string | null;
  externalUrl: string;
  youtubeVideoId: string | null;
  canEmbed: boolean;
}

const SAVED_CLASSES_STORAGE_KEY = 'lakshyastudy_saved_classes_v1';

export function normalizeClassUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function resolveStudyClassMedia(rawUrl: string): ResolvedClassMedia | null {
  const normalized = normalizeClassUrl(rawUrl);
  if (!normalized) return null;

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  // 1. YouTube (single video, shorts, live, or playlist)
  const ytSource = parseYouTubeMusicUrl(normalized);
  if (ytSource) {
    const embedUrl = buildYouTubeMusicEmbedUrl({
      videoId: ytSource.videoId,
      playlistId: ytSource.playlistId,
      autoplay: true,
    });
    return {
      platform: 'youtube',
      platformLabel: 'YouTube',
      embedUrl,
      externalUrl: normalized,
      youtubeVideoId: ytSource.videoId,
      canEmbed: Boolean(embedUrl),
    };
  }

  // 2. Vimeo embed
  if (host.includes('vimeo.com')) {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{6,12})/);
    const vimeoId = match?.[1] || null;
    return {
      platform: 'vimeo',
      platformLabel: 'Vimeo',
      embedUrl: vimeoId ? `https://player.vimeo.com/video/${vimeoId}?autoplay=1` : null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: Boolean(vimeoId),
    };
  }

  // 3. Google Drive shared video/lecture preview
  if (host === 'drive.google.com') {
    const match = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const fileId = match?.[1] || parsed.searchParams.get('id');
    return {
      platform: 'gdrive',
      platformLabel: 'Google Drive',
      embedUrl: fileId ? `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview` : null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: Boolean(fileId),
    };
  }

  // 4. Known study platforms (external tab + background watch-time tracker)
  if (host.includes('pw.live') || host.includes('physicswallah')) {
    return {
      platform: 'pw',
      platformLabel: 'Physics Wallah (PW)',
      embedUrl: null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: false,
    };
  }
  if (host.includes('unacademy.com')) {
    return {
      platform: 'unacademy',
      platformLabel: 'Unacademy',
      embedUrl: null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: false,
    };
  }
  if (host.includes('khanacademy.org')) {
    return {
      platform: 'khan',
      platformLabel: 'Khan Academy',
      embedUrl: null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: false,
    };
  }
  if (host.includes('nptel.ac.in') || host.includes('swayam.gov.in')) {
    return {
      platform: 'nptel',
      platformLabel: 'NPTEL / SWAYAM',
      embedUrl: null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: false,
    };
  }
  if (host.includes('coursera.org') || host.includes('udemy.com')) {
    return {
      platform: 'coursera',
      platformLabel: host.includes('udemy.com') ? 'Udemy' : 'Coursera',
      embedUrl: null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: false,
    };
  }
  if (host.includes('studyiq.com')) {
    return {
      platform: 'studyiq',
      platformLabel: 'StudyIQ',
      embedUrl: null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: false,
    };
  }
  if (host.includes('drishtiias.com')) {
    return {
      platform: 'drishti',
      platformLabel: 'Drishti IAS',
      embedUrl: null,
      externalUrl: normalized,
      youtubeVideoId: null,
      canEmbed: false,
    };
  }

  return {
    platform: 'other',
    platformLabel: host.replace(/^www\./, ''),
    embedUrl: null,
    externalUrl: normalized,
    youtubeVideoId: null,
    canEmbed: false,
  };
}

export function loadSavedStudyClasses(): SavedStudyClass[] {
  try {
    const raw = localStorage.getItem(SAVED_CLASSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedStudyClass =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SavedStudyClass).id === 'string' &&
          typeof (item as SavedStudyClass).url === 'string' &&
          typeof (item as SavedStudyClass).title === 'string'
      )
      .slice(0, 40);
  } catch {
    return [];
  }
}

export function saveSavedStudyClasses(items: SavedStudyClass[]): void {
  try {
    localStorage.setItem(SAVED_CLASSES_STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}
