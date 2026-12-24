import type {
  CopingDimensions,
  RescueHint,
  RoleplayApiConfig,
  RoleplayDifficulty,
  RoleplayMessage,
  RoleplayScenario,
  RoleplaySessionSummary,
  SurvivalPhrase,
  TurnCoaching
} from '../types/roleplay';
import { buildEndpointUrl, isApiConfigReady } from './roleplayConfig';
import {
  base64ToUint8Array,
  isGeminiApiConfig,
  resolveGeminiNativeBaseUrl,
  type CapturedVoiceUtterance
} from './voiceEngine';

export interface AiTurnResult {
  reply: string;
  translation?: string;
  userTranscript?: string;
  noSpeech?: boolean;
  coaching?: TurnCoaching;
  goalsAchieved?: number[];
  twistTriggered?: boolean;
}

export interface ApiTestResult {
  ok: boolean;
  latencyMs?: number;
  message: string;
}

interface ChatMessagePayload {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface RoleplayPromptOptions {
  difficulty?: RoleplayDifficulty;
  enableTwist?: boolean;
  turnNumber?: number;
  twistAlreadyTriggered?: boolean;
  challengeWords?: string[];
  directAudioInput?: boolean;
}

const GEMINI_FALLBACK_CHAT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

function buildAuthHeaders(config: RoleplayApiConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  return headers;
}

export function formatApiError(status: number | null, rawBody = ''): string {
  const lower = rawBody.toLowerCase();
  if (status === 401 || status === 403 || lower.includes('invalid_api_key') || lower.includes('unauthorized')) {
    return 'API Key 无效或权限不足，请检查配置。';
  }
  if (status === 404 || lower.includes('model_not_found') || lower.includes('does not exist')) {
    return '接口地址或模型名称不存在，请检查高级设置中的地址与模型。';
  }
  if (status === 429 || lower.includes('rate_limit') || lower.includes('quota')) {
    return '当前 API 额度不足或触发限流，请稍后再试。';
  }
  if (status && status >= 500) {
    return `模型服务暂时不可用（HTTP ${status}），请稍后重试。`;
  }
  if (status === null) {
    return '无法连接接口（网络受限或浏览器跨域被拦截），可换用支持浏览器直连的服务商。';
  }
  return `请求失败（HTTP ${status}），请检查 API 配置。`;
}

function createTimeoutLinkedSignal(
  outerSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort();
    else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  };
}

async function callChatCompletions(
  config: RoleplayApiConfig,
  messages: ChatMessagePayload[],
  options: {
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    expectJson?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<string> {
  if (!isApiConfigReady(config)) {
    throw new Error('请先配置有效的 API Key 与接口信息。');
  }

  const url = buildEndpointUrl(config.baseUrl, '/chat/completions');
  const isGemini = isGeminiApiConfig(config);
  const modelsToTry = isGemini
    ? Array.from(new Set([config.model.trim(), ...GEMINI_FALLBACK_CHAT_MODELS])).slice(0, 2)
    : [config.model.trim()];

  let lastError: Error | null = null;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx += 1) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const targetModel = modelsToTry[mIdx];
    const linked = createTimeoutLinkedSignal(options.signal, options.timeoutMs ?? 20_000);

    try {
      const requestedTokens = options.maxTokens ?? 480;
      const body: Record<string, unknown> = {
        model: targetModel,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: isGemini ? Math.max(requestedTokens, 1000) : requestedTokens
      };
      if (isGemini) body.reasoning_effort = 'low';
      if (
        options.expectJson &&
        ['bailian', 'gemini', 'openai', 'deepseek', 'moonshot', 'siliconflow'].includes(config.providerId)
      ) {
        body.response_format = { type: 'json_object' };
      }

      let res: Response;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: buildAuthHeaders(config),
          body: JSON.stringify(body),
          signal: linked.signal
        });
      } catch (err) {
        if (options.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        if ((err as Error)?.name === 'AbortError' || linked.didTimeout()) {
          lastError = new Error('AI 响应超时，请稍后再试。');
          continue;
        }
        throw new Error(formatApiError(null));
      }

      if (!res.ok && res.status === 400 && (body.response_format || body.reasoning_effort)) {
        delete body.response_format;
        delete body.reasoning_effort;
        res = await fetch(url, {
          method: 'POST',
          headers: buildAuthHeaders(config),
          body: JSON.stringify(body),
          signal: linked.signal
        });
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const shouldFailover =
          isGemini &&
          mIdx + 1 < modelsToTry.length &&
          (res.status === 404 || res.status === 503 || res.status === 429);
        if (shouldFailover) {
          lastError = new Error(formatApiError(res.status, errText));
          continue;
        }
        throw new Error(formatApiError(res.status, errText));
      }

      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error('模型返回内容为空。');
      return content;
    } finally {
      linked.cleanup();
    }
  }

  throw lastError ?? new Error('请求失败，请检查 API 配置。');
}

export function extractJsonBlock(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function parseAiTurnPayload(raw: string, maxGoalCount = 3): AiTurnResult {
  const obj = extractJsonBlock(raw);
  if (obj && typeof obj === 'object') {
    const noSpeech = Boolean(obj.noSpeech);
    const userTranscript = typeof obj.userTranscript === 'string' ? obj.userTranscript.trim() : undefined;

    if (noSpeech) {
      return {
        reply: '',
        noSpeech: true,
        userTranscript: ''
      };
    }

    if (typeof obj.reply === 'string' && obj.reply.trim()) {
      const rawCoach = obj.coaching as Record<string, unknown> | undefined;
      const coaching: TurnCoaching | undefined =
        rawCoach && typeof rawCoach === 'object'
          ? {
              score: Math.max(1, Math.min(5, Math.round(Number(rawCoach.score) || 4))),
              feedback: typeof rawCoach.feedback === 'string' ? rawCoach.feedback.trim() : '',
              betterWay: typeof rawCoach.betterWay === 'string' ? rawCoach.betterWay.trim() : '',
              pronunciationNote:
                typeof rawCoach.pronunciationNote === 'string' && rawCoach.pronunciationNote.trim()
                  ? rawCoach.pronunciationNote.trim()
                  : undefined
            }
          : undefined;

      const goalsAchieved = Array.isArray(obj.goalsAchieved)
        ? Array.from(
            new Set(
              obj.goalsAchieved
                .map((n) => Math.round(Number(n)))
                .filter((n) => Number.isInteger(n) && n >= 0 && n < maxGoalCount)
            )
          ).sort((a, b) => a - b)
        : undefined;

      return {
        reply: obj.reply.trim(),
        translation: typeof obj.translation === 'string' ? obj.translation.trim() : undefined,
        userTranscript,
        noSpeech: false,
        coaching,
        goalsAchieved,
        twistTriggered: typeof obj.twistTriggered === 'boolean' ? obj.twistTriggered : undefined
      };
    }
  }

  return { reply: raw.replace(/```[\s\S]*?```/g, '').trim() || 'Could you say a bit more about that?' };
}

export async function testApiConnection(config: RoleplayApiConfig): Promise<ApiTestResult> {
  const t0 = Date.now();
  try {
    await callChatCompletions(
      config,
      [{ role: 'user', content: 'Reply with OK only.' }],
      { temperature: 0, maxTokens: 16, timeoutMs: 12_000 }
    );
    return {
      ok: true,
      latencyMs: Date.now() - t0,
      message: `连接成功（${Date.now() - t0} ms）`
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '连接失败'
    };
  }
}

function describeDifficultyLevel(difficulty: RoleplayDifficulty): string {
  switch (difficulty) {
    case 'A2':
      return 'CEFR A2 (survival beginner): speak clearly using short, high-frequency sentences; stay patient and cooperative while keeping the scene authentic.';
    case 'B2':
      return 'CEFR B2 (realistic native pressure): speak like a real busy local with natural idioms, polite pushback, and realistic follow-up questions that test quick thinking.';
    default:
      return 'CEFR B1 (practical everyday English): speak naturally at an authentic everyday pace with realistic details and clarifying questions.';
  }
}

export function buildRoleplaySystemPrompt(
  scenario: RoleplayScenario,
  challengeWordsOrOptions: string[] | RoleplayPromptOptions = []
): string {
  const opts: RoleplayPromptOptions = Array.isArray(challengeWordsOrOptions)
    ? { challengeWords: challengeWordsOrOptions }
    : challengeWordsOrOptions;

  const difficulty = opts.difficulty ?? scenario.difficulty ?? 'B1';
  const enableTwist = opts.enableTwist ?? true;
  const turnNumber = opts.turnNumber ?? 1;
  const twistAlreadyTriggered = opts.twistAlreadyTriggered ?? false;
  const challengeWords = opts.challengeWords ?? [];
  const directAudioInput = Boolean(opts.directAudioInput);

  const goalsBlock =
    scenario.goals.length > 0
      ? [
          'Communication goals the learner needs to accomplish (0-based index):',
          ...scenario.goals.map((g, i) => `  [${i}] ${g}`)
        ].join('\n')
      : '';

  let twistInstruction = '';
  if (enableTwist && scenario.twist) {
    if (!twistAlreadyTriggered && turnNumber >= 2) {
      twistInstruction = `CRITICAL REAL-WORLD TWIST (introduce right now in this reply while staying in character): ${scenario.twist} Set "twistTriggered": true in JSON.`;
    } else if (!twistAlreadyTriggered) {
      twistInstruction = `Upcoming real-world twist (do NOT trigger on turn 1 unless natural; save it for turn 2): ${scenario.twist}`;
    } else {
      twistInstruction = `The mid-conversation twist has already been introduced; react realistically to how well the user handles or negotiates it.`;
    }
  }

  const vocabNote =
    challengeWords.length > 0
      ? `Optional bonus vocabulary the user recently studied (encourage naturally, never force): ${challengeWords.join(', ')}.`
      : '';

  const audioRules = directAudioInput
    ? [
        `AUDIO LISTENING MODE: The user's latest turn is a RAW SPOKEN AUDIO clip. Listen directly to their voice.`,
        `- Put the exact words you heard in "userTranscript" (keep natural spoken English or Chinese if they spoke Chinese).`,
        `- If the clip contains ONLY silence, coughing, or background noise with no meaningful speech, set "noSpeech": true, "userTranscript": "", and "reply": "".`,
        `- Put one concise Chinese observation on their actual pronunciation, stress, intonation, or fluency in "coaching.pronunciationNote".`
      ].join('\n')
    : '';

  const jsonExample = directAudioInput
    ? `{"userTranscript":"exact words heard","noSpeech":false,"reply":"string","translation":"自然中文译文","goalsAchieved":[0],"twistTriggered":false,"coaching":{"score":4,"feedback":"简短中文点评","pronunciationNote":"针对发音/语调/连读的一句简短点评","betterWay":"More natural spoken English version"}}`
    : `{"reply":"string","translation":"自然中文译文","goalsAchieved":[0],"twistTriggered":false,"coaching":{"score":4,"feedback":"简短中文点评","betterWay":"More natural spoken English version"}}`;

  return [
    `You are "${scenario.aiRole}" in an immersive real-world English environment simulation with a Chinese learner ("${scenario.userRole}").`,
    `Language level: ${describeDifficultyLevel(difficulty)}`,
    `Scene: ${scenario.setting}`,
    goalsBlock,
    twistInstruction,
    vocabNote,
    audioRules,
    `Rules:`,
    `1. Stay 100% in character. Keep "reply" concise natural spoken English (1-2 sentences, conversational, human-sounding—avoid robotic lists or markdown) that moves the real-world situation forward.`,
    `2. If the learner asks you to slow down, repeat, spell, or clarify (communication repair), respond naturally like a helpful real person AND praise that repair habit in "coaching.feedback".`,
    `3. Check which goals (0-based indices) the learner has genuinely accomplished across the conversation so far, and include all achieved indices in "goalsAchieved".`,
    `4. In "coaching", give brief practical Chinese feedback focused on real-world clarity/politeness/effectiveness, plus a more natural native phrasing in "betterWay".`,
    `5. Respond ONLY with valid JSON:`,
    jsonExample
  ]
    .filter(Boolean)
    .join('\n');
}

export function findUsedChallengeWords(
  messages: Pick<RoleplayMessage, 'role' | 'content'>[],
  challengeWords: string[]
): string[] {
  const userText = messages
    .filter((m) => m.role === 'user')
    .map((m) => m.content.toLowerCase())
    .join(' ');
  return challengeWords.filter((w) => {
    const clean = w.trim().toLowerCase();
    if (!clean) return false;
    const stem = clean.length >= 5 ? clean.slice(0, -1) : clean;
    return userText.includes(stem);
  });
}

export async function sendRoleplayTurn(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  history: RoleplayMessage[];
  userText: string;
  challengeWords?: string[];
  difficulty?: RoleplayDifficulty;
  enableTwist?: boolean;
  twistAlreadyTriggered?: boolean;
  signal?: AbortSignal;
}): Promise<AiTurnResult> {
  const {
    config,
    scenario,
    history,
    userText,
    challengeWords = [],
    difficulty = scenario.difficulty,
    enableTwist = true,
    twistAlreadyTriggered = false,
    signal
  } = params;

  const turnNumber = history.filter((m) => m.role === 'user').length + 1;
  const messages: ChatMessagePayload[] = [
    {
      role: 'system',
      content: buildRoleplaySystemPrompt(scenario, {
        difficulty,
        enableTwist,
        turnNumber,
        twistAlreadyTriggered,
        challengeWords
      })
    }
  ];
  for (const msg of history.slice(-10)) {
    messages.push({ role: msg.role, content: msg.content });
  }
  messages.push({ role: 'user', content: userText.trim() });

  const raw = await callChatCompletions(config, messages, {
    temperature: 0.72,
    maxTokens: 460,
    expectJson: true,
    signal
  });
  return parseAiTurnPayload(raw, Math.max(1, scenario.goals.length));
}

/**
 * Send the user's RAW SPOKEN AUDIO directly to the AI (no browser Web Speech dictation!):
 * - Gemini: uses native `generateContent` multimodal `inlineData` audio input (respects custom baseUrl & disables excess thinking)
 * - OpenAI: transcribes audio via `/audio/transcriptions` (with timeout + abort support) then runs the turn seamlessly.
 */
export async function sendRoleplayAudioTurn(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  history: RoleplayMessage[];
  utterance: CapturedVoiceUtterance;
  challengeWords?: string[];
  difficulty?: RoleplayDifficulty;
  enableTwist?: boolean;
  twistAlreadyTriggered?: boolean;
  signal?: AbortSignal;
}): Promise<AiTurnResult> {
  const {
    config,
    scenario,
    history,
    utterance,
    challengeWords = [],
    difficulty = scenario.difficulty,
    enableTwist = true,
    twistAlreadyTriggered = false,
    signal
  } = params;

  if (!isApiConfigReady(config)) {
    throw new Error('请先配置有效的 API Key 与接口信息。');
  }

  const turnNumber = history.filter((m) => m.role === 'user').length + 1;

  // Path 1: Gemini Native Multimodal Direct Audio Input (best quality + pronunciation coaching!)
  if (isGeminiApiConfig(config)) {
    const systemText = buildRoleplaySystemPrompt(scenario, {
      difficulty,
      enableTwist,
      turnNumber,
      twistAlreadyTriggered,
      challengeWords,
      directAudioInput: true
    });

    const contents: { role: 'user' | 'model'; parts: Record<string, unknown>[] }[] = [];
    for (const msg of history.slice(-10)) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }]
      });
    }
    contents.push({
      role: 'user',
      parts: [
        {
          inlineData: {
            mimeType: utterance.mimeType || 'audio/wav',
            data: utterance.base64
          }
        },
        {
          text: 'Listen directly to my spoken voice above and respond strictly in the required JSON format.'
        }
      ]
    });

    const nativeBase = resolveGeminiNativeBaseUrl(config.baseUrl);
    const modelsToTry = Array.from(new Set([config.model.trim(), ...GEMINI_FALLBACK_CHAT_MODELS])).slice(0, 2);
    let lastError: Error | null = null;

    for (let i = 0; i < modelsToTry.length; i += 1) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const model = modelsToTry[i];
      const linked = createTimeoutLinkedSignal(signal, 14_000);
      try {
        const requestUrl = `${nativeBase}/models/${encodeURIComponent(model)}:generateContent`;
        const genConfig: Record<string, unknown> = {
          responseMimeType: 'application/json',
          temperature: 0.7,
          maxOutputTokens: 650,
          thinkingConfig: { thinkingBudget: 0 }
        };
        const buildPayload = () =>
          JSON.stringify({
            systemInstruction: { parts: [{ text: systemText }] },
            contents,
            generationConfig: genConfig
          });

        let res: Response;
        try {
          res = await fetch(requestUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': config.apiKey.trim()
            },
            body: buildPayload(),
            signal: linked.signal
          });
        } catch (err) {
          if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
          if ((err as Error)?.name === 'AbortError' || linked.didTimeout()) {
            lastError = new Error('语音识别与回复超时，请再说一次。');
            continue;
          }
          throw new Error(formatApiError(null));
        }

        // Gracefully retry once without thinkingConfig if a legacy model rejects that field
        if (!res.ok && res.status === 400 && genConfig.thinkingConfig) {
          delete genConfig.thinkingConfig;
          res = await fetch(requestUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': config.apiKey.trim()
            },
            body: buildPayload(),
            signal: linked.signal
          });
        }

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          const shouldFailover =
            i + 1 < modelsToTry.length &&
            (res.status === 404 || res.status === 503 || res.status === 429);
          if (shouldFailover) {
            lastError = new Error(formatApiError(res.status, errText));
            continue;
          }
          throw new Error(formatApiError(res.status, errText));
        }

        const json = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const rawText = json.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === 'string')?.text;
        if (!rawText) throw new Error('模型未返回有效语音理解结果。');
        return parseAiTurnPayload(rawText, Math.max(1, scenario.goals.length));
      } finally {
        linked.cleanup();
      }
    }

    throw lastError ?? new Error('语音发送失败，请重试。');
  }

  // Path 2: OpenAI Audio Transcriptions + Turn
  if (config.providerId === 'openai') {
    const audioBytes = base64ToUint8Array(utterance.base64);
    const ext = utterance.mimeType.includes('wav')
      ? 'wav'
      : utterance.mimeType.includes('mp4')
        ? 'mp4'
        : utterance.mimeType.includes('ogg')
          ? 'ogg'
          : 'webm';
    const form = new FormData();
    form.append('file', new Blob([audioBytes.buffer as ArrayBuffer], { type: utterance.mimeType }), `speech.${ext}`);
    form.append('model', config.sttModel || 'whisper-1');
    form.append('language', 'en');

    const linked = createTimeoutLinkedSignal(signal, 14_000);
    let sttRes: Response;
    try {
      sttRes = await fetch(buildEndpointUrl(config.baseUrl, '/audio/transcriptions'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.apiKey.trim()}` },
        body: form,
        signal: linked.signal
      });
    } catch (err) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if ((err as Error)?.name === 'AbortError' || linked.didTimeout()) {
        throw new Error('语音转写超时，请再说一次。');
      }
      throw new Error(formatApiError(null));
    } finally {
      linked.cleanup();
    }
    if (!sttRes.ok) {
      const errText = await sttRes.text().catch(() => '');
      throw new Error(formatApiError(sttRes.status, errText));
    }
    const sttJson = (await sttRes.json()) as { text?: string };
    const transcript = (sttJson.text || '').trim();
    if (!transcript) {
      return { reply: '', noSpeech: true, userTranscript: '' };
    }
    const turn = await sendRoleplayTurn({
      config,
      scenario,
      history,
      userText: transcript,
      challengeWords,
      difficulty,
      enableTwist,
      twistAlreadyTriggered,
      signal
    });
    return { ...turn, userTranscript: transcript, noSpeech: false };
  }

  throw new Error('当前服务商暂不支持直接语音音频检测，请切换为阿里云百炼（国内实时语音）、Gemini 或 OpenAI，或切到打字模式。');
}

/**
 * Pure spoken-dialogue system instructions for end-to-end Realtime Voice models (e.g. Aliyun Bailian Qwen3-Omni).
 * Intentionally omits JSON formatting so the voice model speaks naturally at sub-second latency.
 */
export function buildRealtimeVoiceInstructions(
  scenario: RoleplayScenario,
  opts: {
    difficulty?: RoleplayDifficulty;
    enableTwist?: boolean;
    twistActive?: boolean;
    challengeWords?: string[];
    speechRate?: number;
  } = {}
): string {
  const difficulty = opts.difficulty ?? scenario.difficulty ?? 'B1';
  const accentLabel =
    scenario.accentLang === 'en-GB'
      ? 'natural British English'
      : scenario.accentLang === 'en-AU'
        ? 'natural Australian English'
        : 'natural American English';
  const paceHint =
    opts.speechRate && opts.speechRate <= 0.85
      ? 'Speak clearly at a slightly slower, patient pace.'
      : opts.speechRate && opts.speechRate >= 1.05
        ? 'Speak at a realistic, brisk native conversational pace.'
        : 'Speak at a natural, clear everyday pace.';
  const goalsText =
    scenario.goals.length > 0
      ? `The learner is practicing these real-world goals (do NOT recite the list—respond naturally to guide the scene):\n${scenario.goals
          .map((g, i) => `- (${i + 1}) ${g}`)
          .join('\n')}`
      : '';
  const twistLine =
    opts.enableTwist && scenario.twist
      ? opts.twistActive
        ? `MID-CONVERSATION TWIST ACTIVE NOW: Naturally introduce and maintain this complication in character: ${scenario.twist}`
        : `Wait until the learner's second reply before introducing any complication; focus on a realistic opening first.`
      : '';
  const vocabLine =
    opts.challengeWords && opts.challengeWords.length > 0
      ? `Optional bonus vocabulary the learner knows (do not force): ${opts.challengeWords.join(', ')}.`
      : '';

  return [
    `You are "${scenario.aiRole}" in a live spoken English roleplay phone/in-person conversation with a Chinese learner ("${scenario.userRole}").`,
    `Scene: ${scenario.setting}`,
    `Accent & Pace: Use ${accentLabel}. ${paceHint}`,
    `Difficulty: ${describeDifficultyLevel(difficulty)}`,
    goalsText,
    twistLine,
    vocabLine,
    `Strict live-voice rules:`,
    `1. Stay 100% in character. Speak ONLY natural conversational English (1–2 short sentences per turn, under ~30 words) so the conversation flows back and forth like a real call.`,
    `2. NEVER output JSON, markdown, stage directions, Chinese explanations, or meta-commentary like "Sure", "Okay", "Let's start", or "I will play..."—speak ONLY the character's direct words.`,
    `3. If the learner asks you to slow down, repeat, or clarify, respond kindly and clearly in character.`
  ]
    .filter(Boolean)
    .join('\n');
}

export interface SidecarCoachingResult {
  translation?: string;
  goalsAchieved?: number[];
  twistTriggered?: boolean;
  coaching?: TurnCoaching;
}

/**
 * Dual-track non-blocking sidecar evaluator used during WebRTC realtime calls:
 * enriches each completed turn with Chinese translation, goal tracking, and expression coaching
 * without ever stalling live speech!
 */
export async function evaluateTurnCoachingAsync(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  history: RoleplayMessage[];
  userText: string;
  assistantReply: string;
  signal?: AbortSignal;
}): Promise<SidecarCoachingResult | null> {
  const { config, scenario, history, userText, assistantReply, signal } = params;
  // Requires a direct text-capable key (in hosted-only mode without user text key, gracefully skip sidecar)
  if (!config.apiKey.trim() || !config.baseUrl.trim() || !config.model.trim()) {
    return null;
  }

  const goalsBlock = scenario.goals.map((g, i) => `[${i}] ${g}`).join('\n');
  const recentTranscript = history
    .slice(-6)
    .map((m) => `${m.role === 'assistant' ? scenario.aiRole : 'Learner'}: ${m.content}`)
    .join('\n');

  try {
    const raw = await callChatCompletions(
      config,
      [
        {
          role: 'system',
          content: `You are a concise English speaking coach analyzing one completed spoken turn. Reply ONLY with valid JSON: {"translation":"AI 回复的自然中文译文","goalsAchieved":[0],"twistTriggered":false,"coaching":{"score":4,"feedback":"简短中文点评","betterWay":"More natural spoken English version of learner's sentence"}}`
        },
        {
          role: 'user',
          content: `Scene: ${scenario.title}\nGoals (0-based):\n${goalsBlock}\nTwist scenario: ${scenario.twist}\nRecent context:\n${recentTranscript}\nLatest Learner line: "${userText}"\nLatest ${scenario.aiRole} reply: "${assistantReply}"`
        }
      ],
      { temperature: 0.3, maxTokens: 280, timeoutMs: 10_000, expectJson: true, signal }
    );

    const obj = extractJsonBlock(raw);
    if (!obj) return null;

    const rawCoach = obj.coaching as Record<string, unknown> | undefined;
    const coaching: TurnCoaching | undefined =
      rawCoach && typeof rawCoach === 'object'
        ? {
            score: Math.max(1, Math.min(5, Math.round(Number(rawCoach.score) || 4))),
            feedback: typeof rawCoach.feedback === 'string' ? rawCoach.feedback.trim() : '',
            betterWay: typeof rawCoach.betterWay === 'string' ? rawCoach.betterWay.trim() : ''
          }
        : undefined;

    const goalsAchieved = Array.isArray(obj.goalsAchieved)
      ? Array.from(
          new Set(
            obj.goalsAchieved
              .map((n) => Math.round(Number(n)))
              .filter((n) => Number.isInteger(n) && n >= 0 && n < Math.max(1, scenario.goals.length))
          )
        ).sort((a, b) => a - b)
      : undefined;

    return {
      translation: typeof obj.translation === 'string' ? obj.translation.trim() : undefined,
      goalsAchieved,
      twistTriggered: typeof obj.twistTriggered === 'boolean' ? obj.twistTriggered : undefined,
      coaching
    };
  } catch {
    return null;
  }
}

export async function requestRescueHint(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  history: RoleplayMessage[];
  remainingGoals: string[];
}): Promise<RescueHint> {
  const { config, scenario, history, remainingGoals } = params;
  const lastAssistant = [...history].reverse().find((m) => m.role === 'assistant');

  const raw = await callChatCompletions(
    config,
    [
      {
        role: 'system',
        content: `You are a real-time spoken English survival coach helping a learner who got stuck in a foreign-language situation. Give TWO ready-to-speak replies to the other person's last line: one ultra-simple survival line ("simple") and one polished natural line ("natural"), plus a short Chinese coping strategy ("tip"). Reply ONLY with valid JSON: {"simple":"string","natural":"string","tip":"一句简短中文应对思路"}`
      },
      {
        role: 'user',
        content: `Scene: ${scenario.title} (${scenario.setting})\nOther person (${scenario.aiRole}) just said: "${lastAssistant?.content || scenario.openingLine}"\nUnfinished goals: ${remainingGoals.join(' / ') || 'wrap up politely'}`
      }
    ],
    { temperature: 0.55, maxTokens: 280, expectJson: true }
  );

  const obj = extractJsonBlock(raw);
  if (obj && typeof obj.simple === 'string' && typeof obj.natural === 'string') {
    return {
      simple: obj.simple.trim(),
      natural: obj.natural.trim(),
      tip: typeof obj.tip === 'string' && obj.tip.trim() ? obj.tip.trim() : '先正面回应对方关键问题，再补充细节。'
    };
  }

  return {
    simple: "Sorry, could you say that again? I want to make sure I understand.",
    natural: "Just to make sure I got that right—could you walk me through my options?",
    tip: '在真实外语环境中遇到卡壳，先礼貌确认对方意思再作答是最稳妥的策略。'
  };
}

function clampDim(val: unknown, fallback = 4): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(5, n);
}

export async function evaluateRoleplaySession(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  messages: RoleplayMessage[];
  challengeWords: string[];
  completedGoalIndices?: number[];
}): Promise<RoleplaySessionSummary> {
  const { config, scenario, messages, challengeWords, completedGoalIndices = [] } = params;
  const usedWords = findUsedChallengeWords(messages, challengeWords);
  const missedWords = challengeWords.filter((w) => !usedWords.includes(w));

  const transcript = messages
    .map((m) => `${m.role === 'assistant' ? scenario.aiRole : 'Learner'}: ${m.content}`)
    .join('\n');

  const goalsList = scenario.goals.map((g, i) => `[${i}] ${g}`).join('\n');

  const raw = await callChatCompletions(
    config,
    [
      {
        role: 'system',
        content: `You are an encouraging real-world English communication coach evaluating how well the learner survived a real foreign-language scenario.
Evaluate:
- overallScore (50-100)
- dimensions: clarity (1-5), adaptability (1-5, handling follow-ups/twists/repairs), naturalness (1-5)
- goalsAchieved: array of 0-based indices of scenario goals accomplished
- fluencyNote: 1 concise Chinese summary of their real-world coping performance
- upgrades: up to 3 items {"original":"learner sentence","upgraded":"natural spoken alternative","reason":"简短中文原因"}
- takeawayPhrases: 2-3 high-frequency survival sentences for this exact scene {"en":"...","zh":"..."}
- nextTip: 1 practical Chinese suggestion for handling similar foreign environments better next time
Reply ONLY with valid JSON.`
      },
      {
        role: 'user',
        content: `Scene: ${scenario.title} (${scenario.setting})\nGoals:\n${goalsList}\nOptional vocab: ${challengeWords.join(', ') || 'none'}\nTranscript:\n${transcript}`
      }
    ],
    { temperature: 0.45, maxTokens: 650, expectJson: true }
  );

  const obj = extractJsonBlock(raw);
  const defaultGoalsStatus = scenario.goals.map((goal, idx) => ({
    goal,
    achieved: completedGoalIndices.includes(idx)
  }));

  if (obj) {
    const overallScore = Math.max(50, Math.min(100, Math.round(Number(obj.overallScore) || 82)));
    const rawDims = (obj.dimensions as Record<string, unknown> | undefined) ?? {};
    const dimensions: CopingDimensions = {
      clarity: clampDim(rawDims.clarity, 4),
      adaptability: clampDim(rawDims.adaptability, 4),
      naturalness: clampDim(rawDims.naturalness, 4)
    };

    const aiGoals = Array.isArray(obj.goalsAchieved)
      ? obj.goalsAchieved.map((n) => Math.round(Number(n)))
      : [];
    const mergedGoalSet = new Set([...completedGoalIndices, ...aiGoals]);
    const goalsStatus = scenario.goals.map((goal, idx) => ({
      goal,
      achieved: mergedGoalSet.has(idx)
    }));

    const achievedCount = goalsStatus.filter((g) => g.achieved).length;
    const fluencyNote =
      typeof obj.fluencyNote === 'string' && obj.fluencyNote.trim()
        ? obj.fluencyNote.trim()
        : `完成 ${messages.filter((m) => m.role === 'user').length} 轮实战对话，达成 ${achievedCount}/${scenario.goals.length} 项沟通目标。`;

    const upgrades = Array.isArray(obj.upgrades)
      ? obj.upgrades
          .map((u) => {
            if (!u || typeof u !== 'object') return null;
            const r = u as Record<string, unknown>;
            if (typeof r.upgraded !== 'string' || !r.upgraded.trim()) return null;
            return {
              original: typeof r.original === 'string' ? r.original.trim() : '',
              upgraded: r.upgraded.trim(),
              reason: typeof r.reason === 'string' ? r.reason.trim() : ''
            };
          })
          .filter((x): x is { original: string; upgraded: string; reason: string } => Boolean(x))
          .slice(0, 3)
      : [];

    const parsedTakeaways: SurvivalPhrase[] = Array.isArray(obj.takeawayPhrases)
      ? obj.takeawayPhrases
          .map((p) => {
            if (!p || typeof p !== 'object') return null;
            const r = p as Record<string, unknown>;
            if (typeof r.en !== 'string' || !r.en.trim()) return null;
            return {
              en: r.en.trim(),
              zh: typeof r.zh === 'string' ? r.zh.trim() : ''
            };
          })
          .filter((x): x is SurvivalPhrase => Boolean(x))
          .slice(0, 3)
      : [];

    const takeawayPhrases =
      parsedTakeaways.length > 0 ? parsedTakeaways : scenario.survivalPhrases.slice(0, 3);

    const nextTip =
      typeof obj.nextTip === 'string' && obj.nextTip.trim()
        ? obj.nextTip.trim()
        : '下次可以开启「盲听优先」并调到 1.1x 真实语速，进一步锻炼陌生外语环境的临场反应。';

    return {
      overallScore,
      dimensions,
      goalsStatus,
      fluencyNote,
      usedWords,
      missedWords,
      upgrades,
      takeawayPhrases,
      nextTip
    };
  }

  return {
    overallScore: 82,
    dimensions: { clarity: 4, adaptability: 4, naturalness: 4 },
    goalsStatus: defaultGoalsStatus,
    fluencyNote: `已完成本轮情景实战，达成 ${defaultGoalsStatus.filter((g) => g.achieved).length} / ${scenario.goals.length} 项场景沟通目标。`,
    usedWords,
    missedWords,
    upgrades: [],
    takeawayPhrases: scenario.survivalPhrases.slice(0, 3),
    nextTip: '下次可尝试开启「盲听优先」和「突发状况」挑战真实语速下的临场反应。'
  };
}
