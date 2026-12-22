import type {
  RoleplayApiConfig,
  RoleplayMessage,
  RoleplayScenario,
  RoleplaySessionSummary,
  TurnCoaching
} from '../types/roleplay';
import { buildEndpointUrl, isApiConfigReady } from './roleplayConfig';

export interface AiTurnResult {
  reply: string;
  translation?: string;
  coaching?: TurnCoaching;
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
    if (options.expectJson && ['gemini', 'openai', 'deepseek', 'moonshot', 'siliconflow'].includes(config.providerId)) {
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

export function parseAiTurnPayload(raw: string): AiTurnResult {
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

    return {
      reply: obj.reply.trim(),
      translation: typeof obj.translation === 'string' ? obj.translation.trim() : undefined,
      coaching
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

export function buildRoleplaySystemPrompt(
  scenario: RoleplayScenario,
  challengeWords: string[] = []
): string {
  const vocabNote =
    challengeWords.length > 0
      ? `Target vocabulary from the user's recent study list to naturally elicit: ${challengeWords.join(', ')}.`
      : '';

  return [
    `You are "${scenario.aiRole}" talking with a Chinese senior high school student ("${scenario.userRole}") in English (CEFR B1 level).`,
    `Scene: ${scenario.setting}`,
    vocabNote,
    `Rules:`,
    `1. Keep "reply" concise natural spoken English (1-3 sentences) and ask realistic follow-up questions.`,
    `2. Put brief Chinese feedback and a more natural phrasing in "coaching".`,
    `3. Respond ONLY with valid JSON:`,
    `{"reply":"string","translation":"自然中文译文","coaching":{"score":4,"feedback":"简短中文点评","betterWay":"More natural spoken English version"}}`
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
}): Promise<AiTurnResult> {
  const { config, scenario, history, userText, challengeWords = [] } = params;
  const messages: ChatMessagePayload[] = [
    { role: 'system', content: buildRoleplaySystemPrompt(scenario, challengeWords) }
  ];
  for (const msg of history.slice(-10)) {
    messages.push({ role: msg.role, content: msg.content });
  }
  messages.push({ role: 'user', content: userText.trim() });

  const raw = await callChatCompletions(config, messages, {
    temperature: 0.72,
    maxTokens: 420,
    expectJson: true
  });
  return parseAiTurnPayload(raw);
}

export async function evaluateRoleplaySession(params: {
  config: RoleplayApiConfig;
  scenario: RoleplayScenario;
  messages: RoleplayMessage[];
  challengeWords: string[];
}): Promise<RoleplaySessionSummary> {
  const { config, scenario, messages, challengeWords } = params;
  const usedWords = findUsedChallengeWords(messages, challengeWords);
  const missedWords = challengeWords.filter((w) => !usedWords.includes(w));

  const transcript = messages
    .map((m) => `${m.role === 'assistant' ? scenario.aiRole : 'Student'}: ${m.content}`)
    .join('\n');

  const raw = await callChatCompletions(
    config,
    [
      {
        role: 'system',
        content: `You are an encouraging high-school English speaking coach. Focus on how well the student used the target words (${challengeWords.join(', ')}). Reply ONLY with valid JSON: {"overallScore":85,"fluencyNote":"一句中文总评","upgrades":[{"original":"学生原句","upgraded":"更地道表达","reason":"简短中文原因"}],"nextTip":"一句关于未用到目标词或下次练词的建议"}. Keep at most 3 upgrades.`
      },
      {
        role: 'user',
        content: `Scene: ${scenario.title}\nUsed words: ${usedWords.join(', ') || 'none'}\nMissed words: ${missedWords.join(', ') || 'none'}\nTranscript:\n${transcript}`
      }
    ],
    { temperature: 0.5, maxTokens: 500, expectJson: true }
  );

  const obj = extractJsonBlock(raw);
  if (obj) {
    const overallScore = Math.max(50, Math.min(100, Math.round(Number(obj.overallScore) || 82)));
    const fluencyNote =
      typeof obj.fluencyNote === 'string' && obj.fluencyNote.trim()
        ? obj.fluencyNote.trim()
        : `完成 ${messages.filter((m) => m.role === 'user').length} 轮对话，已灵活运用 ${usedWords.length} 个本轮目标词。`;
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
        : missedWords.length > 0
          ? `下次可试着把 ${missedWords.join('、')} 造进对话里巩固记忆。`
          : '目标词全部开口运用成功，继续保持每日开口输出！';

    return { overallScore, fluencyNote, usedWords, missedWords, upgrades, nextTip };
  }

  return {
    overallScore: 82,
    fluencyNote: `已完成本轮情景口语，开口运用了 ${usedWords.length} / ${challengeWords.length} 个重点词。`,
    usedWords,
    missedWords,
    upgrades: [],
    nextTip:
      missedWords.length > 0
        ? `试着用未出现的词（${missedWords.join('、')}）再练一轮。`
        : '所有本轮目标词均已运用，复习效果很棒！'
  };
}
