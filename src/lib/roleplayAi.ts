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

export interface AiTurnResult {
  reply: string;
  translation?: string;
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
}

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

async function callChatCompletions(
  config: RoleplayApiConfig,
  messages: ChatMessagePayload[],
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number; expectJson?: boolean } = {}
): Promise<string> {
  if (!isApiConfigReady(config)) {
    throw new Error('请先配置有效的 API Key 与接口信息。');
  }

  const url = buildEndpointUrl(config.baseUrl, '/chat/completions');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 26_000);
  const isGemini =
    config.providerId === 'gemini' || /generativelanguage\.googleapis\.com/i.test(config.baseUrl);

  try {
    const requestedTokens = options.maxTokens ?? 480;
    const body: Record<string, unknown> = {
      model: config.model.trim(),
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: isGemini ? Math.max(requestedTokens, 1000) : requestedTokens
    };
    if (isGemini) body.reasoning_effort = 'low';
    if (
      options.expectJson &&
      ['gemini', 'openai', 'deepseek', 'moonshot', 'siliconflow'].includes(config.providerId)
    ) {
      body.response_format = { type: 'json_object' };
    }

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: buildAuthHeaders(config),
        body: JSON.stringify(body),
        signal: controller.signal
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        throw new Error('AI 响应超时，请稍后再试。');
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
        signal: controller.signal
      });
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(formatApiError(res.status, errText));
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('模型返回内容为空。');
    return content;
  } finally {
    clearTimeout(timeout);
  }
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
  if (obj && typeof obj.reply === 'string' && obj.reply.trim()) {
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
              .filter((n) => Number.isInteger(n) && n >= 0 && n < maxGoalCount)
          )
        ).sort((a, b) => a - b)
      : undefined;

    return {
      reply: obj.reply.trim(),
      translation: typeof obj.translation === 'string' ? obj.translation.trim() : undefined,
      coaching,
      goalsAchieved,
      twistTriggered: typeof obj.twistTriggered === 'boolean' ? obj.twistTriggered : undefined
    };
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

  return [
    `You are "${scenario.aiRole}" in an immersive real-world English environment simulation with a Chinese learner ("${scenario.userRole}").`,
    `Language level: ${describeDifficultyLevel(difficulty)}`,
    `Scene: ${scenario.setting}`,
    goalsBlock,
    twistInstruction,
    vocabNote,
    `Rules:`,
    `1. Stay 100% in character. Keep "reply" concise natural spoken English (1-3 sentences) that moves the real-world situation forward.`,
    `2. If the learner asks you to slow down, repeat, spell, or clarify (communication repair), respond naturally like a helpful real person AND praise that repair habit in "coaching.feedback".`,
    `3. Check which goals (0-based indices) the learner has genuinely accomplished across the conversation so far, and include all achieved indices in "goalsAchieved".`,
    `4. In "coaching", give brief practical Chinese feedback focused on real-world clarity/politeness/effectiveness, plus a more natural native phrasing in "betterWay".`,
    `5. Respond ONLY with valid JSON:`,
    `{"reply":"string","translation":"自然中文译文","goalsAchieved":[0],"twistTriggered":false,"coaching":{"score":4,"feedback":"简短中文点评","betterWay":"More natural spoken English version"}}`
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
}): Promise<AiTurnResult> {
  const {
    config,
    scenario,
    history,
    userText,
    challengeWords = [],
    difficulty = scenario.difficulty,
    enableTwist = true,
    twistAlreadyTriggered = false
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
    expectJson: true
  });
  return parseAiTurnPayload(raw, Math.max(1, scenario.goals.length));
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
