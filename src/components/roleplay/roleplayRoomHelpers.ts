import type { RoleplayMessage, RoleplayScenario } from '../../types/roleplay';

export type VoiceCallPhase =
  | 'idle'
  | 'connecting'
  | 'ai_synthesizing'
  | 'ai_speaking'
  | 'waiting_speech'
  | 'user_speaking'
  | 'ai_thinking';

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createOpeningMessage(scenario: RoleplayScenario, now: number = Date.now()): RoleplayMessage {
  return {
    id: `init_${now}`,
    role: 'assistant',
    content: scenario.openingLine,
    translation: scenario.openingTranslation,
    timestamp: now
  };
}

export interface VoiceEngineBadge {
  label: string;
  tone: 'ok' | 'warn' | 'accent';
}

export function resolveVoiceEngineBadge(params: {
  realtimeActive: boolean;
  bailianRealtimeReady: boolean;
  voiceEngineUsed: 'neural' | 'browser' | null;
  neuralTtsEnabled: boolean;
}): VoiceEngineBadge | null {
  const { realtimeActive, bailianRealtimeReady, voiceEngineUsed, neuralTtsEnabled } = params;
  if (realtimeActive) {
    return { label: '国内低延迟实时语音', tone: 'ok' };
  }
  if (bailianRealtimeReady) {
    return { label: '实时语音就绪', tone: 'ok' };
  }
  if (voiceEngineUsed === 'browser') {
    return { label: '本机语音（降级）', tone: 'warn' };
  }
  if (voiceEngineUsed === 'neural' || (!voiceEngineUsed && neuralTtsEnabled)) {
    return { label: 'AI 真人声线', tone: 'accent' };
  }
  return null;
}

export function getVoicePhaseCopy(params: {
  callPhase: VoiceCallPhase;
  aiRoleZh: string;
  realtimeConnected: boolean;
  quietNotice: string | null;
}): { title: string; subtitle: string } {
  const { callPhase, aiRoleZh, realtimeConnected, quietNotice } = params;
  const title =
    callPhase === 'connecting'
      ? '正在接通语音通话…'
      : callPhase === 'ai_synthesizing'
        ? `${aiRoleZh} 正在准备语音…`
        : callPhase === 'ai_speaking'
          ? `${aiRoleZh} 正在说话…`
          : callPhase === 'ai_thinking'
            ? '正在听你的语音并回复…'
            : callPhase === 'user_speaking'
              ? '正在收听你说话…'
              : '麦克风已自动打开 · 请直接说英语';

  const subtitle =
    quietNotice ||
    (callPhase === 'connecting'
      ? '正在初始化麦克风与低延迟语音通道'
      : callPhase === 'ai_synthesizing'
        ? '正在拉取真人语音音频，马上开口'
        : callPhase === 'ai_speaking'
          ? realtimeConnected
            ? '全双工实时通话中，可直接开口插话打断'
            : '说完会自动为你打开麦克风，也可点下方打断'
          : callPhase === 'user_speaking'
            ? realtimeConnected
              ? '说完自然停顿约 0.8 秒对方立刻回应'
              : '说完停顿约 1 秒自动发送，也可点立即发送'
            : callPhase === 'ai_thinking'
              ? '直接分析你的语音内容、语调与目标达成'
              : '无需点击按钮，像真实打电话一样开口即可');

  return { title, subtitle };
}
