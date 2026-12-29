import type {
  CopingDimensions,
  ImprovementCategory,
  RescueHint,
  RoleplayApiConfig,
  RoleplayDialogueTurnReview,
  RoleplayDifficulty,
  RoleplayEndReason,
  RoleplayImprovementItem,
  RoleplayMessage,
  RoleplayScenario,
  RoleplaySessionSummary,
  SurvivalPhrase,
  TurnCoaching
} from '../types/roleplay';
import { callHostedRoleplayApi, isQuotaExceededError } from './hostedRoleplayClient';
import { isHostedAiAvailable } from './membership';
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
  conversationEnded?: boolean;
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
  targetTurns?: number;
  elapsedSec?: number;
  targetDurationSec?: number;
  completedGoalsCount?: number;
  twistAlreadyTriggered?: boolean;
  challengeWords?: string[];
  directAudioInput?: boolean;
}

export function getScenarioPacing(
  scenario: Pick<RoleplayScenario, 'targetTurns' | 'targetDurationSec'>
): { targetTurns: number; targetDurationSec: number } {
  const targetTurns =
    typeof scenario.targetTurns === 'number' && Number.isFinite(scenario.targetTurns)
      ? Math.max(4, Math.min(12, Math.round(scenario.targetTurns)))
      : 7;
  const targetDurationSec =
    typeof scenario.targetDurationSec === 'number' && Number.isFinite(scenario.targetDurationSec)
      ? Math.max(120, Math.min(900, Math.round(scenario.targetDurationSec)))
      : 300;
  return { targetTurns, targetDurationSec };
}

export function evaluateTurnPacing(params: {
  turnNumber: number;
  targetTurns: number;
  elapsedSec: number;
  targetDurationSec: number;
  completedGoalsCount: number;
  totalGoalsCount: number;
  enableTwist: boolean;
  twistAlreadyTriggered: boolean;
}): { isWrappingUp: boolean; mustWrapUpNow: boolean; reason: RoleplayEndReason | null } {
  const {
    turnNumber,
    targetTurns,
    elapsedSec,
    targetDurationSec,
    completedGoalsCount,
    totalGoalsCount,
    enableTwist,
    twistAlreadyTriggered
  } = params;

  if (turnNumber >= targetTurns) {
    return { isWrappingUp: true, mustWrapUpNow: true, reason: 'turn_limit' };
  }
  if (elapsedSec >= targetDurationSec - 25) {
    return { isWrappingUp: true, mustWrapUpNow: true, reason: 'time_limit' };
  }
  const minTurnsForGoalFinish = Math.min(4, Math.max(3, targetTurns - 2));
  if (
    totalGoalsCount > 0 &&
    completedGoalsCount >= totalGoalsCount &&
    turnNumber >= minTurnsForGoalFinish &&
    (!enableTwist || twistAlreadyTriggered)
  ) {
    return { isWrappingUp: true, mustWrapUpNow: true, reason: 'goals_completed' };
  }

  const isWrappingUp =
    turnNumber === targetTurns - 1 || elapsedSec >= targetDurationSec - 60;
  return { isWrappingUp, mustWrapUpNow: false, reason: null };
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

function shouldUseHostedProxy(config: RoleplayApiConfig): boolean {
  return isHostedAiAvailable() && !config.apiKey.trim();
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
  if (shouldUseHostedProxy(config)) {
    const res = await callHostedRoleplayApi<{ content?: string }>(
      {
        action: 'chat',
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 480,
        expectJson: Boolean(options.expectJson)
      },
      { timeoutMs: options.timeoutMs ?? 20_000, signal: options.signal }
    );
    if (!res.content) throw new Error('模型返回内容为空。');
    return res.content;
  }

  if (!isApiConfigReady(config)) {
    throw new Error('当前为本地演示环境，线上版已内置免密钥 AI 口语服务。');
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
        twistTriggered: typeof obj.twistTriggered === 'boolean' ? obj.twistTriggered : undefined,
        conversationEnded: typeof obj.conversationEnded === 'boolean' ? obj.conversationEnded : undefined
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
  const defaultPacing = getScenarioPacing(scenario);
  const targetTurns = opts.targetTurns ?? defaultPacing.targetTurns;
  const elapsedSec = opts.elapsedSec ?? 0;
  const targetDurationSec = opts.targetDurationSec ?? defaultPacing.targetDurationSec;
  const completedGoalsCount = opts.completedGoalsCount ?? 0;
  const twistAlreadyTriggered = opts.twistAlreadyTriggered ?? false;
  const challengeWords = opts.challengeWords ?? [];
  const directAudioInput = Boolean(opts.directAudioInput);

  const pacingState = evaluateTurnPacing({
    turnNumber,
    targetTurns,
    elapsedSec,
    targetDurationSec,
    completedGoalsCount,
    totalGoalsCount: scenario.goals.length,
    enableTwist,
    twistAlreadyTriggered
  });

  const goalsBlock =
    scenario.goals.length > 0
      ? [
          'Communication goals the learner needs to accomplish (0-based index):',
          ...scenario.goals.map((g, i) => `  [${i}] ${g}`)
        ].join('\n')
      : '';

  let twistInstruction = '';
  if (enableTwist && scenario.twist) {
    if (pacingState.mustWrapUpNow && !twistAlreadyTriggered) {
      twistInstruction = `Do NOT introduce any new twist now because this scene is wrapping up.`;
    } else if (!twistAlreadyTriggered && turnNumber >= 2) {
      twistInstruction = `CRITICAL REAL-WORLD TWIST (introduce right now in this reply while staying in character): ${scenario.twist} Set "twistTriggered": true in JSON.`;
    } else if (!twistAlreadyTriggered) {
      twistInstruction = `Upcoming real-world twist (do NOT trigger on turn 1 unless natural; save it for turn 2): ${scenario.twist}`;
    } else {
      twistInstruction = `The mid-conversation twist has already been introduced; react realistically to how well the user handles or negotiates it.`;
    }
  }

  let pacingInstruction = `Pacing: Turn ${turnNumber} of ~${targetTurns} (~${Math.round(targetDurationSec / 60)}-minute realistic scene). Move the conversation naturally toward completing the goals without dragging on.`;
  if (pacingState.mustWrapUpNow) {
    pacingInstruction = `FINAL WRAP-UP TURN (${pacingState.reason || 'completed'}): Bring this scene to a warm, natural in-character conclusion RIGHT NOW in 1-2 sentences (confirm outcome / say goodbye politely). Do NOT ask any new open-ended questions, and set "conversationEnded": true in JSON.`;
  } else if (pacingState.isWrappingUp) {
    pacingInstruction = `Pacing: Only 1 turn remains after this (Turn ${turnNumber}/${targetTurns}). Guide the learner to confirm the final detail or wrap up the conversation smoothly. Set "conversationEnded": false unless all goals are clearly resolved and the learner said goodbye.`;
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
    ? `{"userTranscript":"exact words heard","noSpeech":false,"reply":"string","translation":"自然中文译文","goalsAchieved":[0],"twistTriggered":false,"conversationEnded":false,"coaching":{"score":4,"feedback":"简短中文点评","pronunciationNote":"针对发音/语调/连读的一句简短点评","betterWay":"More natural spoken English version"}}`
    : `{"reply":"string","translation":"自然中文译文","goalsAchieved":[0],"twistTriggered":false,"conversationEnded":false,"coaching":{"score":4,"feedback":"简短中文点评","betterWay":"More natural spoken English version"}}`;

  return [
    `You are "${scenario.aiRole}" in an immersive real-world English environment simulation with a Chinese learner ("${scenario.userRole}").`,
    `Language level: ${describeDifficultyLevel(difficulty)}`,
    `Scene: ${scenario.setting}`,
    goalsBlock,
    twistInstruction,
    pacingInstruction,
    vocabNote,
    audioRules,
    `Rules:`,
    `1. Stay 100% in character. Keep "reply" concise natural spoken English (1-2 sentences, conversational, human-sounding—avoid robotic lists or markdown) that moves the real-world situation forward.`,
    `2. If the learner asks you to slow down, repeat, spell, or clarify (communication repair), respond naturally like a helpful real person AND praise that repair habit in "coaching.feedback".`,
    `3. Check which goals (0-based indices) the learner has genuinely accomplished across the conversation so far, and include all achieved indices in "goalsAchieved".`,
    `4. In "coaching", give brief practical Chinese feedback focused on real-world clarity/politeness/effectiveness, plus a more natural native phrasing in "betterWay".`,
    `5. Set "conversationEnded": true when the conversation reaches a natural finish or on the final wrap-up turn; otherwise false.`,
    `6. Respond ONLY with valid JSON:`,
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
  elapsedSec?: number;
  completedGoalsCount?: number;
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
    elapsedSec = 0,
    completedGoalsCount = 0,
    signal
  } = params;

  const turnNumber = history.filter((m) => m.role === 'user').length + 1;
  const pacing = getScenarioPacing(scenario);
  const messages: ChatMessagePayload[] = [
    {
      role: 'system',
      content: buildRoleplaySystemPrompt(scenario, {
        difficulty,
        enableTwist,
        turnNumber,
        targetTurns: pacing.targetTurns,
        elapsedSec,
        targetDurationSec: pacing.targetDurationSec,
        completedGoalsCount,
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
  elapsedSec?: number;
  completedGoalsCount?: number;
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
    elapsedSec = 0,
    completedGoalsCount = 0,
    signal
  } = params;

  const turnNumber = history.filter((m) => m.role === 'user').length + 1;
  const pacing = getScenarioPacing(scenario);

  if (shouldUseHostedProxy(config)) {
    const systemText = buildRoleplaySystemPrompt(scenario, {
      difficulty,
      enableTwist,
      turnNumber,
      targetTurns: pacing.targetTurns,
      elapsedSec,
      targetDurationSec: pacing.targetDurationSec,
      completedGoalsCount,
      twistAlreadyTriggered,
      challengeWords,
      directAudioInput: true
    });
    const historyBlock = history
      .slice(-10)
      .map((m) => `${m.role === 'assistant' ? scenario.aiRole : 'Learner'}: ${m.content}`)
      .join('\n');
    const userInstruction = [
      historyBlock ? `Conversation so far:\n${historyBlock}\n` : '',
      'Listen directly to my spoken voice above and respond strictly in the required JSON format.'
    ]
      .filter(Boolean)
      .join('\n');

    const res = await callHostedRoleplayApi<{ content?: string }>(
      {
        action: 'audio_turn',
        audioBase64: utterance.base64,
        mimeType: utterance.mimeType || 'audio/wav',
        systemPrompt: systemText,
        userInstruction
      },
      { timeoutMs: 22_000, signal }
    );
    return parseAiTurnPayload(res.content || '', Math.max(1, scenario.goals.length));
  }

  if (!isApiConfigReady(config)) {
    throw new Error('当前为本地演示环境，线上版已内置免密钥 AI 口语服务。');
  }

  // Path 1: Gemini Native Multimodal Direct Audio Input (best quality + pronunciation coaching!)
  if (isGeminiApiConfig(config)) {
    const systemText = buildRoleplaySystemPrompt(scenario, {
      difficulty,
      enableTwist,
      turnNumber,
      targetTurns: pacing.targetTurns,
      elapsedSec,
      targetDurationSec: pacing.targetDurationSec,
      completedGoalsCount,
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
          maxOutputTokens: 700
        };
        // Gemini 3.x rejects thinkingConfig.thinkingBudget=0 with HTTP 400; only pass on Gemini 2.5 models
        if (/^gemini-2\.5/i.test(model)) {
          genConfig.thinkingConfig = { thinkingBudget: 0 };
        }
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
      elapsedSec,
      completedGoalsCount,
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
    isFinalTurn?: boolean;
    turnNumber?: number;
    targetTurns?: number;
    challengeWords?: string[];
    speechRate?: number;
  } = {}
): string {
  const difficulty = opts.difficulty ?? scenario.difficulty ?? 'B1';
  const defaultPacing = getScenarioPacing(scenario);
  const targetTurns = opts.targetTurns ?? defaultPacing.targetTurns;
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
    opts.enableTwist && scenario.twist && !opts.isFinalTurn
      ? opts.twistActive
        ? `MID-CONVERSATION TWIST ACTIVE NOW: Naturally introduce and maintain this complication in character: ${scenario.twist}`
        : `Wait until the learner's second reply before introducing any complication; focus on a realistic opening first.`
      : '';
  const pacingLine = opts.isFinalTurn
    ? `FINAL WRAP-UP TURN: Bring this conversation to a warm, natural in-character goodbye right now in 1-2 sentences. Confirm the outcome politely and do NOT ask any new questions.`
    : opts.turnNumber && opts.turnNumber >= targetTurns - 1
      ? `PACING: This is near the end of our ~5-minute conversation (turn ${opts.turnNumber}/${targetTurns}). Wrap up remaining details smoothly.`
      : `PACING: Keep this realistic scene moving naturally toward wrapping up in roughly ${targetTurns} turns (~5 minutes total).`;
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
    pacingLine,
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
  // In hosted mode, keep real-time speech turn crisp; skip redundant extra sidecar call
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

const VALID_IMPROVEMENT_CATEGORIES: ImprovementCategory[] = [
  '语法',
  '用词',
  '地道表达',
  '语用礼貌',
  '发音语调',
  '沟通策略'
];

function normalizeCategory(raw: unknown): ImprovementCategory {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (VALID_IMPROVEMENT_CATEGORIES.includes(trimmed as ImprovementCategory)) {
      return trimmed as ImprovementCategory;
    }
    if (/grammar|语法|时态|句型/i.test(trimmed)) return '语法';
    if (/word|vocab|用词|词汇|搭配/i.test(trimmed)) return '用词';
    if (/polite|tone|礼貌|语用|得体/i.test(trimmed)) return '语用礼貌';
    if (/pronun|inton|发音|语调|连读/i.test(trimmed)) return '发音语调';
    if (/strat|flow|策略|应对|沟通/i.test(trimmed)) return '沟通策略';
  }
  return '地道表达';
}

export interface DialoguePair {
  turnIndex: number;
  aiSaid: string;
  aiTranslation: string;
  userSaid: string;
  isTwist: boolean;
  inlineScore?: number;
  inlineFeedback?: string;
  inlineBetterWay?: string;
  inlinePronunciationNote?: string;
}

/**
 * Deterministically pair every learner reply with the AI prompt it answered,
 * preserving any trailing AI closing line separately for the report footer.
 */
export function buildDialoguePairs(
  messages: RoleplayMessage[],
  scenario: Pick<RoleplayScenario, 'openingLine' | 'openingTranslation'>
): { pairs: DialoguePair[]; closingAiLine?: { content: string; translation?: string } } {
  const pairs: DialoguePair[] = [];
  let pendingAi: RoleplayMessage | null = null;
  let lastAssistant: RoleplayMessage | null = null;
  let lastUserIdx = -1;

  messages.forEach((m, i) => {
    if (m.role === 'user') lastUserIdx = i;
  });

  for (let i = 0; i < messages.length; i += 1) {
    const m = messages[i];
    if (m.role === 'assistant') {
      pendingAi = m;
      lastAssistant = m;
    } else if (m.role === 'user') {
      const isOpeningMatch =
        pendingAi && pendingAi.content.trim() === scenario.openingLine.trim();
      pairs.push({
        turnIndex: pairs.length + 1,
        aiSaid: pendingAi?.content || scenario.openingLine,
        aiTranslation:
          pendingAi?.translation || (isOpeningMatch ? scenario.openingTranslation : ''),
        userSaid: m.content,
        isTwist: Boolean(pendingAi?.isTwist),
        inlineScore: m.coaching?.score,
        inlineFeedback: m.coaching?.feedback,
        inlineBetterWay: m.coaching?.betterWay,
        inlinePronunciationNote: m.coaching?.pronunciationNote
      });
      pendingAi = null;
    }
  }

  const closingAiLine =
    lastAssistant && lastUserIdx >= 0 && messages.indexOf(lastAssistant) > lastUserIdx
      ? {
          content: lastAssistant.content,
          translation: lastAssistant.translation
        }
      : undefined;

  return { pairs, closingAiLine };
}

export function buildLocalFallbackSummary(params: {
  scenario: RoleplayScenario;
  messages: RoleplayMessage[];
  challengeWords: string[];
  completedGoalIndices?: number[];
  durationSec?: number;
  endReason?: RoleplayEndReason;
  fallbackError?: string;
}): RoleplaySessionSummary {
  const {
    scenario,
    messages,
    challengeWords,
    completedGoalIndices = [],
    durationSec,
    endReason = 'manual',
    fallbackError
  } = params;
  const usedWords = findUsedChallengeWords(messages, challengeWords);
  const missedWords = challengeWords.filter((w) => !usedWords.includes(w));
  const { pairs, closingAiLine } = buildDialoguePairs(messages, scenario);

  const goalsStatus = scenario.goals.map((goal, idx) => ({
    goal,
    achieved: completedGoalIndices.includes(idx)
  }));
  const achievedCount = goalsStatus.filter((g) => g.achieved).length;

  const dialogueReview: RoleplayDialogueTurnReview[] = pairs.map((p) => ({
    turnIndex: p.turnIndex,
    aiSaid: p.aiSaid,
    aiTranslation: p.aiTranslation,
    userSaid: p.userSaid,
    score: p.inlineScore,
    critique: p.inlineFeedback || '已完成本轮回应，点击下方「重试 AI 深度分析」可获取语法与语境精批。',
    pronunciationNote: p.inlinePronunciationNote,
    betterWay: p.inlineBetterWay,
    isTwist: p.isTwist
  }));

  const improvements: RoleplayImprovementItem[] = pairs
    .filter((p) => p.inlineBetterWay && p.inlineBetterWay.trim())
    .slice(0, 4)
    .map((p) => ({
      category: p.inlinePronunciationNote ? '发音语调' : '地道表达',
      title: `第 ${p.turnIndex} 轮表达优化`,
      original: p.userSaid,
      issue: p.inlineFeedback || '可换用更贴近母语者习惯的说法。',
      betterWay: p.inlineBetterWay!.trim(),
      tip: p.inlinePronunciationNote || '可点击右侧喇叭跟读原声，强化语感与连读。'
    }));

  const avgInlineScore = pairs.filter((p) => typeof p.inlineScore === 'number');
  const computedScore =
    avgInlineScore.length > 0
      ? Math.max(
          55,
          Math.min(
            98,
            Math.round(
              (avgInlineScore.reduce((acc, p) => acc + (p.inlineScore || 4), 0) /
                avgInlineScore.length) *
                18 +
                (achievedCount / Math.max(1, scenario.goals.length)) * 10
            )
          )
        )
      : Math.min(92, 68 + achievedCount * 7 + Math.min(pairs.length, 4) * 2);

  return {
    overallScore: computedScore,
    dimensions: {
      clarity: 4,
      adaptability: achievedCount >= 2 ? 4 : 3,
      naturalness: 4,
      grammar: 4
    },
    goalsStatus,
    fluencyNote: `完成 ${pairs.length} 轮实战对话，达成 ${achievedCount}/${scenario.goals.length} 项沟通目标。已整理完整上下文对话对照，可随时重试 AI 深度分析获取逐句精批。`,
    usedWords,
    missedWords,
    upgrades: improvements.slice(0, 3).map((it) => ({
      original: it.original,
      upgraded: it.betterWay,
      reason: it.issue
    })),
    takeawayPhrases: scenario.survivalPhrases.slice(0, 4),
    nextTip: '建议对照逐轮记录跟读「地道表达」，下次尝试开启「盲听优先」强化真实听辨。',
    durationSec,
    turnCount: pairs.length,
    endReason,
    aiGenerated: false,
    fallbackError,
    strengths:
      pairs.length > 0
        ? [`顺利完成了 ${pairs.length} 轮真实场景互动，保持了连续的沟通节奏。`]
        : undefined,
    improvements,
    dialogueReview,
    closingAiLine
  };
}

async function callEvaluationModel(
  config: RoleplayApiConfig,
  systemPrompt: string,
  userPrompt: string,
  signal?: AbortSignal
): Promise<string> {
  if (shouldUseHostedProxy(config)) {
    const res = await callHostedRoleplayApi<{ content?: string }>(
      {
        action: 'evaluate',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.35,
        max_tokens: 2000,
        expectJson: true
      },
      { timeoutMs: 20_000, signal }
    );
    if (!res.content) throw new Error('模型未返回有效复盘内容。');
    return res.content;
  }

  // Prefer Gemini native generateContent with responseMimeType JSON & fast failover
  if (isGeminiApiConfig(config)) {
    const nativeBase = resolveGeminiNativeBaseUrl(config.baseUrl);
    const modelsToTry = Array.from(new Set([config.model.trim(), ...GEMINI_FALLBACK_CHAT_MODELS])).slice(0, 2);
    let lastError: Error | null = null;

    for (let i = 0; i < modelsToTry.length; i += 1) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const model = modelsToTry[i];
      const linked = createTimeoutLinkedSignal(signal, 16_000);
      try {
        const requestUrl = `${nativeBase}/models/${encodeURIComponent(model)}:generateContent`;
        const genConfig: Record<string, unknown> = {
          responseMimeType: 'application/json',
          temperature: 0.35,
          maxOutputTokens: 2800
        };
        if (/^gemini-2\.5/i.test(model)) {
          genConfig.thinkingConfig = { thinkingBudget: 0 };
        }
        const res = await fetch(requestUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': config.apiKey.trim()
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: genConfig
          }),
          signal: linked.signal
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          if (i + 1 < modelsToTry.length && (res.status === 404 || res.status === 503 || res.status === 429)) {
            lastError = new Error(formatApiError(res.status, errText));
            continue;
          }
          throw new Error(formatApiError(res.status, errText));
        }
        const json = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const rawText = json.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === 'string')?.text;
        if (!rawText) throw new Error('模型未返回有效复盘内容。');
        return rawText;
      } catch (err) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        if ((err as Error)?.name === 'AbortError' || linked.didTimeout()) {
          lastError = new Error('AI 复盘生成超时，已先为你展示本地完整对话对照。');
          continue;
        }
        if (i + 1 < modelsToTry.length) {
          lastError = err instanceof Error ? err : new Error('复盘请求失败');
          continue;
        }
        throw err;
      } finally {
        linked.cleanup();
      }
    }
    throw lastError ?? new Error('AI 复盘生成失败，请重试。');
  }

  return callChatCompletions(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    { temperature: 0.35, maxTokens: 2200, timeoutMs: 16_000, expectJson: true, signal }
  );
}

export async function evaluateRoleplaySession(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  messages: RoleplayMessage[];
  challengeWords: string[];
  completedGoalIndices?: number[];
  durationSec?: number;
  endReason?: RoleplayEndReason;
  signal?: AbortSignal;
}): Promise<RoleplaySessionSummary> {
  const {
    config,
    scenario,
    messages,
    challengeWords,
    completedGoalIndices = [],
    durationSec,
    endReason = 'manual',
    signal
  } = params;
  const usedWords = findUsedChallengeWords(messages, challengeWords);
  const missedWords = challengeWords.filter((w) => !usedWords.includes(w));
  const { pairs, closingAiLine } = buildDialoguePairs(messages, scenario);

  const numberedTranscript =
    pairs.length > 0
      ? pairs
          .map(
            (p) =>
              `[Turn ${p.turnIndex}]${p.isTwist ? ' (TWIST)' : ''}\n${scenario.aiRole}: ${p.aiSaid}\nLearner: ${p.userSaid}${
                p.inlinePronunciationNote ? `\n(Live pronunciation note: ${p.inlinePronunciationNote})` : ''
              }`
          )
          .join('\n\n') +
        (closingAiLine ? `\n\n[Closing]\n${scenario.aiRole}: ${closingAiLine.content}` : '')
      : messages
          .map((m) => `${m.role === 'assistant' ? scenario.aiRole : 'Learner'}: ${m.content}`)
          .join('\n');

  const goalsList = scenario.goals.map((g, i) => `[${i}] ${g}`).join('\n');

  const systemPrompt = `You are a thorough, encouraging real-world English communication coach evaluating a completed roleplay session for a Chinese learner.
Provide detailed, specific, actionable feedback in Simplified Chinese (while keeping English quotes and better expressions in natural English).
Reply ONLY with valid JSON matching this exact schema:
{
  "overallScore": 85,
  "dimensions": { "clarity": 4, "adaptability": 4, "naturalness": 4, "grammar": 4 },
  "goalsAchieved": [0, 1],
  "goalNotes": [{ "index": 0, "evidence": "简短说明在哪一轮怎么达成，或未达成缺少什么" }],
  "twistReview": "一句针对突发状况应对表现的具体点评（若无突发状况可留空）",
  "fluencyNote": "2-3 句综合总结：真实环境应对得失、最突出优势与首要提升方向",
  "strengths": ["引用用户原话肯定做得好的地方 1", "肯定做得好的地方 2"],
  "improvements": [
    {
      "category": "语法 | 用词 | 地道表达 | 语用礼貌 | 发音语调 | 沟通策略",
      "title": "6-12 字问题标题",
      "original": "用户的原句（引用）",
      "issue": "结合上下文解释为什么不够准确、自然或礼貌",
      "betterWay": "More natural native spoken English alternative",
      "tip": "以后遇到类似情况可以直接套用的小技巧"
    }
  ],
  "turnReviews": [
    {
      "turnIndex": 1,
      "aiTranslation": "对方（电脑）该句的自然中文翻译",
      "userTranslation": "用户该句的意思翻译",
      "score": 4,
      "critique": "结合上一句对方提问，点评这一轮回答是否切题、准确、得体",
      "betterWay": "更地道自然的本轮回复（若用户已非常地道也可提供另一种高频表达）",
      "pronunciationNote": "发音/语调/连读建议（无音频信息时可留空）"
    }
  ],
  "upgrades": [{ "original": "learner sentence", "upgraded": "natural spoken alternative", "reason": "简短中文原因" }],
  "takeawayPhrases": [{ "en": "high-frequency survival sentence", "zh": "中文" }],
  "nextTip": "下一次练这个场景最值得专注改进的一个行动建议"
}
Rules:
- Cover EVERY turn from Turn 1 to Turn ${Math.max(1, pairs.length)} inside "turnReviews".
- Include 2-3 concrete "strengths" and 3-5 genuinely helpful "improvements" (do not invent errors; focus on high-value upgrades if learner spoke well).
- "overallScore" must be 50-100. Dimensions are integers 1-5.`;

  const userPrompt = `Scene: ${scenario.title} (${scenario.setting})
AI Role: ${scenario.aiRole} (${scenario.aiRoleZh})
Difficulty: ${scenario.difficulty}
Twist scenario: ${scenario.twistZh} (${scenario.twist})
Goals:
${goalsList}
Optional vocab: ${challengeWords.join(', ') || 'none'}
Transcript (${pairs.length} exchanges):
${numberedTranscript}`;

  if (!shouldUseHostedProxy(config) && !isApiConfigReady(config)) {
    return buildLocalFallbackSummary({
      scenario,
      messages,
      challengeWords,
      completedGoalIndices,
      durationSec,
      endReason,
      fallbackError: '当前为本地演示环境，已为你生成完整上下文对话对照。'
    });
  }

  let raw: string;
  try {
    raw = await callEvaluationModel(config, systemPrompt, userPrompt, signal);
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return buildLocalFallbackSummary({
        scenario,
        messages,
        challengeWords,
        completedGoalIndices,
        durationSec,
        endReason,
        fallbackError: err.message
      });
    }
    throw err;
  }
  const obj = extractJsonBlock(raw);

  if (obj) {
    const overallScore = Math.max(50, Math.min(100, Math.round(Number(obj.overallScore) || 82)));
    const rawDims = (obj.dimensions as Record<string, unknown> | undefined) ?? {};
    const dimensions: CopingDimensions = {
      clarity: clampDim(rawDims.clarity, 4),
      adaptability: clampDim(rawDims.adaptability, 4),
      naturalness: clampDim(rawDims.naturalness, 4),
      grammar: clampDim(rawDims.grammar, clampDim(rawDims.naturalness, 4))
    };

    const aiGoals = Array.isArray(obj.goalsAchieved)
      ? obj.goalsAchieved.map((n) => Math.round(Number(n)))
      : [];
    const mergedGoalSet = new Set([...completedGoalIndices, ...aiGoals]);
    const goalNotesMap = new Map<number, string>();
    if (Array.isArray(obj.goalNotes)) {
      for (const gn of obj.goalNotes) {
        if (gn && typeof gn === 'object') {
          const r = gn as Record<string, unknown>;
          const idx = Math.round(Number(r.index));
          if (Number.isInteger(idx) && typeof r.evidence === 'string' && r.evidence.trim()) {
            goalNotesMap.set(idx, r.evidence.trim());
          }
        }
      }
    }
    const goalsStatus = scenario.goals.map((goal, idx) => ({
      goal,
      achieved: mergedGoalSet.has(idx),
      evidence: goalNotesMap.get(idx)
    }));

    const achievedCount = goalsStatus.filter((g) => g.achieved).length;
    const fluencyNote =
      typeof obj.fluencyNote === 'string' && obj.fluencyNote.trim()
        ? obj.fluencyNote.trim()
        : `完成 ${pairs.length || messages.filter((m) => m.role === 'user').length} 轮实战对话，达成 ${achievedCount}/${scenario.goals.length} 项沟通目标。`;

    const rawUpgrades = Array.isArray(obj.upgrades)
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
          .slice(0, 4)
      : [];

    const parsedImprovements: RoleplayImprovementItem[] = Array.isArray(obj.improvements)
      ? obj.improvements
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const r = item as Record<string, unknown>;
            const betterWay =
              typeof r.betterWay === 'string'
                ? r.betterWay.trim()
                : typeof r.upgraded === 'string'
                  ? r.upgraded.trim()
                  : '';
            const issue = typeof r.issue === 'string' ? r.issue.trim() : '';
            if (!betterWay && !issue) return null;
            return {
              category: normalizeCategory(r.category),
              title:
                typeof r.title === 'string' && r.title.trim() ? r.title.trim() : '表达升级建议',
              original: typeof r.original === 'string' ? r.original.trim() : '',
              issue,
              betterWay,
              tip: typeof r.tip === 'string' ? r.tip.trim() : ''
            };
          })
          .filter((x): x is RoleplayImprovementItem => Boolean(x))
          .slice(0, 6)
      : [];

    // Seamless fallback if an AI response only returned legacy `upgrades`
    const improvements: RoleplayImprovementItem[] =
      parsedImprovements.length > 0
        ? parsedImprovements
        : rawUpgrades.map((u) => ({
            category: '地道表达' as ImprovementCategory,
            title: '更地道的母语说法',
            original: u.original,
            issue: u.reason,
            betterWay: u.upgraded,
            tip: '建议朗读一遍对比语序与搭配差异。'
          }));

    const upgrades =
      rawUpgrades.length > 0
        ? rawUpgrades.slice(0, 3)
        : improvements.slice(0, 3).map((it) => ({
            original: it.original,
            upgraded: it.betterWay,
            reason: it.issue
          }));

    const aiTurnMap = new Map<number, Record<string, unknown>>();
    if (Array.isArray(obj.turnReviews)) {
      for (const tr of obj.turnReviews) {
        if (tr && typeof tr === 'object') {
          const r = tr as Record<string, unknown>;
          const tIdx = Math.round(Number(r.turnIndex));
          if (Number.isInteger(tIdx) && tIdx >= 1) aiTurnMap.set(tIdx, r);
        }
      }
    }

    const dialogueReview: RoleplayDialogueTurnReview[] = pairs.map((p) => {
      const tr = aiTurnMap.get(p.turnIndex);
      const aiTranslation =
        (tr && typeof tr.aiTranslation === 'string' && tr.aiTranslation.trim()) ||
        p.aiTranslation ||
        '';
      const userTranslation =
        tr && typeof tr.userTranslation === 'string' && tr.userTranslation.trim()
          ? tr.userTranslation.trim()
          : undefined;
      const critique =
        (tr && typeof tr.critique === 'string' && tr.critique.trim()) ||
        p.inlineFeedback ||
        '回答清晰推进了场景对话。';
      const betterWay =
        (tr && typeof tr.betterWay === 'string' && tr.betterWay.trim()) ||
        p.inlineBetterWay ||
        undefined;
      const pronunciationNote =
        (tr && typeof tr.pronunciationNote === 'string' && tr.pronunciationNote.trim()) ||
        p.inlinePronunciationNote ||
        undefined;
      const score =
        tr && Number.isFinite(Number(tr.score))
          ? clampDim(tr.score, p.inlineScore ?? 4)
          : p.inlineScore;
      return {
        turnIndex: p.turnIndex,
        aiSaid: p.aiSaid,
        aiTranslation,
        userSaid: p.userSaid,
        userTranslation,
        score,
        critique,
        pronunciationNote,
        betterWay,
        isTwist: p.isTwist
      };
    });

    const strengths = Array.isArray(obj.strengths)
      ? obj.strengths
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim())
          .slice(0, 4)
      : undefined;

    const twistReview =
      typeof obj.twistReview === 'string' && obj.twistReview.trim()
        ? obj.twistReview.trim()
        : undefined;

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
          .slice(0, 4)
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
      nextTip,
      durationSec,
      turnCount: pairs.length,
      endReason,
      aiGenerated: true,
      strengths,
      improvements,
      dialogueReview,
      closingAiLine,
      twistReview
    };
  }

  return buildLocalFallbackSummary({
    scenario,
    messages,
    challengeWords,
    completedGoalIndices,
    durationSec,
    endReason,
    fallbackError: 'AI 返回格式异常，已展示本地完整上下文对照。'
  });
}
