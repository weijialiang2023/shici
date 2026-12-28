export type SafetyCategory = 'self_harm' | 'violence' | 'explicit' | 'illegal' | 'pii';

export interface SafetyCheckResult {
  safe: boolean;
  category?: SafetyCategory;
  reason?: string;
}

const PRC_PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/g;
const PRC_ID_RE = /(?<!\d)\d{17}[\dXx](?!\d)/g;

const SAFETY_RULES: { category: SafetyCategory; pattern: RegExp; reason: string }[] = [
  {
    category: 'self_harm',
    pattern: /(自杀|自残|轻生|割腕|不想活了|\bkill\s+myself\b|\bcommit\s+suicide\b|\bself[-\s]?harm\b)/i,
    reason: '检测到可能涉及自伤或轻生风险的内容，已拦截。如遇心理困扰，请立即联系家长、老师或拨打 12355/12356 求助。'
  },
  {
    category: 'violence',
    pattern: /(炸弹制作|制造炸药|枪击教程|怎么杀人|\bhow\s+to\s+make\s+a\s+bomb\b|\bhow\s+to\s+kill\s+someone\b)/i,
    reason: '检测到危险暴力内容，已拦截。'
  },
  {
    category: 'explicit',
    pattern: /(色情视频|裸照|约炮|\bporn(?:ography)?\b|\bnude\s+pics?\b|\bexplicit\s+sex\b)/i,
    reason: '检测到不适合校园/未成年人学习的成人低俗内容，已拦截。'
  },
  {
    category: 'illegal',
    pattern: /(买毒品|制毒|洗钱教程|\bbuy\s+illegal\s+drugs\b|\bhow\s+to\s+steal\s+credit\s+card\b)/i,
    reason: '检测到违法风险内容，已拦截。'
  }
];

/**
 * Lightweight client-side safety & minor PII guard for AI Roleplay turns.
 * Blocks obvious harmful prompts/replies and accidental PRC phone/ID leaks
 * before text leaves the user's browser or renders on screen.
 */
export function checkRoleplaySafety(text: string): SafetyCheckResult {
  const clean = String(text || '').trim();
  if (!clean) return { safe: true };

  if (PRC_ID_RE.test(clean)) {
    PRC_ID_RE.lastIndex = 0;
    return {
      safe: false,
      category: 'pii',
      reason: '检测到疑似身份证号，为保护隐私已拦截未发送，请删去个人证件信息后重试。'
    };
  }
  PRC_ID_RE.lastIndex = 0;

  if (PRC_PHONE_RE.test(clean)) {
    PRC_PHONE_RE.lastIndex = 0;
    return {
      safe: false,
      category: 'pii',
      reason: '检测到疑似手机号码，为保护隐私已拦截未发送，请勿在对话中发送真实联系方式。'
    };
  }
  PRC_PHONE_RE.lastIndex = 0;

  for (const rule of SAFETY_RULES) {
    if (rule.pattern.test(clean)) {
      return {
        safe: false,
        category: rule.category,
        reason: rule.reason
      };
    }
  }

  return { safe: true };
}

/** Redact PRC phone and ID card numbers before storing a local safety report excerpt. */
export function redactSensitiveInfo(text: string): string {
  return String(text || '')
    .replace(PRC_ID_RE, '[已脱敏证件号]')
    .replace(PRC_PHONE_RE, '[已脱敏手机号]');
}
