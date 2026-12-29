export interface WikimediaSummaryResult {
  imageUrl: string;
  extract: string;
}

export interface WordImageResult {
  imageUrl: string;
  extract: string;
  providerId: string;
  providerLabel: string;
}

export interface WordImageProvider {
  id: string;
  label: string;
  fetchImage: (word: string, timeoutMs: number) => Promise<WordImageResult | null>;
}

interface WikipediaSummaryPayload {
  type?: string;
  description?: string;
  extract?: string;
  thumbnail?: {
    source?: string;
  };
}

interface CommonsSearchPayload {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          thumburl?: string;
          url?: string;
          mime?: string;
        }>;
      }
    >;
  };
}

function createTimedFetch(timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer)
  };
}

/**
 * Fetch exact Wikipedia REST page summary thumbnail with timeout.
 * Filters out disambiguation pages and entries without thumbnails.
 */
export async function fetchWikimediaSummary(
  word: string,
  timeoutMs = 4000
): Promise<WikimediaSummaryResult | null> {
  const cleanWord = word.trim();
  if (!cleanWord) return null;

  const { signal, cleanup } = createTimedFetch(timeoutMs);
  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanWord)}`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;

    const data = (await res.json()) as WikipediaSummaryPayload;
    if (!data || data.type === 'disambiguation') return null;

    const imageUrl = data.thumbnail?.source?.trim();
    if (!imageUrl) return null;

    const extract = (data.description || data.extract || '').trim().slice(0, 120);
    return { imageUrl, extract };
  } catch {
    return null;
  } finally {
    cleanup();
  }
}

async function fetchCommonsImage(
  word: string,
  timeoutMs: number
): Promise<WordImageResult | null> {
  const cleanWord = word.trim();
  if (!cleanWord) return null;

  const { signal, cleanup } = createTimedFetch(timeoutMs);
  try {
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrnamespace=6&gsrlimit=1&gsrsearch=${encodeURIComponent(`${cleanWord} photo`)}` +
      `&prop=imageinfo&iiprop=url|mime&iiurlwidth=480&format=json&origin=*`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;

    const data = (await res.json()) as CommonsSearchPayload;
    const pages = Object.values(data.query?.pages ?? {});
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      if (info.mime && !/^image\/(jpeg|png|webp|gif)$/i.test(info.mime)) continue;
      const imageUrl = (info.thumburl || info.url || '').trim();
      if (!imageUrl) continue;
      const labelTitle = (page.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
      return {
        imageUrl,
        extract: labelTitle.slice(0, 100),
        providerId: 'wikimedia_commons',
        providerLabel: 'Wikimedia Commons'
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    cleanup();
  }
}

function getEnvImageProxyTemplate(): string {
  try {
    const raw = (import.meta as { env?: Record<string, string | undefined> }).env
      ?.VITE_IMAGE_PROXY_URL;
    return (raw || '').trim();
  } catch {
    return '';
  }
}

function createDefaultProviders(): WordImageProvider[] {
  const providers: WordImageProvider[] = [];
  const proxyTemplate = getEnvImageProxyTemplate();

  if (proxyTemplate) {
    providers.push({
      id: 'custom_proxy',
      label: '国内镜像图源',
      fetchImage: async (word, timeoutMs) => {
        const cleanWord = word.trim();
        if (!cleanWord) return null;
        const targetUrl = proxyTemplate.includes('{word}')
          ? proxyTemplate.replace('{word}', encodeURIComponent(cleanWord))
          : `${proxyTemplate.replace(/\/+$/, '')}/${encodeURIComponent(cleanWord)}`;
        const { signal, cleanup } = createTimedFetch(timeoutMs);
        try {
          const res = await fetch(targetUrl, {
            signal,
            headers: { Accept: 'application/json' }
          });
          if (!res.ok) return null;
          const payload = (await res.json()) as { imageUrl?: string; extract?: string };
          const imageUrl = payload?.imageUrl?.trim();
          if (!imageUrl) return null;
          return {
            imageUrl,
            extract: (payload.extract || '').trim().slice(0, 120),
            providerId: 'custom_proxy',
            providerLabel: '国内镜像图源'
          };
        } catch {
          return null;
        } finally {
          cleanup();
        }
      }
    });
  }

  providers.push({
    id: 'wikipedia_en',
    label: 'Wikipedia',
    fetchImage: async (word, timeoutMs) => {
      const res = await fetchWikimediaSummary(word, timeoutMs);
      if (!res) return null;
      return {
        imageUrl: res.imageUrl,
        extract: res.extract,
        providerId: 'wikipedia_en',
        providerLabel: 'Wikipedia'
      };
    }
  });

  providers.push({
    id: 'wikimedia_commons',
    label: 'Wikimedia Commons',
    fetchImage: fetchCommonsImage
  });

  return providers;
}

let activeProviders: WordImageProvider[] = createDefaultProviders();
const REMOTE_OVERSEAS_IDS = new Set(['wikipedia_en', 'wikimedia_commons']);
const REMOTE_CIRCUIT_THRESHOLD = 2;
let consecutiveRemoteFailures = 0;

export function isRemoteImageCircuitOpen(): boolean {
  return consecutiveRemoteFailures >= REMOTE_CIRCUIT_THRESHOLD;
}

export function resetRemoteImageCircuit(): void {
  consecutiveRemoteFailures = 0;
}

export function getWordImageProviders(): WordImageProvider[] {
  return [...activeProviders];
}

export function registerWordImageProvider(
  provider: WordImageProvider,
  position: 'prepend' | 'append' = 'prepend'
): void {
  const filtered = activeProviders.filter((p) => p.id !== provider.id);
  activeProviders = position === 'prepend' ? [provider, ...filtered] : [...filtered, provider];
}

export function resetWordImageProviders(): void {
  activeProviders = createDefaultProviders();
  consecutiveRemoteFailures = 0;
}

/**
 * Try each configured image provider in order with fast timeout and a session-scoped
 * circuit breaker for overseas hosts (prevents China no-proxy users from waiting on every card).
 */
export async function fetchWordImageWithFallback(
  word: string,
  options?: { timeoutMs?: number; providers?: WordImageProvider[] }
): Promise<WordImageResult | null> {
  const cleanWord = word.trim();
  if (!cleanWord) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const timeoutMs = options?.timeoutMs ?? 2500;
  const list = options?.providers ?? activeProviders;

  for (const provider of list) {
    const isOverseas = REMOTE_OVERSEAS_IDS.has(provider.id);
    if (isOverseas && isRemoteImageCircuitOpen()) {
      continue;
    }
    try {
      const hit = await provider.fetchImage(cleanWord, timeoutMs);
      if (hit?.imageUrl) {
        if (isOverseas) consecutiveRemoteFailures = 0;
        return hit;
      }
      if (isOverseas) {
        consecutiveRemoteFailures += 1;
      }
    } catch {
      if (isOverseas) {
        consecutiveRemoteFailures += 1;
      }
    }
  }
  return null;
}

async function loadImageDimensions(
  blob: Blob
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close()
    };
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法读取图片'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl)
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Compress an uploaded/pasted image proportionally to <= 640px width
 * and encode as lightweight WebP (with JPEG fallback, quality 0.75).
 */
export async function compressImageToDataUrl(
  file: Blob,
  maxWidth = 640,
  quality = 0.75
): Promise<string> {
  const source = await loadImageDimensions(file);
  try {
    const srcW = Math.max(1, source.width);
    const srcH = Math.max(1, source.height);
    const scale = srcW > maxWidth ? maxWidth / srcW : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('当前环境不支持画布压缩');
    }
    source.draw(ctx, targetW, targetH);

    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    source.cleanup();
  }
}
