export function extractYouTubeVideoId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'music.youtube.com',
    ]);
    if (!allowedHosts.has(host)) return null;

    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else {
      const match = parsed.pathname.match(/^\/(?:shorts|live|embed|v)\/([a-zA-Z0-9_-]{11})/);
      if (match) videoId = match[1];
    }

    return /^[a-zA-Z0-9_-]{11}$/.test(videoId) ? videoId : null;
  } catch {
    return null;
  }
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export interface YouTubeMusicSource {
  videoId: string | null;
  playlistId: string | null;
}

export interface YouTubeMusicPreset {
  id: string;
  titleHi: string;
  titleEn: string;
  subtitleHi?: string;
  subtitleEn?: string;
  videoId?: string | null;
  playlistId?: string | null;
  isCustom?: boolean;
  rawUrl?: string;
}

export type FocusMusicMode = 'ambient' | 'youtube';

const YT_MUSIC_SAVED_KEY = 'lakshyastudy_yt_music_saved_v1';
const FOCUS_MUSIC_MODE_KEY = 'lakshyastudy_focus_music_mode_v1';

export const CURATED_YT_MUSIC_PRESETS: YouTubeMusicPreset[] = [
  {
    id: 'yt-lofi-girl',
    titleHi: 'लो-फाई स्टडी रेडियो',
    titleEn: 'Lofi Study Radio',
    subtitleHi: '24/7 शांत स्टडी बीट्स',
    subtitleEn: '24/7 beats to study to',
    videoId: 'jfKfPfyJRdk',
  },
  {
    id: 'yt-synthwave-study',
    titleHi: 'सिंथवेव फोकस',
    titleEn: 'Synthwave Focus',
    subtitleHi: '24/7 डीप फोकस म्यूज़िक',
    subtitleEn: '24/7 deep focus beats',
    videoId: '4xDzrJKXOOY',
  },
  {
    id: 'yt-piano-study',
    titleHi: 'पियानो व क्लासिकल',
    titleEn: 'Piano & Classical',
    subtitleHi: 'एकाग्रता के लिए शांत संगीत',
    subtitleEn: 'Calm instrumental study',
    videoId: '4oStw0r33so',
  },
  {
    id: 'yt-chill-session',
    titleHi: 'डीप स्टडी सेशन',
    titleEn: 'Deep Study Session',
    subtitleHi: 'बिना लिरिक्स चिल बीट्स',
    subtitleEn: 'Instrumental chill mix',
    videoId: 'lTRiuFIWV54',
  },
];

export function parseYouTubeMusicUrl(raw: string): YouTubeMusicSource | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'music.youtube.com',
    ]);
    if (!allowedHosts.has(host)) return null;

    const videoId = extractYouTubeVideoId(trimmed);
    const rawList = parsed.searchParams.get('list')?.trim() || '';
    const playlistId = /^[a-zA-Z0-9_-]{10,120}$/.test(rawList) ? rawList : null;

    if (!videoId && !playlistId) return null;
    return { videoId, playlistId };
  } catch {
    return null;
  }
}

export function buildYouTubeMusicEmbedUrl(source: {
  videoId?: string | null;
  playlistId?: string | null;
  autoplay?: boolean;
}): string | null {
  const params = new URLSearchParams({
    autoplay: source.autoplay ? '1' : '0',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });

  if (source.videoId) {
    if (source.playlistId) {
      params.set('list', source.playlistId);
    }
    return `https://www.youtube.com/embed/${encodeURIComponent(source.videoId)}?${params.toString()}`;
  }

  if (source.playlistId) {
    params.set('list', source.playlistId);
    return `https://www.youtube.com/embed/videoseries?${params.toString()}`;
  }

  return null;
}

export function loadFocusMusicMode(): FocusMusicMode {
  try {
    const saved = localStorage.getItem(FOCUS_MUSIC_MODE_KEY);
    if (saved === 'ambient' || saved === 'youtube') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'ambient';
}

export function saveFocusMusicMode(mode: FocusMusicMode): void {
  try {
    localStorage.setItem(FOCUS_MUSIC_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function loadSavedYtMusicPresets(): YouTubeMusicPreset[] {
  try {
    const raw = localStorage.getItem(YT_MUSIC_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is YouTubeMusicPreset =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as YouTubeMusicPreset).id === 'string' &&
          typeof (item as YouTubeMusicPreset).titleEn === 'string' &&
          Boolean((item as YouTubeMusicPreset).videoId || (item as YouTubeMusicPreset).playlistId)
      )
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveSavedYtMusicPresets(items: YouTubeMusicPreset[]): void {
  try {
    localStorage.setItem(YT_MUSIC_SAVED_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // ignore storage errors
  }
}

