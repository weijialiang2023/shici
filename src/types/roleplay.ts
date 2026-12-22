export type RoleplayCategory =
  | 'travel'
  | 'daily'
  | 'campus'
  | 'work'
  | 'emergency'
  | 'custom';

export type RoleplayDifficulty = 'A2' | 'B1' | 'B2' | 'C1';

export type ApiProviderPresetId =
  | 'openai'
  | 'deepseek'
  | 'siliconflow'
  | 'zhipu'
  | 'moonshot'
  | 'groq'
  | 'gemini'
  | 'openrouter'
  | 'custom';

export interface RoleplayApiConfig {
  providerId: ApiProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
  speechRate: number;
  autoSpeak: boolean;
  handsFree: boolean;
  /** Optional: use OpenAI-compatible /audio/transcriptions instead of browser Web Speech */
  useApiStt: boolean;
  sttModel: string;
  /** Optional: use OpenAI-compatible /audio/speech instead of browser SpeechSynthesis */
  useApiTts: boolean;
  ttsModel: string;
  ttsVoice: string;
}

export interface RoleplayPhrase {
  en: string;
  zh: string;
}

export interface RoleplayScenario {
  id: string;
  title: string;
  category: RoleplayCategory;
  difficulty: RoleplayDifficulty;
  aiRole: string;
  aiRoleZh: string;
  userRole: string;
  setting: string;
  missions: string[];
  openingLine: string;
  openingTranslation: string;
  usefulPhrases: RoleplayPhrase[];
  recommendedVoice: 'female' | 'male';
  isCustom?: boolean;
}

export interface TurnCoaching {
  score: number; // 1..5
  feedback: string;
  betterWay: string;
  grammarFix?: string;
}

export interface RoleplayMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  translation?: string;
  coaching?: TurnCoaching;
  suggestedReplies?: string[];
  timestamp: number;
}

export interface RoleplaySessionSummary {
  overallScore: number; // 1..100
  fluencyNote: string;
  strengths: string[];
  upgrades: { original: string; upgraded: string; reason: string }[];
  nextTip: string;
}

export interface RoleplayHistoryItem {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  difficulty: RoleplayDifficulty;
  turnCount: number;
  completedMissions: number;
  totalMissions: number;
  overallScore?: number;
  updatedAt: number;
}
