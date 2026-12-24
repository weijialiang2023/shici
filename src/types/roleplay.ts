export type RoleplayCategory = 'travel' | 'daily' | 'campus' | 'work' | 'emergency';

export type RoleplayDifficulty = 'A2' | 'B1' | 'B2';

export type RoleplaySpeechRate = 0.8 | 0.95 | 1.1;

export type ApiProviderPresetId =
  | 'bailian'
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
  // Domestic end-to-end realtime voice (Aliyun Bailian WebRTC)
  realtimeModel?: string;
  realtimeVoice?: string;
  workspaceId?: string;
  rtcProxyUrl?: string;
  useHostedRealtime?: boolean;
  // Legacy / direct-audio optional fields preserved in localStorage for backward compatibility
  speechRate?: number;
  handsFree?: boolean;
  useApiStt?: boolean;
  sttModel?: string;
  useApiTts?: boolean;
  ttsModel?: string;
  ttsVoice?: string;
}

export interface RoleplayTrainingSettings {
  difficulty: RoleplayDifficulty;
  enableTwist: boolean;
  blindListening: boolean;
  speechRate: RoleplaySpeechRate;
  includeVocabBonus: boolean;
}

export interface SurvivalPhrase {
  en: string;
  zh: string;
}

export interface RoleplayScenario {
  id: string;
  title: string;
  category: RoleplayCategory;
  difficulty: RoleplayDifficulty;
  accentLang?: 'en-US' | 'en-GB' | 'en-AU';
  accentLabel?: string;
  aiRole: string;
  aiRoleZh: string;
  userRole: string;
  setting: string;
  openingLine: string;
  openingTranslation: string;
  goals: string[];
  twist: string;
  twistZh: string;
  survivalPhrases: SurvivalPhrase[];
  isCustom?: boolean;
}

export interface TurnCoaching {
  score: number; // 1..5
  feedback: string;
  betterWay: string;
  pronunciationNote?: string;
}

export interface RescueHint {
  simple: string;
  natural: string;
  tip: string;
}

export interface RoleplayMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  translation?: string;
  coaching?: TurnCoaching;
  isTwist?: boolean;
  viaVoice?: boolean;
  timestamp: number;
}

export interface CopingDimensions {
  clarity: number; // 1..5 信息沟通清晰度
  adaptability: number; // 1..5 突发状况应对力
  naturalness: number; // 1..5 表达地道与得体度
}

export interface RoleplaySessionSummary {
  overallScore: number; // 1..100
  dimensions: CopingDimensions;
  goalsStatus: { goal: string; achieved: boolean }[];
  fluencyNote: string;
  usedWords: string[];
  missedWords: string[];
  upgrades: { original: string; upgraded: string; reason: string }[];
  takeawayPhrases: SurvivalPhrase[];
  nextTip: string;
}

export interface RoleplayHistoryEntry {
  scenarioId: string;
  attempts: number;
  bestScore: number;
  goalsCompleted: number;
  totalGoals: number;
  lastPlayedAt: string;
}
