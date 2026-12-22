import type {
  RoleplayApiConfig,
  RoleplayDifficulty,
  RoleplayMessage,
  RoleplayPhrase,
  RoleplayScenario,
  RoleplaySessionSummary,
  TurnCoaching
} from '../types/roleplay';
import { buildEndpointUrl, isApiConfigReady } from './roleplayConfig';
import { DIFFICULTY_META } from './roleplayScenarios';

export interface AiTurnResult {
  reply: string;
  translation?: string;
  coaching?: TurnCoaching;
  completedMissions: number[];
  suggestedReplies: string[];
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

function buildAuthHeaders(config: RoleplayApiConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }
  return headers;
}

export function formatApiError(status: number | null, rawBody = ''): string {
  const lower = rawBody.toLowerCase();
  if (status === 401 || status === 403 || lower.includes('invalid_api_key') || lower.includes('unauthorized')) {
    return 'API Key 无效或权限不足，请检查是否填写完整。';
  }
  if (status === 404 || lower.includes('model_not_found') || lower.includes('does not exist')) {
    return '接口地址或模型名称不存在，请检查 Base URL 与 Model 名称。';
  }
  if (status === 429 || lower.includes('rate_limit') || lower.includes('quota') || lower.includes('insufficient')) {
    return '当前 API 额度不足或触发限流，请稍后再试或更换模型。';
  }
  if (status && status >= 500) {
    return `上游模型服务暂时不可用（HTTP ${status}），请稍后重试。`;
  }
  if (status === null) {
    return '无法连接到该接口（可能是网络受限、地址错误或跨域 CORS 被拦截），可尝试支持浏览器直连的服务商（如 DeepSeek、硅基流动、智谱、OpenAI、OpenRouter）。';
  }
  return `请求失败（HTTP ${status}），请检查 API 配置。`;
}

async function callChatCompletions(
  config: RoleplayApiConfig,
  messages: ChatMessagePayload[],
  options: {
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    expectJson?: boolean;
    reasoningEffort?: 'low' | 'medium' | 'high';
  } = {}
): Promise<string> {
  if (!isApiConfigReady(config)) {
    throw new Error('请先配置有效的 API Base URL、Key 和模型名称。');
  }

  const url = buildEndpointUrl(config.baseUrl, '/chat/completions');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 28_000);
  const isGemini =
    config.providerId === 'gemini' ||
    /generativelanguage\.googleapis\.com/i.test(config.baseUrl);

  try {
    const requestedTokens = options.maxTokens ?? 600;
    const body: Record<string, unknown> = {
      model: config.model.trim(),
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: isGemini ? Math.max(requestedTokens, 1200) : requestedTokens
    };
    if (isGemini) {
      // 'low' works across Gemini 3.8 Flash / 3.1 Flash-Lite and minimizes voice turn latency
      body.reasoning_effort = options.reasoningEffort ?? 'low';
    }
    if (options.expectJson) {
      // Attach response_format for providers known to accept json_object cleanly
      if (['gemini', 'openai', 'deepseek', 'groq', 'moonshot', 'siliconflow'].includes(config.providerId)) {
        body.response_format = { type: 'json_object' };
      }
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
        throw new Error('AI 响应超时，请检查网络或切换响应更快的模型。');
      }
      throw new Error(formatApiError(null));
    }

    // Retry once without response_format / reasoning_effort if a custom or proxy endpoint rejects them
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

    const json = (await res.json()) as {
      choices?: { message?: { content?: string | { type?: string; text?: string }[] } }[];
    };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content.trim()) {
      return content.trim();
    }
    if (Array.isArray(content)) {
      const joined = content
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join('')
        .trim();
      if (joined) return joined;
    }
    throw new Error('模型返回了空内容，请重试或检查模型名称。');
  } finally {
    clearTimeout(timeout);
  }
}

export async function testApiConnection(config: RoleplayApiConfig): Promise<ApiTestResult> {
  const started = Date.now();
  try {
    await callChatCompletions(
      config,
      [{ role: 'user', content: 'Reply with OK.' }],
      { temperature: 0, maxTokens: 12, timeoutMs: 12_000, expectJson: false }
    );
    const latencyMs = Date.now() - started;
    return {
      ok: true,
      latencyMs,
      message: `连接成功（${latencyMs} ms），可以开始情景对话`
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '连接测试失败'
    };
  }
}

export function extractJsonBlock(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // try fenced or substring JSON
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim()) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // continue
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function parseAiTurnPayload(raw: string, missionCount: number): AiTurnResult {
  const obj = extractJsonBlock(raw);
  if (!obj || typeof obj.reply !== 'string' || !obj.reply.trim()) {
    const cleaned = raw
      .replace(/```(?:json)?/gi, '')
      .replace(/```/g, '')
      .trim();
    return {
      reply: cleaned || "Could you say that again? I didn't quite catch that.",
      completedMissions: [],
      suggestedReplies: []
    };
  }

  let coaching: TurnCoaching | undefined;
  if (obj.coaching && typeof obj.coaching === 'object') {
    const c = obj.coaching as Record<string, unknown>;
    const score = Math.max(1, Math.min(5, Math.round(Number(c.score) || 4)));
    const feedback = typeof c.feedback === 'string' ? c.feedback.trim() : '';
    const betterWay = typeof c.betterWay === 'string' ? c.betterWay.trim() : '';
    const grammarFix = typeof c.grammarFix === 'string' ? c.grammarFix.trim() : undefined;
    if (feedback || betterWay || grammarFix) {
      coaching = {
        score,
        feedback: feedback || '表达清晰自然。',
        betterWay: betterWay || '',
        grammarFix: grammarFix || undefined
      };
    }
  }

  const completedMissions = Array.isArray(obj.completedMissions)
    ? Array.from(
        new Set(
          obj.completedMissions
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n >= 0 && n < missionCount)
        )
      )
    : [];

  const suggestedReplies = Array.isArray(obj.suggestedReplies)
    ? obj.suggestedReplies
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 3)
    : [];

  return {
    reply: obj.reply.trim(),
    translation: typeof obj.translation === 'string' && obj.translation.trim() ? obj.translation.trim() : undefined,
    coaching,
    completedMissions,
    suggestedReplies
  };
}

export function buildRoleplaySystemPrompt(
  scenario: RoleplayScenario,
  difficulty: RoleplayDifficulty,
  challengeWords: string[] = []
): string {
  const diff = DIFFICULTY_META[difficulty];
  const missionList = scenario.missions.map((m, i) => `${i}: ${m}`).join('\n');
  const vocabNote =
    challengeWords.length > 0
      ? `Bonus vocabulary the user recently studied (encourage naturally, never force): ${challengeWords.join(', ')}.`
      : '';

  return [
    `You are roleplaying as "${scenario.aiRole}" talking face-to-face with "${scenario.userRole}" in a real-life English environment.`,
    `Scene context: ${scenario.setting}`,
    `Target speaking level (${difficulty}): ${diff.guide}`,
    `User missions (0-based indices):\n${missionList}`,
    vocabNote,
    `Rules:`,
    `1. Stay 100% in character in "reply". Keep "reply" concise, natural spoken English (1-3 short sentences), moving the real-life situation forward with realistic follow-up questions.`,
    `2. Never break character inside "reply". Put all Chinese coaching in the "coaching" object.`,
    `3. Evaluate the user's latest utterance honestly in "coaching": give a 1-5 naturalness score, brief Chinese feedback (<=28 chars), a more native spoken alternative "betterWay" in English, and optional "grammarFix" only if there is an actual mistake.`,
    `4. In "completedMissions", list ALL 0-based mission indices the user has satisfactorily achieved so far across the conversation.`,
    `5. In "suggestedReplies", give 2 short natural English replies the user could say next.`,
    `6. Respond ONLY with valid JSON matching this schema:`,
    `{"reply":"string","translation":"自然中文译文","coaching":{"score":4,"feedback":"简短中文点评","betterWay":"More natural spoken English version","grammarFix":"可选：语法修正"},"completedMissions":[0],"suggestedReplies":["option 1","option 2"]}`
  ]
    .filter(Boolean)
    .join('\n');
}

export async function sendRoleplayTurn(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  difficulty: RoleplayDifficulty;
  history: RoleplayMessage[];
  userText: string;
  challengeWords?: string[];
}): Promise<AiTurnResult> {
  const { config, scenario, difficulty, history, userText, challengeWords = [] } = params;
  const messages: ChatMessagePayload[] = [
    { role: 'system', content: buildRoleplaySystemPrompt(scenario, difficulty, challengeWords) }
  ];

  // Include recent 12 turns for fast, focused context
  for (const msg of history.slice(-12)) {
    messages.push({
      role: msg.role,
      content: msg.content
    });
  }
  messages.push({ role: 'user', content: userText.trim() });

  const raw = await callChatCompletions(config, messages, {
    temperature: 0.72,
    maxTokens: 520,
    expectJson: true
  });
  return parseAiTurnPayload(raw, scenario.missions.length);
}

export async function generateStuckHints(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  difficulty: RoleplayDifficulty;
  lastAssistantLine: string;
  chineseIntent?: string;
}): Promise<RoleplayPhrase[]> {
  const { config, scenario, difficulty, lastAssistantLine, chineseIntent } = params;
  const intentPrompt = chineseIntent?.trim()
    ? `The user wants to express this Chinese idea: "${chineseIntent.trim()}". Give 3 natural spoken English ways to say it in this exact scene.`
    : `The user is stuck and needs 3 natural spoken English ways to reply to the AI's last line in this exact scene.`;

  const raw = await callChatCompletions(
    config,
    [
      {
        role: 'system',
        content: `You are an English speaking coach for real-world scenarios (${difficulty} level). Reply ONLY with valid JSON: {"hints":[{"en":"natural spoken English","zh":"中文意思"}]}. Keep each option concise and immediately speakable.`
      },
      {
        role: 'user',
        content: `Scene: ${scenario.title} (${scenario.setting})\n${scenario.aiRole} just said: "${lastAssistantLine}"\n${intentPrompt}`
      }
    ],
    { temperature: 0.65, maxTokens: 320, expectJson: true }
  );

  const obj = extractJsonBlock(raw);
  if (obj && Array.isArray(obj.hints)) {
    const parsed = obj.hints
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        if (typeof rec.en !== 'string' || !rec.en.trim()) return null;
        return {
          en: rec.en.trim(),
          zh: typeof rec.zh === 'string' ? rec.zh.trim() : ''
        };
      })
      .filter((x): x is RoleplayPhrase => Boolean(x))
      .slice(0, 3);
    if (parsed.length > 0) return parsed;
  }

  return scenario.usefulPhrases.slice(0, 3);
}

export async function evaluateRoleplaySession(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  difficulty: RoleplayDifficulty;
  messages: RoleplayMessage[];
}): Promise<RoleplaySessionSummary> {
  const { config, scenario, difficulty, messages } = params;
  const transcript = messages
    .map((m) => `${m.role === 'assistant' ? scenario.aiRole : 'User'}: ${m.content}`)
    .join('\n');

  const raw = await callChatCompletions(
    config,
    [
      {
        role: 'system',
        content: `You are an encouraging, sharp spoken-English coach reviewing a real-world roleplay (${difficulty}). Reply ONLY with valid JSON: {"overallScore":85,"fluencyNote":"一句精炼中文总评","strengths":["亮点1","亮点2"],"upgrades":[{"original":"用户原句","upgraded":"更地道口语表达","reason":"简短中文原因"}],"nextTip":"一句下次练习建议"}. Keep upgrades to at most 3 high-value items.`
      },
      {
        role: 'user',
        content: `Scene: ${scenario.title} (${scenario.setting})\nMissions: ${scenario.missions.join('; ')}\nTranscript:\n${transcript}`
      }
    ],
    { temperature: 0.5, maxTokens: 650, expectJson: true }
  );

  const obj = extractJsonBlock(raw);
  if (obj) {
    const overallScore = Math.max(40, Math.min(100, Math.round(Number(obj.overallScore) || 82)));
    const fluencyNote =
      typeof obj.fluencyNote === 'string' && obj.fluencyNote.trim()
        ? obj.fluencyNote.trim()
        : '能在真实语境中完成有效交流，句式自然度还有提升空间。';
    const strengths = Array.isArray(obj.strengths)
      ? obj.strengths.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 3)
      : ['能围绕场景目标主动回应'];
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
    const nextTip =
      typeof obj.nextTip === 'string' && obj.nextTip.trim()
        ? obj.nextTip.trim()
        : '下次可以尝试隐藏字幕进行纯听力跟答，进一步提升真实临场反应。';
    return { overallScore, fluencyNote, strengths, upgrades, nextTip };
  }

  return {
    overallScore: 82,
    fluencyNote: '已完成本轮情景口语练习，能在真实外语语境下持续推进对话。',
    strengths: ['敢于在陌生场景中完整表达意图'],
    upgrades: [],
    nextTip: '下次可以尝试打开「纯听盲练」模式隐藏英文字幕，加速听说反应。'
  };
}
