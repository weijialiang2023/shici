export interface WikimediaSummaryResult {
  imageUrl: string;
  extract: string;
}

interface WikipediaSummaryPayload {
  type?: string;
  description?: string;
  extract?: string;
  thumbnail?: {
    source?: string;
  };
}

/**
 * Fetch exact Wikipedia REST page summary thumbnail with 4s timeout.
 * Filters out disambiguation pages and entries without thumbnails.
 */
export async function fetchWikimediaSummary(
  word: string,
  timeoutMs = 4000
): Promise<WikimediaSummaryResult | null> {
  const cleanWord = word.trim();
  if (!cleanWord) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanWord)}`;
    const res = await fetch(url, {
      signal: controller.signal,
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
    clearTimeout(timer);
  }
}

async function loadImageDimensions(
  blob: Blob
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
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
