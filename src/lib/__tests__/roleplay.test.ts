import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AGENT_CONFIG_PROMPT,
  buildEndpointUrl,
  canUseBailianRealtime,
  clearRoleplayApiConfig,
  DEFAULT_ROLEPLAY_API_CONFIG,
  getProviderPreset,
  getRoleplayApiStorageScope,
  isApiConfigReady,
  isSecureEndpointUrl,
  loadRoleplayApiConfig,
  maskApiKey,
  normalizeBaseUrl,
  parseAgentConfigSnippet,
  saveRoleplayApiConfig,
  syncRoleplayApiConfigFromCloud
} from '../roleplayConfig';
import {
  BUILTIN_SCENARIOS,
  deleteCustomScenario,
  loadCustomScenarios,
  loadRoleplayHistory,
  loadTrainingSettings,
  pickRandomScenario,
  recordRoleplayCompletion,
  saveCustomScenario,
  saveTrainingSettings
} from '../roleplayScenarios';
import {
  buildDialoguePairs,
  buildLocalFallbackSummary,
  buildRealtimeVoiceInstructions,
  buildRoleplaySystemPrompt,
  evaluateRoleplaySession,
  evaluateTurnPacing,
  extractJsonBlock,
  findUsedChallengeWords,
  formatApiError,
  getScenarioPacing,
  parseAiTurnPayload,
  requestRescueHint,
  sendRoleplayAudioTurn,
  sendRoleplayTurn,
  testApiConnection
} from '../roleplayAi';
import { parseRealtimeServerEvent } from '../realtimeVoiceSession';
import {
  canUseDirectAudioInput,
  canUseNeuralTts,
  encodeFloat32SamplesToWav,
  encodePcm16ToWav,
  mapSpeechError,
  pickBailianScenarioVoice,
  pickScenarioGender,
  pickScenarioVoiceName,
  resolveGeminiNativeBaseUrl,
  splitSpeakableSentences
} from '../voiceEngine';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

describe('slimmed vocab-driven roleplay modules', () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: createMemoryStorage(),
        sessionStorage: createMemoryStorage()
      },
      configurable: true,
      writable: true
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true
    });
    globalThis.fetch = originalFetch;
  });

  it('preserves existing localStorage configs and upgrades legacy Gemini default safely', () => {
    expect(normalizeBaseUrl('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1');
    expect(buildEndpointUrl('https://api.openai.com/v1/', '/chat/completions')).toBe(
      'https://api.openai.com/v1/chat/completions'
    );

    expect(isApiConfigReady({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: '' })).toBe(false);
    expect(isApiConfigReady({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'AIza-test' })).toBe(true);

    // Migrates retired gemini-3.8-flash string while keeping user apiKey
    saveRoleplayApiConfig({
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      providerId: 'gemini',
      model: 'gemini-3.8-flash',
      apiKey: 'AIza-saved-key'
    });
    const loaded = loadRoleplayApiConfig();
    expect(loaded.apiKey).toBe('AIza-saved-key');
    expect(loaded.model).toBe('gemini-3.5-flash-lite');

    // Maps legacy removed preset cleanly to 'custom' without dropping baseUrl or key
    window.localStorage.setItem(
      'shici_roleplay_api_v1',
      JSON.stringify({
        providerId: 'groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk_keep_me',
        model: 'llama-3.3-70b-versatile'
      })
    );
    const legacyGroq = loadRoleplayApiConfig();
    expect(legacyGroq.providerId).toBe('custom');
    expect(legacyGroq.apiKey).toBe('gsk_keep_me');
    expect(legacyGroq.baseUrl).toBe('https://api.groq.com/openai/v1');
  });

  it('tracks target challenge word usage and parses AI turn JSON', () => {
    const scenario = BUILTIN_SCENARIOS[0];
    const prompt = buildRoleplaySystemPrompt(scenario, ['abandon', 'ability']);
    expect(prompt).toContain('abandon, ability');

    const used = findUsedChallengeWords(
      [
        { role: 'assistant', content: 'Please share your plan with abandon or ability.' },
        { role: 'user', content: 'I decided to abandon the old plan and improve my ability.' }
      ],
      ['abandon', 'ability', 'achieve']
    );
    expect(used).toEqual(['abandon', 'ability']);

    const parsed = parseAiTurnPayload(
      '```json\n{"reply":"Great point!","translation":"说得不错！","coaching":{"score":5,"feedback":"用词准确","betterWay":"I chose to drop the plan."}}\n```'
    );
    expect(parsed.reply).toBe('Great point!');
    expect(parsed.coaching?.score).toBe(5);
    expect(extractJsonBlock('bad')).toBeNull();
  });

  it('maps speech and API errors and tests live turn requests', async () => {
    expect(mapSpeechError('not-allowed')).toContain('麦克风权限');
    expect(formatApiError(401)).toContain('API Key');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ reply: 'OK' }) } }]
      })
    } as Response);

    const okRes = await testApiConnection({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'test' });
    expect(okRes.ok).toBe(true);

    const turn = await sendRoleplayTurn({
      config: { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'test' },
      scenario: BUILTIN_SCENARIOS[0],
      history: [],
      userText: 'Hello!',
      challengeWords: ['ability']
    });
    expect(turn.reply).toBe('OK');
  });

  it('enforces HTTPS for remote endpoints, masks keys, and clears stored config', () => {
    expect(isSecureEndpointUrl('https://api.openai.com/v1')).toBe(true);
    expect(isSecureEndpointUrl('http://localhost:11434/v1')).toBe(true);
    expect(isSecureEndpointUrl('http://127.0.0.1:8080/v1')).toBe(true);
    expect(isSecureEndpointUrl('http://[::1]:11434/v1')).toBe(true);
    expect(isSecureEndpointUrl('http://evil.example.com/v1')).toBe(false);
    expect(isSecureEndpointUrl('')).toBe(false);

    expect(
      isApiConfigReady({
        ...DEFAULT_ROLEPLAY_API_CONFIG,
        providerId: 'custom',
        baseUrl: 'http://evil.example.com/v1',
        apiKey: 'sk-secret',
        model: 'gpt-4o-mini'
      })
    ).toBe(false);

    expect(maskApiKey('')).toBe('（本机免密钥）');
    expect(maskApiKey('short')).toBe('sh••••');
    expect(maskApiKey('AIzaSyTestFakeKey1234567890')).toBe('AIza••••••7890');

    // Default storage scope is 'local' so users don't lose their API key when closing tabs
    expect(getRoleplayApiStorageScope()).toBe('local');

    saveRoleplayApiConfig({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'AIza-session-only' }, 'session');
    expect(getRoleplayApiStorageScope()).toBe('session');
    expect(window.localStorage.getItem('shici_roleplay_api_v1')).toBeNull();
    expect(loadRoleplayApiConfig().apiKey).toBe('AIza-session-only');

    saveRoleplayApiConfig({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'AIza-to-delete' }, 'local');
    expect(getRoleplayApiStorageScope()).toBe('local');
    expect(loadRoleplayApiConfig().apiKey).toBe('AIza-to-delete');
    const cleared = clearRoleplayApiConfig();
    expect(cleared.apiKey).toBe('');
    expect(loadRoleplayApiConfig().apiKey).toBe('');
    expect(window.sessionStorage.getItem('shici_roleplay_api_session_v1')).toBeNull();
  });

  it('parses AI-agent generated JSON, .env, bare keys, and local Ollama safely', () => {
    expect(AGENT_CONFIG_PROMPT).toContain('"providerId":"bailian"');

    // 0. Bailian .env and JSON snippet parsing
    const bailianEnv = parseAgentConfigSnippet('export DASHSCOPE_API_KEY="sk-bailian-1234567890"');
    expect(bailianEnv.ok).toBe(true);
    if (bailianEnv.ok) {
      expect(bailianEnv.config.providerId).toBe('bailian');
      expect(bailianEnv.config.baseUrl).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1');
      expect(bailianEnv.config.model).toBe('qwen-flash');
      expect(bailianEnv.config.realtimeModel).toBe('qwen3-omni-flash-realtime');
    }

    // 1. Fenced JSON inside prose + legacy gemini-3.8-flash upgrade
    const fencedJson = parseAgentConfigSnippet(
      '好的，以下是你的配置：\n```json\n{"provider":"gemini","model":"gemini-3.8-flash","api_key":"AIzaSyRealKey123456789012"}\n```'
    );
    expect(fencedJson.ok).toBe(true);
    if (fencedJson.ok) {
      expect(fencedJson.config.providerId).toBe('gemini');
      expect(fencedJson.config.model).toBe('gemini-3.5-flash-lite');
      expect(fencedJson.config.baseUrl).toBe('https://generativelanguage.googleapis.com/v1beta/openai');
      expect(fencedJson.config.apiKey).toBe('AIzaSyRealKey123456789012');
    }

    // 2. Shell export / .env lines
    const deepseekEnv = parseAgentConfigSnippet('export DEEPSEEK_API_KEY="sk-ds-9988776655"');
    expect(deepseekEnv.ok).toBe(true);
    if (deepseekEnv.ok) {
      expect(deepseekEnv.config.providerId).toBe('deepseek');
      expect(deepseekEnv.config.baseUrl).toBe('https://api.deepseek.com/v1');
      expect(deepseekEnv.config.model).toBe('deepseek-chat');
    }

    // 3. OpenAI-compatible .env pointing to SiliconFlow infers siliconflow
    const sfEnv = parseAgentConfigSnippet(
      'OPENAI_API_KEY=sk-sf-12345678\nOPENAI_BASE_URL=https://api.siliconflow.cn/v1'
    );
    expect(sfEnv.ok).toBe(true);
    if (sfEnv.ok) {
      expect(sfEnv.config.providerId).toBe('siliconflow');
      expect(sfEnv.config.model).toBe('Qwen/Qwen2.5-7B-Instruct');
    }

    // 4. Bare Google AI Studio keys (`AIza...` and newer `AQ....`)
    const bareGemini = parseAgentConfigSnippet('Here is your key: AIzaSyBareTestKey9876543210ABC');
    expect(bareGemini.ok).toBe(true);
    if (bareGemini.ok) {
      expect(bareGemini.config.providerId).toBe('gemini');
      expect(bareGemini.config.apiKey).toBe('AIzaSyBareTestKey9876543210ABC');
      expect(bareGemini.config.useApiTts).toBe(true);
    }

    const bareAqKey = parseAgentConfigSnippet('AQ.TestFakeGoogleKey9876543210ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(bareAqKey.ok).toBe(true);
    if (bareAqKey.ok) {
      expect(bareAqKey.config.providerId).toBe('gemini');
      expect(bareAqKey.config.model).toBe('gemini-3.5-flash-lite');
      expect(bareAqKey.config.apiKey).toBe('AQ.TestFakeGoogleKey9876543210ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    }

    // 5. Local Ollama via OLLAMA_HOST needs no key and appends /v1
    const ollamaEnv = parseAgentConfigSnippet('OLLAMA_HOST=http://localhost:11434\nMODEL=qwen2.5:7b');
    expect(ollamaEnv.ok).toBe(true);
    if (ollamaEnv.ok) {
      expect(ollamaEnv.config.providerId).toBe('custom');
      expect(ollamaEnv.config.baseUrl).toBe('http://localhost:11434/v1');
      expect(ollamaEnv.config.model).toBe('qwen2.5:7b');
      expect(ollamaEnv.config.apiKey).toBe('');
    }

    // 6. Rejects placeholders and remote plaintext HTTP
    const placeholder = parseAgentConfigSnippet(
      '{"providerId":"gemini","baseUrl":"https://generativelanguage.googleapis.com/v1beta/openai","model":"gemini-2.5-flash","apiKey":"填入我的API Key"}'
    );
    expect(placeholder.ok).toBe(false);

    const placeholderBracket = parseAgentConfigSnippet('{"providerId":"openai","apiKey":"<YOUR_API_KEY>"}');
    expect(placeholderBracket.ok).toBe(false);

    const insecureRemote = parseAgentConfigSnippet(
      '{"providerId":"custom","baseUrl":"http://evil.example.com/v1","model":"gpt-4o-mini","apiKey":"sk-real123456"}'
    );
    expect(insecureRemote.ok).toBe(false);
    if (!insecureRemote.ok) {
      expect(insecureRemote.error).toContain('https://');
    }
  });

  it('supports foreign-environment coping prompts, goals, twists, rescue hints, custom scenarios, and history', async () => {
    // 1. All built-in scenarios have goals, twists, and survival phrases
    expect(BUILTIN_SCENARIOS.length).toBeGreaterThanOrEqual(10);
    for (const sc of BUILTIN_SCENARIOS) {
      expect(sc.goals.length).toBeGreaterThanOrEqual(2);
      expect(sc.twist.length).toBeGreaterThan(10);
      expect(sc.survivalPhrases.length).toBeGreaterThanOrEqual(3);
    }

    // 2. Prompt includes difficulty, goals, and triggers twist on turn >= 2
    const customs = BUILTIN_SCENARIOS[0];
    const promptTurn2 = buildRoleplaySystemPrompt(customs, {
      difficulty: 'B2',
      enableTwist: true,
      turnNumber: 2,
      twistAlreadyTriggered: false
    });
    expect(promptTurn2).toContain('CEFR B2');
    expect(promptTurn2).toContain('CRITICAL REAL-WORLD TWIST');
    expect(promptTurn2).toContain('[0]');

    // 3. Turn payload parses goalsAchieved and twistTriggered safely
    const turnPayload = parseAiTurnPayload(
      '{"reply":"Could you show me your return ticket?","translation":"请出示返程机票","goalsAchieved":[0,1,99],"twistTriggered":true,"coaching":{"score":5,"feedback":"表达清楚","betterWay":"I am staying for two weeks."}}',
      3
    );
    expect(turnPayload.goalsAchieved).toEqual([0, 1]);
    expect(turnPayload.twistTriggered).toBe(true);

    // 4. Training settings, custom scenarios, and history persist cleanly
    saveTrainingSettings({
      difficulty: 'B2',
      enableTwist: true,
      blindListening: true,
      speechRate: 1.1,
      includeVocabBonus: false
    });
    const loadedTrain = loadTrainingSettings();
    expect(loadedTrain.blindListening).toBe(true);
    expect(loadedTrain.speechRate).toBe(1.1);

    const created = saveCustomScenario({
      title: '伦敦租房沟通',
      category: 'daily',
      difficulty: 'B2',
      aiRoleZh: '英国房东',
      setting: '现场看房确认水电网和押金退还条款',
      goals: ['确认包水电网', '确认押金退还条件'],
      twistZh: '房东临时要求多付一个月押金'
    });
    expect(loadCustomScenarios()).toHaveLength(1);
    expect(created.goals).toHaveLength(2);
    expect(deleteCustomScenario(created.id)).toHaveLength(0);

    recordRoleplayCompletion(customs.id, 91, 3, 3);
    expect(loadRoleplayHistory()[customs.id]?.bestScore).toBe(91);

    // 5. Rescue hint & 3-dimension evaluation parse cleanly
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  simple: "Sorry, here is my return ticket.",
                  natural: "Sure, let me pull up my return flight confirmation on my phone.",
                  tip: '先冷静说明手机里有确认单，再展示日期。'
                })
              }
            }
          ]
        })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  overallScore: 89,
                  dimensions: { clarity: 5, adaptability: 4, naturalness: 4 },
                  goalsAchieved: [0, 1, 2],
                  fluencyNote: '面对边检追问沉着清晰，全部目标达成。',
                  upgrades: [
                    {
                      original: 'I live in hotel.',
                      upgraded: "I'll be staying at a hotel downtown.",
                      reason: '用将来进行时表达短期入住更地道。'
                    }
                  ],
                  takeawayPhrases: [
                    { en: "Here's my return flight confirmation.", zh: '这是我的返程航班确认单。' }
                  ],
                  nextTip: '下次可以尝试 1.1x 语速盲听模式。'
                })
              }
            }
          ]
        })
      } as Response);

    const hint = await requestRescueHint({
      config: { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'test' },
      scenario: customs,
      history: [],
      remainingGoals: [customs.goals[0]]
    });
    expect(hint.simple).toContain('return ticket');

    const summary = await evaluateRoleplaySession({
      config: { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'test' },
      scenario: customs,
      messages: [
        { id: 'a1', role: 'assistant', content: customs.openingLine, timestamp: 1 },
        { id: 'u1', role: 'user', content: 'I am here for a summer program.', timestamp: 2 }
      ],
      challengeWords: [],
      completedGoalIndices: [0]
    });
    expect(summary.overallScore).toBe(89);
    expect(summary.dimensions.clarity).toBe(5);
    expect(summary.goalsStatus.filter((g) => g.achieved)).toHaveLength(3);
    expect(summary.takeawayPhrases).toHaveLength(1);
  });

  it('encodes WAV audio, selects human persona voices, and handles direct multimodal audio turns with 503 failover', async () => {
    // 1. PCM -> RIFF WAV encoding and 48kHz -> 16kHz downsampling
    const pcm = new Uint8Array([0, 0, 127, 0, 0, 128, 255, 127]);
    const wav = encodePcm16ToWav(pcm, 24000, 1);
    expect(wav.byteLength).toBe(44 + pcm.byteLength);
    expect(String.fromCharCode(wav[0], wav[1], wav[2], wav[3])).toBe('RIFF');
    expect(String.fromCharCode(wav[8], wav[9], wav[10], wav[11])).toBe('WAVE');

    const samples48k = new Float32Array(480); // 10ms at 48kHz -> 160 samples at 16kHz
    samples48k.fill(0.25);
    const downsampledWav = encodeFloat32SamplesToWav(samples48k, 48000, 16000);
    expect(downsampledWav.byteLength).toBe(44 + 160 * 2);

    // 2. Persona voice mapping + capability checks
    expect(pickScenarioVoiceName('airport_customs', 'auto')).toBe('Charon');
    expect(pickScenarioVoiceName('cafe_order', 'auto')).toBe('Aoede');
    expect(pickScenarioVoiceName('airport_customs', 'Leda')).toBe('Leda');

    const geminiPreset = getProviderPreset('gemini');
    const geminiCfg = {
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      providerId: 'gemini' as const,
      baseUrl: geminiPreset.baseUrl,
      model: geminiPreset.defaultModel,
      ttsModel: geminiPreset.defaultTtsModel,
      apiKey: 'AIza-test-voice'
    };
    expect(canUseNeuralTts(geminiCfg)).toBe(true);
    expect(canUseNeuralTts({ ...geminiCfg, useApiTts: false })).toBe(false);
    expect(canUseDirectAudioInput(geminiCfg)).toBe(true);
    expect(
      canUseDirectAudioInput({
        ...DEFAULT_ROLEPLAY_API_CONFIG,
        providerId: 'deepseek',
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'sk-ds'
      })
    ).toBe(false);

    // 3. Direct audio payload parsing (noSpeech + pronunciationNote)
    const silentRes = parseAiTurnPayload('{"noSpeech":true,"userTranscript":"","reply":""}');
    expect(silentRes.noSpeech).toBe(true);
    expect(silentRes.reply).toBe('');

    const spokenRes = parseAiTurnPayload(
      JSON.stringify({
        userTranscript: 'I am here for a summer program.',
        noSpeech: false,
        reply: 'Welcome! How long will you be staying?',
        translation: '欢迎！您打算停留多久？',
        goalsAchieved: [0],
        twistTriggered: false,
        coaching: {
          score: 5,
          feedback: '回答自然清楚',
          pronunciationNote: 'summer 重音准确，句尾语调自然。',
          betterWay: 'I am visiting for a two-week summer camp.'
        }
      }),
      3
    );
    expect(spokenRes.userTranscript).toBe('I am here for a summer program.');
    expect(spokenRes.coaching?.pronunciationNote).toContain('重音准确');

    // 4. sendRoleplayAudioTurn sends inlineData + x-goog-api-key header (NOT query string) and fails over from 503 to gemini-3.1-flash-lite
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        text: async () => '{"error":{"message":"high demand"}}'
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      userTranscript: 'I will stay for two weeks.',
                      noSpeech: false,
                      reply: 'Got it. Where will you be staying?',
                      translation: '明白。您住在哪里？',
                      goalsAchieved: [0, 1],
                      twistTriggered: false,
                      coaching: {
                        score: 5,
                        feedback: '信息明确',
                        pronunciationNote: 'two weeks 连读清晰。',
                        betterWay: "I'll be staying for two weeks."
                      }
                    })
                  }
                ]
              }
            }
          ]
        })
      } as Response);
    globalThis.fetch = fetchMock;

    const audioTurn = await sendRoleplayAudioTurn({
      config: geminiCfg,
      scenario: BUILTIN_SCENARIOS[0],
      history: [],
      utterance: { base64: 'UklGRigAAABXQVZF', mimeType: 'audio/wav', durationMs: 1400 }
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [firstUrl, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [secondUrl] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(firstUrl).toContain('gemini-3.5-flash-lite:generateContent');
    expect(firstUrl).not.toContain('key=');
    expect((firstInit.headers as Record<string, string>)['x-goog-api-key']).toBe('AIza-test-voice');
    expect(secondUrl).toContain('gemini-3.1-flash-lite:generateContent');
    expect(audioTurn.userTranscript).toBe('I will stay for two weeks.');
    expect(audioTurn.coaching?.pronunciationNote).toBe('two weeks 连读清晰。');
    expect(audioTurn.goalsAchieved).toEqual([0, 1]);
  });

  it('fixes Phase 1/2 voice behaviors: custom Gemini baseUrl, sentence chunking, Bailian realtime, and DataChannel events', async () => {
    // 1. Custom reverse-proxy baseUrl for Gemini native endpoints
    expect(resolveGeminiNativeBaseUrl('https://generativelanguage.googleapis.com/v1beta/openai')).toBe(
      'https://generativelanguage.googleapis.com/v1beta'
    );
    expect(resolveGeminiNativeBaseUrl('https://gemini-proxy.example.com/v1beta/openai')).toBe(
      'https://gemini-proxy.example.com/v1beta'
    );
    expect(resolveGeminiNativeBaseUrl('https://gemini-proxy.example.com')).toBe(
      'https://gemini-proxy.example.com/v1beta'
    );

    // 2. Repairs stale Gemini ttsModel on stored OpenAI config
    window.localStorage.setItem(
      'shici_roleplay_api_v1',
      JSON.stringify({
        providerId: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-openai-123',
        model: 'gpt-4o-mini',
        ttsModel: 'gemini-3.8-flash-lite-tts'
      })
    );
    const repairedOpenAi = loadRoleplayApiConfig();
    expect(repairedOpenAi.ttsModel).toBe('tts-1');

    // 3. Sentence pipelining splits long replies cleanly while keeping short lines intact
    expect(splitSpeakableSentences('Hello! How are you?')).toEqual(['Hello! How are you?']);
    const chunks = splitSpeakableSentences(
      'Welcome to Grand Harbor Hotel! How can I help you today—checking in, or is there an issue with your room right now?'
    );
    expect(chunks.length).toBe(2);

    // 4. Scenario voice & gender helpers for Bailian & browser fallback
    expect(pickBailianScenarioVoice('airport_customs', 'auto')).toBe('Ethan');
    expect(pickBailianScenarioVoice('cafe_order', 'auto')).toBe('Cherry');
    expect(pickScenarioGender('airport_customs', 'Charon')).toBe('male');
    expect(pickScenarioGender('cafe_order', 'Aoede')).toBe('female');

    // 5. Bailian WebRTC readiness (BYOK + Hosted Supabase session modes)
    const bailianHosted = {
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      providerId: 'bailian' as const,
      apiKey: '',
      useHostedRealtime: true,
      rtcProxyUrl: 'https://demo.supabase.co/functions/v1/roleplay-rtc-session'
    };
    expect(canUseBailianRealtime(bailianHosted, false)).toBe(false);
    expect(canUseBailianRealtime(bailianHosted, true)).toBe(true);
    expect(canUseBailianRealtime({ ...bailianHosted, apiKey: 'sk-dashscope-live', useHostedRealtime: false }, false)).toBe(
      true
    );

    // 6. Realtime voice prompt omits JSON & supports live twist injection
    const rtPrompt = buildRealtimeVoiceInstructions(BUILTIN_SCENARIOS[0], {
      difficulty: 'B2',
      enableTwist: true,
      twistActive: true
    });
    expect(rtPrompt).toContain('NEVER output JSON');
    expect(rtPrompt).toContain('MID-CONVERSATION TWIST ACTIVE NOW');

    // 7. DataChannel event parser handles speech, transcripts, deltas, and errors
    expect(parseRealtimeServerEvent(JSON.stringify({ type: 'input_audio_buffer.speech_started' }))).toEqual({
      kind: 'user_speech_started'
    });
    expect(
      parseRealtimeServerEvent(
        JSON.stringify({
          type: 'response.audio_transcript.delta',
          response_id: 'r1',
          delta: 'Good afternoon.'
        })
      )
    ).toEqual({
      kind: 'assistant_transcript_delta',
      responseId: 'r1',
      delta: 'Good afternoon.'
    });
    expect(
      parseRealtimeServerEvent(
        JSON.stringify({
          type: 'conversation.item.input_audio_transcription.completed',
          transcript: 'I am here for a summer camp.'
        })
      )
    ).toEqual({
      kind: 'user_transcript',
      text: 'I am here for a summer camp.'
    });
    expect(
      parseRealtimeServerEvent(JSON.stringify({ type: 'error', error: { message: 'quota exceeded' } }))
    ).toEqual({
      kind: 'error',
      message: 'quota exceeded'
    });

    // 8. Cloud API config sync restores saved user API key upon login
    const cloudRow = {
      providerId: 'bailian',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey: 'sk-cloud-restored-key-999',
      model: 'qwen-flash',
      realtimeModel: 'qwen3-omni-flash-realtime',
      autoSpeak: true
    };
    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { config: cloudRow }, error: null })
          })
        })
      })
    } as unknown as Parameters<typeof syncRoleplayApiConfigFromCloud>[0];

    clearRoleplayApiConfig();
    const legacyRes = await syncRoleplayApiConfigFromCloud(fakeSupabase, 'user-123');
    expect(legacyRes.status).toBe('legacy_plaintext');
    expect(legacyRes.config?.apiKey).toBe('sk-cloud-restored-key-999');
    expect(loadRoleplayApiConfig().apiKey).toBe('');
  });

  it('ships 20 balanced 5-minute scenarios with auto-end pacing, voice mappings, and rich contextual reports', async () => {
    // 1. 20 scenarios, 4 per category, all ~5 min (6-7 turns, 300s), with valid Gemini & Bailian persona voices
    expect(BUILTIN_SCENARIOS).toHaveLength(20);
    expect(BUILTIN_SCENARIOS[0].id).toBe('airport_customs');
    const counts: Record<string, number> = {};
    for (const sc of BUILTIN_SCENARIOS) {
      counts[sc.category] = (counts[sc.category] ?? 0) + 1;
      const pacing = getScenarioPacing(sc);
      expect(pacing.targetDurationSec).toBe(300);
      expect(pacing.targetTurns).toBeGreaterThanOrEqual(6);
      expect(pacing.targetTurns).toBeLessThanOrEqual(7);
      expect(sc.goals.length).toBeGreaterThanOrEqual(3);
      expect(sc.twist.length).toBeGreaterThan(10);
      expect(sc.survivalPhrases.length).toBeGreaterThanOrEqual(3);
      expect(pickScenarioVoiceName(sc.id, 'auto')).toBeTruthy();
      expect(pickBailianScenarioVoice(sc.id, 'auto')).toBeTruthy();
    }
    expect(counts).toEqual({
      travel: 4,
      daily: 4,
      campus: 4,
      emergency: 4,
      work: 4
    });

    // 2. Pacing logic avoids premature end and triggers on turn_limit, time_limit, or goals_completed
    expect(
      evaluateTurnPacing({
        turnNumber: 2,
        targetTurns: 6,
        elapsedSec: 45,
        targetDurationSec: 300,
        completedGoalsCount: 3,
        totalGoalsCount: 3,
        enableTwist: true,
        twistAlreadyTriggered: true
      }).mustWrapUpNow
    ).toBe(false);

    expect(
      evaluateTurnPacing({
        turnNumber: 4,
        targetTurns: 6,
        elapsedSec: 120,
        targetDurationSec: 300,
        completedGoalsCount: 3,
        totalGoalsCount: 3,
        enableTwist: true,
        twistAlreadyTriggered: true
      })
    ).toEqual({ isWrappingUp: true, mustWrapUpNow: true, reason: 'goals_completed' });

    expect(
      evaluateTurnPacing({
        turnNumber: 6,
        targetTurns: 6,
        elapsedSec: 180,
        targetDurationSec: 300,
        completedGoalsCount: 1,
        totalGoalsCount: 3,
        enableTwist: true,
        twistAlreadyTriggered: true
      })
    ).toEqual({ isWrappingUp: true, mustWrapUpNow: true, reason: 'turn_limit' });

    expect(
      evaluateTurnPacing({
        turnNumber: 3,
        targetTurns: 7,
        elapsedSec: 280,
        targetDurationSec: 300,
        completedGoalsCount: 1,
        totalGoalsCount: 3,
        enableTwist: true,
        twistAlreadyTriggered: false
      })
    ).toEqual({ isWrappingUp: true, mustWrapUpNow: true, reason: 'time_limit' });

    // 3. Final wrap-up system prompt & conversationEnded parsing
    const scenario = BUILTIN_SCENARIOS[0];
    const finalPrompt = buildRoleplaySystemPrompt(scenario, {
      turnNumber: 7,
      targetTurns: 7,
      elapsedSec: 240,
      targetDurationSec: 300,
      completedGoalsCount: 3,
      enableTwist: true,
      twistAlreadyTriggered: true
    });
    expect(finalPrompt).toContain('FINAL WRAP-UP TURN');
    expect(finalPrompt).toContain('"conversationEnded": true');

    const endTurn = parseAiTurnPayload(
      '{"reply":"Welcome to the US, enjoy your program!","translation":"欢迎来到美国，祝项目顺利！","goalsAchieved":[0,1,2],"conversationEnded":true}'
    );
    expect(endTurn.conversationEnded).toBe(true);

    // 4. buildDialoguePairs & buildLocalFallbackSummary preserve full AI↔User context & closing line
    const sampleMessages = [
      { id: 'a0', role: 'assistant' as const, content: scenario.openingLine, translation: scenario.openingTranslation, timestamp: 1 },
      {
        id: 'u1',
        role: 'user' as const,
        content: 'I come for study two weeks.',
        coaching: { score: 3, feedback: '时态可更自然', betterWay: "I'm here for a two-week program.", pronunciationNote: '注意 weeks 尾音' },
        timestamp: 2
      },
      { id: 'a1', role: 'assistant' as const, content: 'Where will you stay?', translation: '您住在哪里？', isTwist: true, timestamp: 3 },
      { id: 'u2', role: 'user' as const, content: 'Hotel near downtown.', timestamp: 4 },
      { id: 'a2', role: 'assistant' as const, content: 'All set, welcome!', translation: '好了，欢迎入境！', timestamp: 5 }
    ];
    const { pairs, closingAiLine } = buildDialoguePairs(sampleMessages, scenario);
    expect(pairs).toHaveLength(2);
    expect(pairs[0].aiSaid).toBe(scenario.openingLine);
    expect(pairs[0].aiTranslation).toBe(scenario.openingTranslation);
    expect(pairs[1].isTwist).toBe(true);
    expect(closingAiLine?.content).toBe('All set, welcome!');

    const fallback = buildLocalFallbackSummary({
      scenario,
      messages: sampleMessages,
      challengeWords: [],
      completedGoalIndices: [0, 1],
      durationSec: 185,
      endReason: 'turn_limit',
      fallbackError: '超时'
    });
    expect(fallback.aiGenerated).toBe(false);
    expect(fallback.dialogueReview).toHaveLength(2);
    expect(fallback.closingAiLine?.content).toBe('All set, welcome!');
    expect(fallback.improvements?.[0].betterWay).toBe("I'm here for a two-week program.");

    // 5. evaluateRoleplaySession routes Gemini through native generateContent + 503 failover and merges full contextual report
    const geminiPreset = getProviderPreset('gemini');
    const geminiCfg = {
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      providerId: 'gemini' as const,
      baseUrl: geminiPreset.baseUrl,
      model: geminiPreset.defaultModel,
      apiKey: 'AIza-eval-test'
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'busy' } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      overallScore: 84,
                      dimensions: { clarity: 4, adaptability: 5, naturalness: 4, grammar: 3 },
                      goalsAchieved: [0, 1, 2],
                      goalNotes: [{ index: 0, evidence: '第 1 轮说明了两周学习目的' }],
                      twistReview: '面对住宿追问回答简洁有效。',
                      fluencyNote: '整体沟通清晰，建议强化完整句子结构。',
                      strengths: ['第 1 轮直接说清了停留两周'],
                      improvements: [
                        {
                          category: '语法',
                          title: '停留时间表达更自然',
                          original: 'I come for study two weeks.',
                          issue: '缺少介词和复合定语连字符',
                          betterWay: "I'm here for a two-week summer program.",
                          tip: '用 for a + 数量-单位 + 名词结构'
                        }
                      ],
                      turnReviews: [
                        {
                          turnIndex: 1,
                          aiTranslation: '下午好，请出示护照。您来访目的和停留时间是？',
                          userTranslation: '我来学习两周。',
                          score: 3,
                          critique: '意思清楚但语法略简略。',
                          betterWay: "I'm here for a two-week study program."
                        },
                        {
                          turnIndex: 2,
                          aiTranslation: '您住在哪里？',
                          userTranslation: '市中心附近的酒店。',
                          score: 4,
                          critique: '简洁回应，可补全主谓宾。',
                          betterWay: "I'm staying at a hotel near downtown."
                        }
                      ],
                      takeawayPhrases: [{ en: "I'm staying at a hotel downtown.", zh: '我住在市中心酒店。' }],
                      nextTip: '下次尽量用完整句子回答边检提问。'
                    })
                  }
                ]
              }
            }
          ]
        })
      } as Response);
    globalThis.fetch = fetchMock;

    const report = await evaluateRoleplaySession({
      config: geminiCfg,
      scenario,
      messages: sampleMessages,
      challengeWords: [],
      completedGoalIndices: [0],
      durationSec: 185,
      endReason: 'goals_completed'
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [firstUrl, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [secondUrl] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(firstUrl).toContain('gemini-3.5-flash-lite:generateContent');
    expect((firstInit.headers as Record<string, string>)['x-goog-api-key']).toBe('AIza-eval-test');
    expect(secondUrl).toContain('gemini-3.1-flash-lite:generateContent');
    expect(report.aiGenerated).toBe(true);
    expect(report.dimensions.grammar).toBe(3);
    expect(report.endReason).toBe('goals_completed');
    expect(report.improvements).toHaveLength(1);
    expect(report.dialogueReview).toHaveLength(2);
    expect(report.dialogueReview?.[0].aiTranslation).toContain('请出示护照');
    expect(report.dialogueReview?.[1].userTranslation).toBe('市中心附近的酒店。');
    expect(report.closingAiLine?.content).toBe('All set, welcome!');
  });

  it('picks a random scenario smartly: avoids repeating current and prioritizes unpracticed ones', () => {
    const [s0, s1, s2] = BUILTIN_SCENARIOS;
    expect(pickRandomScenario([])).toBeNull();
    expect(pickRandomScenario([s0])).toBe(s0);

    // Excludes current scenario when more than 1 candidate exists
    expect(pickRandomScenario([s0, s1], { excludeId: s0.id, randomFn: () => 0 })).toBe(s1);

    // Prefers unpracticed scenarios over practiced ones
    const history = {
      [s0.id]: { scenarioId: s0.id, attempts: 1, bestScore: 88, goalsCompleted: 3, totalGoals: 3, lastPlayedAt: '2026-12-28T00:00:00.000Z' },
      [s1.id]: { scenarioId: s1.id, attempts: 2, bestScore: 91, goalsCompleted: 3, totalGoals: 3, lastPlayedAt: '2026-12-28T00:00:00.000Z' }
    };
    expect(pickRandomScenario([s0, s1, s2], { excludeId: s0.id, history, randomFn: () => 0 })).toBe(s2);

    // When all remaining candidates are practiced, still picks a non-excluded scenario
    const allHistory = {
      ...history,
      [s2.id]: { scenarioId: s2.id, attempts: 1, bestScore: 80, goalsCompleted: 2, totalGoals: 3, lastPlayedAt: '2026-12-28T00:00:00.000Z' }
    };
    expect(pickRandomScenario([s0, s1, s2], { excludeId: s0.id, history: allHistory, randomFn: () => 0.9 })).toBe(s2);
  });
});
