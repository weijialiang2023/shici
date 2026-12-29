import { describe, expect, it } from 'vitest';
import {
  createOpeningMessage,
  formatClock,
  getVoicePhaseCopy,
  resolveVoiceEngineBadge
} from '../roleplayRoomHelpers';
import type { RoleplayScenario } from '../../../types/roleplay';

describe('roleplayRoomHelpers', () => {
  it('formatClock clamps negative numbers and formats MM:SS', () => {
    expect(formatClock(-5)).toBe('00:00');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65.9)).toBe('01:05');
    expect(formatClock(300)).toBe('05:00');
  });

  it('createOpeningMessage builds an assistant message from scenario opening fields', () => {
    const scenario = {
      id: 'cafe',
      openingLine: 'Hi! What can I get for you?',
      openingTranslation: '嗨！你想点什么？'
    } as RoleplayScenario;

    const msg = createOpeningMessage(scenario, 1700000000000);
    expect(msg).toEqual({
      id: 'init_1700000000000',
      role: 'assistant',
      content: 'Hi! What can I get for you?',
      translation: '嗨！你想点什么？',
      timestamp: 1700000000000
    });
  });

  it('resolveVoiceEngineBadge picks priority order accurately', () => {
    expect(
      resolveVoiceEngineBadge({
        realtimeActive: true,
        bailianRealtimeReady: true,
        voiceEngineUsed: 'browser',
        neuralTtsEnabled: true
      })
    ).toEqual({ label: '国内低延迟实时语音', tone: 'ok' });

    expect(
      resolveVoiceEngineBadge({
        realtimeActive: false,
        bailianRealtimeReady: true,
        voiceEngineUsed: null,
        neuralTtsEnabled: false
      })
    ).toEqual({ label: '实时语音就绪', tone: 'ok' });

    expect(
      resolveVoiceEngineBadge({
        realtimeActive: false,
        bailianRealtimeReady: false,
        voiceEngineUsed: 'browser',
        neuralTtsEnabled: true
      })
    ).toEqual({ label: '本机语音（降级）', tone: 'warn' });

    expect(
      resolveVoiceEngineBadge({
        realtimeActive: false,
        bailianRealtimeReady: false,
        voiceEngineUsed: null,
        neuralTtsEnabled: true
      })
    ).toEqual({ label: 'AI 真人声线', tone: 'accent' });

    expect(
      resolveVoiceEngineBadge({
        realtimeActive: false,
        bailianRealtimeReady: false,
        voiceEngineUsed: null,
        neuralTtsEnabled: false
      })
    ).toBeNull();
  });

  it('getVoicePhaseCopy prioritizes quietNotice and adapts to realtime mode', () => {
    const notice = getVoicePhaseCopy({
      callPhase: 'waiting_speech',
      aiRoleZh: '店员',
      realtimeConnected: false,
      quietNotice: '未检测到说话'
    });
    expect(notice.subtitle).toBe('未检测到说话');

    const rtSpeaking = getVoicePhaseCopy({
      callPhase: 'ai_speaking',
      aiRoleZh: '店员',
      realtimeConnected: true,
      quietNotice: null
    });
    expect(rtSpeaking.title).toContain('店员');
    expect(rtSpeaking.subtitle).toContain('全双工');
  });
});
