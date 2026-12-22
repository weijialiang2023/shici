export type RoleplayCategory = 'travel' | 'daily' | 'campus' | 'work' | 'emergency';

export type ApiProviderPresetId =
  | 'gemini'
  | 'deepseek'
  | 'openai'
  | 'siliconflow'
  | 'zhipu'
  | 'moonshot'
  | 'custom';

export interface RoleplayApiConfig {
  providerId: ApiProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
  autoSpeak: boolean;
  // Legacy optional fields preserved in localStorage for backward compatibility
  speechRate?: number;
  handsFree?: boolean;
  useApiStt?: boolean;
  sttModel?: string;
  useApiTts?: boolean;
  ttsModel?: string;
  ttsVoice?: string;
}

export interface RoleplayScenario {
  id: string;
  title: string;
  category: RoleplayCategory;
  aiRole: string;
  aiRoleZh: string;
  userRole: string;
  setting: string;
  openingLine: string;
  openingTranslation: string;
}

export interface TurnCoaching {
  score: number; // 1..5
  feedback: string;
  betterWay: string;
}

export interface RoleplayMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  translation?: string;
  coaching?: TurnCoaching;
  timestamp: number;
}

export interface RoleplaySessionSummary {
  overallScore: number; // 1..100
  fluencyNote: string;
  usedWords: string[];
  missedWords: string[];
  upgrades: { original: string; upgraded: string; reason: string }[];
  nextTip: string;
}
