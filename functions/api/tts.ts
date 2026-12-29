interface WorkersAiBinding {
  run(
    model: string,
    inputs: Record<string, unknown>,
    options?: { returnRawResponse?: boolean }
  ): Promise<Response>;
}

interface Env {
  AI: WorkersAiBinding;
}

interface PagesContext {
  request: Request;
  env: Env;
  waitUntil(promise: Promise<unknown>): void;
}

interface CacheStorageWithDefault {
  default: Cache;
}

const ALLOWED_ORIGINS = new Set([
  'https://shici-7ma.pages.dev',
  'https://shici.com',
  'https://www.shici.com',
  'https://weijialiang2023.github.io',
  'capacitor://localhost',
  'tauri://localhost',
  'http://tauri.localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
]);

const MALE_CALM_VOICES = new Set(['Charon', 'Fenrir', 'Ethan', 'onyx', 'ash']);
const MALE_CALM_SCENARIOS = new Set([
  'airport_customs',
  'job_interview',
  'professor_office_hour',
  'lost_passport_card',
  'apartment_viewing',
  'networking_smalltalk'
]);
const MALE_LIVELY_VOICES = new Set(['Puck', 'Zephyr', 'echo']);
const MALE_LIVELY_SCENARIOS = new Set(['transit_lost', 'campus_chat', 'part_time_interview']);
const FEMALE_CRISP_VOICES = new Set(['Kore', 'Serena', 'nova', 'sage']);
const FEMALE_CRISP_SCENARIOS = new Set([
  'flight_rebook',
  'hotel_checkin',
  'lost_luggage_claim',
  'internship_standup',
  'club_fair_signup'
]);

const CACHE_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const RATE_LIMIT_WINDOW_SECONDS = 60 * 60; // 1 hour
const RATE_LIMIT_MAX_PER_HOUR = 60;

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const matched = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://shici-7ma.pages.dev';
  return {
    'Access-Control-Allow-Origin': matched,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Expose-Headers': 'X-Shici-TTS-Cache, X-Shici-TTS-Engine, X-Shici-TTS-Speaker',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

function sanitizeText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 450);
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function mapSpeakers(
  voiceName: string,
  scenarioId: string,
  lang: string
): { aura2: string; aura1: string } {
  const isBritish = /^en-gb$/i.test(lang.trim());

  if (MALE_CALM_VOICES.has(voiceName) || MALE_CALM_SCENARIOS.has(scenarioId)) {
    return isBritish
      ? { aura2: 'draco', aura1: 'angus' }
      : { aura2: 'orion', aura1: 'orion' };
  }
  if (MALE_LIVELY_VOICES.has(voiceName) || MALE_LIVELY_SCENARIOS.has(scenarioId)) {
    return isBritish
      ? { aura2: 'draco', aura1: 'angus' }
      : { aura2: 'apollo', aura1: 'arcas' };
  }
  if (FEMALE_CRISP_VOICES.has(voiceName) || FEMALE_CRISP_SCENARIOS.has(scenarioId)) {
    return isBritish
      ? { aura2: 'pandora', aura1: 'athena' }
      : { aura2: 'athena', aura1: 'athena' };
  }
  return isBritish
    ? { aura2: 'pandora', aura1: 'luna' }
    : { aura2: 'luna', aura1: 'luna' };
}

function getEdgeCache(): Cache | null {
  try {
    const cs = caches as unknown as CacheStorageWithDefault | undefined;
    return cs?.default ?? null;
  } catch {
    return null;
  }
}

async function checkAndBumpRateLimit(
  edgeCache: Cache | null,
  request: Request
): Promise<boolean> {
  if (!edgeCache) return true;
  try {
    const ip =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    const hourBucket = Math.floor(Date.now() / (RATE_LIMIT_WINDOW_SECONDS * 1000));
    const ipHash = (await sha256Hex(`shici_tts_rl:${ip}:${hourBucket}`)).slice(0, 24);
    const rlKey = new Request(`https://shici-tts-rl.internal/${ipHash}`, { method: 'GET' });
    const prev = await edgeCache.match(rlKey);
    const count = prev ? Number(await prev.text()) || 0 : 0;
    if (count >= RATE_LIMIT_MAX_PER_HOUR) {
      return false;
    }
    await edgeCache.put(
      rlKey,
      new Response(String(count + 1), {
        headers: {
          'Content-Type': 'text/plain',
          'Cache-Control': `public, max-age=${RATE_LIMIT_WINDOW_SECONDS}`
        }
      })
    );
    return true;
  } catch {
    // Fail open on cache error so legitimate learners are never blocked
    return true;
  }
}

async function synthesizeWithWorkersAi(
  ai: WorkersAiBinding,
  text: string,
  speakers: { aura2: string; aura1: string }
): Promise<{ bytes: ArrayBuffer; speaker: string; model: string } | null> {
  const attempts: { model: string; speaker: string }[] = [
    { model: '@cf/deepgram/aura-2-en', speaker: speakers.aura2 },
    { model: '@cf/deepgram/aura-1', speaker: speakers.aura1 }
  ];

  for (const attempt of attempts) {
    try {
      const resp = await ai.run(
        attempt.model,
        {
          text,
          speaker: attempt.speaker,
          encoding: 'mp3'
        },
        { returnRawResponse: true }
      );
      if (!resp || !resp.ok) continue;
      const bytes = await resp.arrayBuffer();
      if (bytes.byteLength > 256) {
        return { bytes, speaker: attempt.speaker, model: attempt.model };
      }
    } catch {
      // Try fallback model
    }
  }
  return null;
}

export async function onRequestOptions(context: PagesContext): Promise<Response> {
  const origin = context.request.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, { status: 204, headers: buildCorsHeaders(origin) });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const origin = context.request.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(403, { error: 'Origin not allowed' }, buildCorsHeaders(null));
  }
  const corsHeaders = buildCorsHeaders(origin);

  if (!context.env?.AI) {
    return jsonResponse(503, { error: 'Workers AI binding unavailable' }, corsHeaders);
  }

  let body: Record<string, unknown>;
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON payload' }, corsHeaders);
  }

  const text = sanitizeText(body.text);
  if (!text) {
    return jsonResponse(400, { error: 'Text must be 1 to 450 characters' }, corsHeaders);
  }

  const voiceName = typeof body.voiceName === 'string' ? body.voiceName.trim() : '';
  const scenarioId = typeof body.scenarioId === 'string' ? body.scenarioId.trim() : '';
  const lang = typeof body.lang === 'string' ? body.lang.trim() : 'en-US';
  const speakers = mapSpeakers(voiceName, scenarioId, lang);

  const edgeCache = getEdgeCache();
  const cacheHash = await sha256Hex(`${speakers.aura2}:${lang.toLowerCase()}:${text}`);
  const cacheKey = new Request(`https://shici-tts-cache.internal/v1/${cacheHash}`, {
    method: 'GET'
  });

  if (edgeCache) {
    try {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        const audio = await cached.arrayBuffer();
        return new Response(audio, {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'audio/mpeg',
            'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
            'X-Shici-TTS-Cache': 'HIT',
            'X-Shici-TTS-Engine': 'cf-deepgram-aura',
            'X-Shici-TTS-Speaker': cached.headers.get('X-Shici-TTS-Speaker') || speakers.aura2
          }
        });
      }
    } catch {
      // Proceed to synthesize on cache miss/error
    }
  }

  const allowed = await checkAndBumpRateLimit(edgeCache, context.request);
  if (!allowed) {
    return jsonResponse(429, { error: 'Rate limit exceeded, please try later' }, corsHeaders);
  }

  const synth = await synthesizeWithWorkersAi(context.env.AI, text, speakers);
  if (!synth) {
    return jsonResponse(502, { error: 'Edge neural TTS synthesis failed' }, corsHeaders);
  }

  if (edgeCache) {
    const cacheResp = new Response(synth.bytes.slice(0), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
        'X-Shici-TTS-Engine': 'cf-deepgram-aura',
        'X-Shici-TTS-Speaker': synth.speaker
      }
    });
    context.waitUntil(edgeCache.put(cacheKey, cacheResp).catch(() => {}));
  }

  return new Response(synth.bytes, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'audio/mpeg',
      'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      'X-Shici-TTS-Cache': 'MISS',
      'X-Shici-TTS-Engine': 'cf-deepgram-aura',
      'X-Shici-TTS-Speaker': synth.speaker
    }
  });
}
