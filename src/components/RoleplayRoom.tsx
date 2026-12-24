import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  Check,
  CheckCircle2,
  ChevronDown,
  Ear,
  Eye,
  Flag,
  Gauge,
  Keyboard,
  KeyRound,
  Languages,
  LifeBuoy,
  Loader2,
  Mic,
  Phone,
  PhoneOff,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  Volume2,
  X,
  Zap
} from 'lucide-react';
import type {
  RescueHint,
  RoleplayApiConfig,
  RoleplayMessage,
  RoleplayScenario,
  RoleplaySessionSummary,
  RoleplaySpeechRate,
  RoleplayTrainingSettings
} from '../types/roleplay';
import {
  canUseBailianRealtime,
  isApiConfigReady,
  resolveRtcProxyUrl
} from '../lib/roleplayConfig';
import { UNIVERSAL_REPAIR_PHRASES } from '../lib/roleplayScenarios';
import {
  buildRealtimeVoiceInstructions,
  evaluateRoleplaySession,
  evaluateTurnCoachingAsync,
  findUsedChallengeWords,
  requestRescueHint,
  sendRoleplayAudioTurn,
  sendRoleplayTurn
} from '../lib/roleplayAi';
import { getSupabase } from '../lib/supabase';
import {
  createBailianWebRtcSession,
  isWebRtcRealtimeSupported,
  type RealtimeVoiceSession
} from '../lib/realtimeVoiceSession';
import {
  cancelPrefetchRoleplayLine,
  canUseDirectAudioInput,
  canUseNeuralTts,
  createHandsFreeAudioSession,
  isDirectAudioRecordingSupported,
  prefetchRoleplayLine,
  speakRoleplayLine,
  stopRoleplayVoice,
  unlockRoleplayAudio,
  type CapturedVoiceUtterance,
  type HandsFreeAudioSession
} from '../lib/voiceEngine';

interface RoleplayRoomProps {
  scenario: RoleplayScenario;
  config: RoleplayApiConfig;
  training: RoleplayTrainingSettings;
  challengeWords: string[];
  hasSupabaseSession?: boolean;
  onUpdateTraining: (patch: Partial<RoleplayTrainingSettings>) => void;
  onOpenApiModal: () => void;
  onCompleteSession?: (scenarioId: string, score: number, goalsCompleted: number, totalGoals: number) => void;
  onExitToScenarios: () => void;
  onExitToStudy?: () => void;
}

type VoiceCallPhase =
  | 'idle'
  | 'connecting'
  | 'ai_synthesizing'
  | 'ai_speaking'
  | 'waiting_speech'
  | 'user_speaking'
  | 'ai_thinking';

const RATE_CYCLE: RoleplaySpeechRate[] = [0.8, 0.95, 1.1];

function createOpeningMessage(scenario: RoleplayScenario): RoleplayMessage {
  return {
    id: `init_${Date.now()}`,
    role: 'assistant',
    content: scenario.openingLine,
    translation: scenario.openingTranslation,
    timestamp: Date.now()
  };
}

export function RoleplayRoom({
  scenario,
  config,
  training,
  challengeWords,
  hasSupabaseSession = false,
  onUpdateTraining,
  onOpenApiModal,
  onCompleteSession,
  onExitToScenarios,
  onExitToStudy
}: RoleplayRoomProps) {
  // Do NOT pre-populate scenario.openingLine before the call starts (prevents pre-call spoiler!)
  const [messages, setMessages] = useState<RoleplayMessage[]>([]);
  const [streamingAssistant, setStreamingAssistant] = useState<{ id: string; text: string } | null>(null);
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');
  const [callActive, setCallActive] = useState(false);
  const [callPhase, setCallPhase] = useState<VoiceCallPhase>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [voiceEngineUsed, setVoiceEngineUsed] = useState<'realtime' | 'neural' | 'browser' | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [quietNotice, setQuietNotice] = useState<string | null>(null);

  const [draftInput, setDraftInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [showTranslations, setShowTranslations] = useState(false);
  const [showGoals, setShowGoals] = useState(true);
  const [showPhraseDrawer, setShowPhraseDrawer] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [completedGoals, setCompletedGoals] = useState<number[]>([]);
  const [twistTriggered, setTwistTriggered] = useState(false);
  const [rescueLoading, setRescueLoading] = useState(false);
  const [rescueHint, setRescueHint] = useState<RescueHint | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<RoleplaySessionSummary | null>(null);

  const handsFreeRef = useRef<HandsFreeAudioSession | null>(null);
  const realtimeRef = useRef<RealtimeVoiceSession | null>(null);
  const callActiveRef = useRef(false);
  const connectingRef = useRef(false);
  const callGenerationRef = useRef(0);
  const turnAbortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef(messages);
  const twistRef = useRef(twistTriggered);
  const thinkingRef = useRef(thinking);
  const autoResumeTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastRealtimeUserMsgIdRef = useRef<string | null>(null);
  const lastRealtimeUserTextRef = useRef<string>('');
  const realtimeOpeningDoneRef = useRef(false);
  const handleCapturedAudioRef = useRef<(u: CapturedVoiceUtterance) => void>(() => {});

  messagesRef.current = messages;
  twistRef.current = twistTriggered;
  thinkingRef.current = thinking;
  callActiveRef.current = callActive;

  const apiReady = isApiConfigReady(config, hasSupabaseSession);
  const bailianRealtimeReady =
    isWebRtcRealtimeSupported() && canUseBailianRealtime(config, hasSupabaseSession);
  const neuralTtsEnabled = canUseNeuralTts(config);
  const directAudioSupported = isDirectAudioRecordingSupported() && canUseDirectAudioInput(config);
  const anyVoiceCallSupported = bailianRealtimeReady || directAudioSupported;
  const accentLang = scenario.accentLang ?? 'en-US';
  const userTurns = useMemo(() => messages.filter((m) => m.role === 'user').length, [messages]);
  const hasConversationStarted = messages.length > 0 || Boolean(streamingAssistant);
  const usedWords = useMemo(
    () => findUsedChallengeWords(messages, challengeWords),
    [challengeWords, messages]
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingAssistant?.text, thinking, rescueHint]);

  // Quietly pre-synthesize the opening line while user scans scenario goals (zero wait on tap!)
  useEffect(() => {
    if (apiReady && neuralTtsEnabled && !bailianRealtimeReady) {
      prefetchRoleplayLine(scenario.openingLine, {
        config,
        scenarioId: scenario.id,
        lang: accentLang
      });
    }
    return () => {
      cancelPrefetchRoleplayLine();
    };
  }, [accentLang, apiReady, bailianRealtimeReady, config, neuralTtsEnabled, scenario.id, scenario.openingLine]);

  const clearAutoResumeTimer = useCallback(() => {
    if (autoResumeTimerRef.current !== null) {
      window.clearTimeout(autoResumeTimerRef.current);
      autoResumeTimerRef.current = null;
    }
  }, []);

  const abortPendingTurn = useCallback(() => {
    if (turnAbortRef.current) {
      turnAbortRef.current.abort();
      turnAbortRef.current = null;
    }
  }, []);

  const scheduleAutoListen = useCallback(
    (delayMs = 380) => {
      clearAutoResumeTimer();
      const gen = callGenerationRef.current;
      autoResumeTimerRef.current = window.setTimeout(() => {
        autoResumeTimerRef.current = null;
        if (
          gen === callGenerationRef.current &&
          callActiveRef.current &&
          handsFreeRef.current &&
          !thinkingRef.current
        ) {
          handsFreeRef.current.startListening();
        }
      }, delayMs);
    },
    [clearAutoResumeTimer]
  );

  const ensureOpeningMessageInserted = useCallback(() => {
    if (messagesRef.current.length === 0) {
      const opening = createOpeningMessage(scenario);
      messagesRef.current = [opening];
      setMessages([opening]);
    }
  }, [scenario]);

  const speakLine = useCallback(
    async (
      text: string,
      autoListenAfter = false,
      extra?: { onActuallyStarted?: () => void }
    ) => {
      const gen = callGenerationRef.current;
      clearAutoResumeTimer();
      handsFreeRef.current?.pauseListening();

      const engine = await speakRoleplayLine(text, {
        rate: training.speechRate,
        lang: accentLang,
        config,
        scenarioId: scenario.id,
        onSynthesizing: () => {
          if (gen === callGenerationRef.current && callActiveRef.current) {
            setCallPhase('ai_synthesizing');
          }
        },
        onStart: () => {
          if (gen !== callGenerationRef.current) return;
          extra?.onActuallyStarted?.();
          if (callActiveRef.current) setCallPhase('ai_speaking');
        },
        onFallback: (reason) => {
          if (gen !== callGenerationRef.current) return;
          setFallbackNotice(`神经语音暂不可用（${reason}），本句已切换为本机语音。`);
        }
      });

      if (gen !== callGenerationRef.current) return;

      if (engine === 'neural') {
        setVoiceEngineUsed('neural');
        setFallbackNotice(null);
      } else if (engine === 'browser') {
        setVoiceEngineUsed('browser');
      }

      if (engine !== 'cancelled' && autoListenAfter && callActiveRef.current) {
        // Browser speechSynthesis bypasses browser AEC on speakers, so use a wider echo guard window
        const echoGuardMs = engine === 'browser' ? 550 : 380;
        scheduleAutoListen(echoGuardMs);
      } else if (engine !== 'cancelled' && !callActiveRef.current) {
        setCallPhase('idle');
      }
    },
    [accentLang, clearAutoResumeTimer, config, scenario.id, scheduleAutoListen, training.speechRate]
  );

  // Clean up mic, WebRTC, timers, prefetch & audio on unmount
  useEffect(() => {
    return () => {
      callGenerationRef.current += 1;
      clearAutoResumeTimer();
      abortPendingTurn();
      cancelPrefetchRoleplayLine();
      callActiveRef.current = false;
      connectingRef.current = false;
      handsFreeRef.current?.destroy();
      handsFreeRef.current = null;
      realtimeRef.current?.destroy();
      realtimeRef.current = null;
      stopRoleplayVoice();
    };
  }, [abortPendingTurn, clearAutoResumeTimer]);

  function cycleRate() {
    const idx = RATE_CYCLE.indexOf(training.speechRate);
    const next = RATE_CYCLE[(idx + 1) % RATE_CYCLE.length];
    onUpdateTraining({ speechRate: next });
    // Live-update speaking pace instructions during an active WebRTC call
    if (realtimeRef.current) {
      realtimeRef.current.updateInstructions(
        buildRealtimeVoiceInstructions(scenario, {
          difficulty: training.difficulty,
          enableTwist: training.enableTwist,
          twistActive: twistRef.current,
          challengeWords,
          speechRate: next
        })
      );
    }
  }

  const endVoiceCall = useCallback(() => {
    callGenerationRef.current += 1;
    clearAutoResumeTimer();
    abortPendingTurn();
    connectingRef.current = false;
    callActiveRef.current = false;
    setCallActive(false);
    setCallPhase('idle');
    setThinking(false);
    thinkingRef.current = false;
    setMicLevel(0);
    setStreamingAssistant(null);
    handsFreeRef.current?.destroy();
    handsFreeRef.current = null;
    realtimeRef.current?.destroy();
    realtimeRef.current = null;
    stopRoleplayVoice();
  }, [abortPendingTurn, clearAutoResumeTimer]);

  const handleCapturedAudio = useCallback(
    async (utterance: CapturedVoiceUtterance) => {
      if (thinkingRef.current || !callActiveRef.current) return;
      if (!apiReady) {
        endVoiceCall();
        setErrorMsg('请先配置有效的 API Key 后再开启真人语音通话。');
        onOpenApiModal();
        return;
      }

      const gen = callGenerationRef.current;
      abortPendingTurn();
      const controller = new AbortController();
      turnAbortRef.current = controller;

      setErrorMsg(null);
      setQuietNotice(null);
      setRescueHint(null);
      setThinking(true);
      thinkingRef.current = true;
      setCallPhase('ai_thinking');

      const snapshotHistory = [...messagesRef.current];

      try {
        const res = await sendRoleplayAudioTurn({
          config,
          scenario,
          history: snapshotHistory,
          utterance,
          challengeWords,
          difficulty: training.difficulty,
          enableTwist: training.enableTwist,
          twistAlreadyTriggered: twistRef.current,
          signal: controller.signal
        });

        // Guard against hangup / restart while request was in flight
        if (gen !== callGenerationRef.current || controller.signal.aborted) return;

        // Background noise / silence detected by model -> smoothly reopen mic without polluting transcript
        if (res.noSpeech || !res.reply) {
          setQuietNotice('刚才没听到清晰声音，请直接继续说');
          setThinking(false);
          thinkingRef.current = false;
          if (callActiveRef.current) scheduleAutoListen(260);
          return;
        }

        const firedTwist = Boolean(res.twistTriggered && !twistRef.current);
        if (firedTwist) {
          twistRef.current = true;
          setTwistTriggered(true);
        }

        if (res.goalsAchieved && res.goalsAchieved.length > 0) {
          setCompletedGoals((prev) =>
            Array.from(new Set([...prev, ...res.goalsAchieved!])).sort((a, b) => a - b)
          );
        }

        const nowTs = Date.now();
        const userMsg: RoleplayMessage = {
          id: `u_${nowTs}`,
          role: 'user',
          content: res.userTranscript || '（语音回复）',
          coaching: res.coaching,
          viaVoice: true,
          timestamp: nowTs
        };
        const aiMsg: RoleplayMessage = {
          id: `a_${nowTs + 1}`,
          role: 'assistant',
          content: res.reply,
          translation: res.translation,
          isTwist: firedTwist,
          timestamp: nowTs + 1
        };

        setMessages((prev) => [...prev, userMsg, aiMsg]);
        setThinking(false);
        thinkingRef.current = false;

        // Speak AI reply with human neural voice -> automatically re-open mic when done!
        if (callActiveRef.current && gen === callGenerationRef.current) {
          await speakLine(res.reply, true);
        }
      } catch (err) {
        if (gen !== callGenerationRef.current || (err as Error)?.name === 'AbortError') return;
        setThinking(false);
        thinkingRef.current = false;
        setErrorMsg(err instanceof Error ? err.message : '语音处理失败，请重试。');
        if (callActiveRef.current) {
          scheduleAutoListen(900);
        }
      } finally {
        if (turnAbortRef.current === controller) turnAbortRef.current = null;
      }
    },
    [
      abortPendingTurn,
      apiReady,
      challengeWords,
      config,
      endVoiceCall,
      onOpenApiModal,
      scenario,
      scheduleAutoListen,
      speakLine,
      training.difficulty,
      training.enableTwist
    ]
  );

  handleCapturedAudioRef.current = (u) => {
    void handleCapturedAudio(u);
  };

  const runSidecarCoaching = useCallback(
    (userMsgId: string | null, aiMsgId: string, userText: string, aiReply: string, gen: number) => {
      if (!userText.trim() || !aiReply.trim()) return;
      void evaluateTurnCoachingAsync({
        config,
        scenario,
        history: messagesRef.current,
        userText,
        assistantReply: aiReply
      }).then((sidecar) => {
        if (!sidecar || gen !== callGenerationRef.current) return;
        if (sidecar.goalsAchieved && sidecar.goalsAchieved.length > 0) {
          setCompletedGoals((prev) =>
            Array.from(new Set([...prev, ...sidecar.goalsAchieved!])).sort((a, b) => a - b)
          );
        }
        if (sidecar.twistTriggered && !twistRef.current) {
          twistRef.current = true;
          setTwistTriggered(true);
        }
        setMessages((prev) =>
          prev.map((m) => {
            if (userMsgId && m.id === userMsgId && sidecar.coaching) {
              return { ...m, coaching: sidecar.coaching };
            }
            if (m.id === aiMsgId) {
              return {
                ...m,
                translation: sidecar.translation || m.translation,
                isTwist: m.isTwist || Boolean(sidecar.twistTriggered)
              };
            }
            return m;
          })
        );
      });
    },
    [config, scenario]
  );

  const startVoiceCall = useCallback(async () => {
    if (connectingRef.current || callActiveRef.current) return;

    setErrorMsg(null);
    setQuietNotice(null);
    setFallbackNotice(null);

    if (!apiReady) {
      setErrorMsg('请先点击右上角「API」配置阿里云百炼（国内推荐）或 Gemini 密钥后再开启实时通话。');
      onOpenApiModal();
      return;
    }

    if (!anyVoiceCallSupported) {
      if (config.providerId === 'bailian' && !resolveRtcProxyUrl(config)) {
        setErrorMsg(
          '阿里云百炼 WebRTC 需配置 SDP 握手函数（部署 Supabase Edge Function `roleplay-rtc-session` 或在高级设置填写中转 URL），当前可先改用下方打字模式。'
        );
      } else {
        setErrorMsg('当前配置的接口仅支持文字模式；如需真人语音通话，请切到阿里云百炼（国内推荐）、Gemini 或 OpenAI。');
      }
      return;
    }

    // Unlock persistent HTMLAudioElement synchronously inside the click gesture for iOS / macOS Safari
    unlockRoleplayAudio();

    connectingRef.current = true;
    const gen = callGenerationRef.current + 1;
    callGenerationRef.current = gen;
    setCallPhase('connecting');
    setInputMode('voice');

    try {
      // Path A: Domestic Low-Latency End-to-End WebRTC (Aliyun Bailian Qwen3-Omni-Realtime)
      if (bailianRealtimeReady) {
        realtimeOpeningDoneRef.current = messagesRef.current.length > 0;
        lastRealtimeUserMsgIdRef.current = null;
        lastRealtimeUserTextRef.current = '';

        let supabaseAccessToken: string | null = null;
        if (!config.apiKey.trim() && config.useHostedRealtime) {
          const sb = await getSupabase();
          const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
          supabaseAccessToken = data.session?.access_token ?? null;
        }

        if (gen !== callGenerationRef.current) return;

        const rtSession = await createBailianWebRtcSession({
          config,
          scenario,
          training,
          challengeWords,
          supabaseAccessToken,
          onPhaseChange: (phase) => {
            if (gen !== callGenerationRef.current || !callActiveRef.current) return;
            setCallPhase(phase);
          },
          onLevel: (lvl) => {
            if (gen === callGenerationRef.current) setMicLevel(lvl);
          },
          onUserTranscript: (text) => {
            if (gen !== callGenerationRef.current) return;
            const id = `u_${Date.now()}`;
            const userMsg: RoleplayMessage = {
              id,
              role: 'user',
              content: text,
              viaVoice: true,
              timestamp: Date.now()
            };
            lastRealtimeUserMsgIdRef.current = id;
            lastRealtimeUserTextRef.current = text;
            const nextUserTurns = messagesRef.current.filter((m) => m.role === 'user').length + 1;
            setMessages((prev) => [...prev, userMsg]);

            // Inject mid-conversation Twist smoothly on Turn 2 over DataChannel!
            if (training.enableTwist && scenario.twist && !twistRef.current && nextUserTurns >= 2) {
              twistRef.current = true;
              setTwistTriggered(true);
              realtimeRef.current?.updateInstructions(
                buildRealtimeVoiceInstructions(scenario, {
                  difficulty: training.difficulty,
                  enableTwist: true,
                  twistActive: true,
                  challengeWords,
                  speechRate: training.speechRate
                })
              );
            }
          },
          onAssistantDelta: (responseId, delta) => {
            if (gen !== callGenerationRef.current) return;
            setStreamingAssistant((prev) =>
              prev && prev.id === responseId
                ? { id: responseId, text: prev.text + delta }
                : { id: responseId, text: delta }
            );
          },
          onAssistantDone: (_responseId, fullText) => {
            if (gen !== callGenerationRef.current) return;
            setStreamingAssistant(null);
            const clean = fullText.trim();
            if (!clean) return;
            const isOpening = !realtimeOpeningDoneRef.current && messagesRef.current.length === 0;
            realtimeOpeningDoneRef.current = true;
            const aiId = `a_${Date.now()}`;
            const aiMsg: RoleplayMessage = {
              id: aiId,
              role: 'assistant',
              content: clean,
              translation: isOpening ? scenario.openingTranslation : undefined,
              timestamp: Date.now()
            };
            setMessages((prev) => [...prev, aiMsg]);

            if (!isOpening && lastRealtimeUserTextRef.current) {
              runSidecarCoaching(
                lastRealtimeUserMsgIdRef.current,
                aiId,
                lastRealtimeUserTextRef.current,
                clean,
                gen
              );
              lastRealtimeUserMsgIdRef.current = null;
              lastRealtimeUserTextRef.current = '';
            }
          },
          onError: (msg) => {
            if (gen !== callGenerationRef.current) return;
            setErrorMsg(msg);
            endVoiceCall();
          },
          onDisconnected: () => {
            if (gen !== callGenerationRef.current) return;
            if (callActiveRef.current) {
              setErrorMsg('实时语音连接已断开，可点击重新接通。');
              endVoiceCall();
            }
          }
        });

        if (!rtSession || gen !== callGenerationRef.current) {
          rtSession?.destroy();
          if (gen === callGenerationRef.current) setCallPhase('idle');
          return;
        }

        realtimeRef.current = rtSession;
        callActiveRef.current = true;
        setCallActive(true);
        setVoiceEngineUsed('realtime');
        return;
      }

      // Path B: Direct-Audio Recording + Hardened Neural TTS (Gemini / OpenAI)
      // Start opening TTS prefetch in PARALLEL with getUserMedia so first word plays immediately!
      const lastAssistant = [...messagesRef.current].reverse().find((m) => m.role === 'assistant');
      const lineToSpeak = lastAssistant?.content || scenario.openingLine;
      const isInitialOpening = messagesRef.current.length === 0;

      if (neuralTtsEnabled) {
        prefetchRoleplayLine(lineToSpeak, {
          config,
          scenarioId: scenario.id,
          lang: accentLang
        });
      }

      const session = await createHandsFreeAudioSession({
        onListeningState: (st) => {
          if (gen !== callGenerationRef.current || !callActiveRef.current) return;
          if (st === 'waiting_speech') setCallPhase('waiting_speech');
          else if (st === 'speaking') setCallPhase('user_speaking');
        },
        onLevel: (lvl) => {
          if (gen === callGenerationRef.current) setMicLevel(lvl);
        },
        onUtterance: (u) => {
          if (gen === callGenerationRef.current) {
            handleCapturedAudioRef.current(u);
          }
        },
        onEmptyCapture: () => {
          if (gen !== callGenerationRef.current || !callActiveRef.current || thinkingRef.current) return;
          setQuietNotice('刚才没听到清晰声音，请直接继续说');
          scheduleAutoListen(260);
        },
        onError: (msg) => {
          if (gen !== callGenerationRef.current) return;
          setErrorMsg(msg);
          endVoiceCall();
        }
      });

      if (!session || gen !== callGenerationRef.current) {
        session?.destroy();
        if (gen === callGenerationRef.current) setCallPhase('idle');
        return;
      }

      handsFreeRef.current = session;
      callActiveRef.current = true;
      setCallActive(true);

      // Reveal opening line synchronized with audio playback start (zero pre-call spoiler!)
      await speakLine(lineToSpeak, true, {
        onActuallyStarted: isInitialOpening ? ensureOpeningMessageInserted : undefined
      });
      if (isInitialOpening && gen === callGenerationRef.current && messagesRef.current.length === 0) {
        ensureOpeningMessageInserted();
      }
    } finally {
      connectingRef.current = false;
    }
  }, [
    accentLang,
    anyVoiceCallSupported,
    apiReady,
    bailianRealtimeReady,
    challengeWords,
    config,
    endVoiceCall,
    ensureOpeningMessageInserted,
    neuralTtsEnabled,
    onOpenApiModal,
    runSidecarCoaching,
    scenario,
    scheduleAutoListen,
    speakLine,
    training
  ]);

  const handleBargeIn = useCallback(() => {
    if (realtimeRef.current) {
      realtimeRef.current.interrupt();
      return;
    }
    clearAutoResumeTimer();
    stopRoleplayVoice();
    if (callActiveRef.current && handsFreeRef.current && !thinkingRef.current) {
      handsFreeRef.current.startListening();
    }
  }, [clearAutoResumeTimer]);

  const switchToTextMode = useCallback(() => {
    endVoiceCall();
    ensureOpeningMessageInserted();
    setInputMode('text');
  }, [endVoiceCall, ensureOpeningMessageInserted]);

  const sendText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || thinkingRef.current) return;
      if (!apiReady) {
        setErrorMsg('请先点击右上角「API」配置密钥（或让智能体一键配置）后再开始实战对话。');
        onOpenApiModal();
        return;
      }

      // If in an active WebRTC realtime call, send quick-action text directly through DataChannel!
      if (realtimeRef.current && callActiveRef.current) {
        setErrorMsg(null);
        setRescueHint(null);
        const id = `u_${Date.now()}`;
        lastRealtimeUserMsgIdRef.current = id;
        lastRealtimeUserTextRef.current = text;
        setMessages((prev) => [
          ...prev,
          { id, role: 'user', content: text, timestamp: Date.now() }
        ]);
        realtimeRef.current.sendUserText(text);
        return;
      }

      ensureOpeningMessageInserted();
      clearAutoResumeTimer();
      handsFreeRef.current?.pauseListening();
      stopRoleplayVoice();
      abortPendingTurn();

      const gen = callGenerationRef.current;
      const controller = new AbortController();
      turnAbortRef.current = controller;

      setErrorMsg(null);
      setQuietNotice(null);
      setRescueHint(null);
      setDraftInput('');

      const userMsg: RoleplayMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: Date.now()
      };
      const snapshotHistory = [...messagesRef.current];
      setMessages((prev) => [...prev, userMsg]);
      setThinking(true);
      thinkingRef.current = true;
      if (callActiveRef.current) setCallPhase('ai_thinking');

      try {
        const res = await sendRoleplayTurn({
          config,
          scenario,
          history: snapshotHistory,
          userText: text,
          challengeWords,
          difficulty: training.difficulty,
          enableTwist: training.enableTwist,
          twistAlreadyTriggered: twistRef.current,
          signal: controller.signal
        });

        if (gen !== callGenerationRef.current || controller.signal.aborted) return;

        const firedTwist = Boolean(res.twistTriggered && !twistRef.current);
        if (firedTwist) {
          twistRef.current = true;
          setTwistTriggered(true);
        }

        if (res.goalsAchieved && res.goalsAchieved.length > 0) {
          setCompletedGoals((prev) =>
            Array.from(new Set([...prev, ...res.goalsAchieved!])).sort((a, b) => a - b)
          );
        }

        const aiMsg: RoleplayMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          translation: res.translation,
          isTwist: firedTwist,
          timestamp: Date.now()
        };

        setMessages((prev) =>
          prev
            .map((m) => (m.id === userMsg.id && res.coaching ? { ...m, coaching: res.coaching } : m))
            .concat(aiMsg)
        );
        setThinking(false);
        thinkingRef.current = false;

        if (config.autoSpeak || callActiveRef.current) {
          await speakLine(res.reply, callActiveRef.current);
        }
      } catch (err) {
        if (gen !== callGenerationRef.current || (err as Error)?.name === 'AbortError') return;
        setThinking(false);
        thinkingRef.current = false;
        setErrorMsg(err instanceof Error ? err.message : '发送失败，请重试。');
        if (callActiveRef.current) scheduleAutoListen(800);
      } finally {
        if (turnAbortRef.current === controller) turnAbortRef.current = null;
      }
    },
    [
      abortPendingTurn,
      apiReady,
      challengeWords,
      clearAutoResumeTimer,
      config,
      ensureOpeningMessageInserted,
      onOpenApiModal,
      scenario,
      scheduleAutoListen,
      speakLine,
      training.difficulty,
      training.enableTwist
    ]
  );

  async function handleRequestRescue() {
    if (rescueLoading || !hasConversationStarted) return;
    if (!apiReady || !config.apiKey.trim()) {
      setShowPhraseDrawer(true);
      return;
    }
    setRescueLoading(true);
    setErrorMsg(null);
    try {
      const remainingGoals = scenario.goals.filter((_, i) => !completedGoals.includes(i));
      const hint = await requestRescueHint({
        config,
        scenario,
        history: messages,
        remainingGoals
      });
      setRescueHint(hint);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '暂时无法获取卡壳提示，可打开「急救句」参考。');
    } finally {
      setRescueLoading(false);
    }
  }

  async function handleFinishAndEvaluate() {
    if (userTurns === 0 || reviewing) return;
    endVoiceCall();
    setReviewing(true);
    setErrorMsg(null);
    try {
      const res = await evaluateRoleplaySession({
        config,
        scenario,
        messages,
        challengeWords,
        completedGoalIndices: completedGoals
      });
      setSummary(res);
      onCompleteSession?.(
        scenario.id,
        res.overallScore,
        res.goalsStatus.filter((g) => g.achieved).length,
        res.goalsStatus.length
      );
    } catch (err) {
      const missed = challengeWords.filter((w) => !usedWords.includes(w));
      const goalsStatus = scenario.goals.map((goal, idx) => ({
        goal,
        achieved: completedGoals.includes(idx)
      }));
      const fallback: RoleplaySessionSummary = {
        overallScore: 80,
        dimensions: { clarity: 4, adaptability: 4, naturalness: 4 },
        goalsStatus,
        fluencyNote: `完成 ${userTurns} 轮外语实战对话，达成 ${goalsStatus.filter((g) => g.achieved).length}/${goalsStatus.length} 项沟通目标。`,
        usedWords,
        missedWords: missed,
        upgrades: [],
        takeawayPhrases: scenario.survivalPhrases.slice(0, 3),
        nextTip: err instanceof Error ? `未能拉取 AI 详细复盘：${err.message}` : '可再次挑战盲听或 B2 难度。'
      };
      setSummary(fallback);
      onCompleteSession?.(
        scenario.id,
        fallback.overallScore,
        goalsStatus.filter((g) => g.achieved).length,
        goalsStatus.length
      );
    } finally {
      setReviewing(false);
    }
  }

  function handleRestart() {
    endVoiceCall();
    setSummary(null);
    setErrorMsg(null);
    setFallbackNotice(null);
    setQuietNotice(null);
    setRescueHint(null);
    setVoiceEngineUsed(null);
    setCompletedGoals([]);
    setTwistTriggered(false);
    twistRef.current = false;
    realtimeOpeningDoneRef.current = false;
    setRevealedIds({});
    setStreamingAssistant(null);
    // Keep empty in voice mode (no spoiler before starting the new call); show opening only if already in text mode
    setMessages(inputMode === 'text' ? [createOpeningMessage(scenario)] : []);
  }

  // Clicking any inline speaker replay button during an active direct-audio call must resume auto-listening after playback!
  const replayLine = useCallback(
    (text: string) => {
      if (realtimeRef.current && callActiveRef.current) {
        // Avoid overlapping with live WebRTC audio track
        realtimeRef.current.interrupt();
      }
      const resumeMicAfter = Boolean(callActiveRef.current && handsFreeRef.current);
      void speakLine(text, resumeMicAfter);
    },
    [speakLine]
  );

  if (summary) {
    const dimItems = [
      { label: '沟通清晰度', value: summary.dimensions.clarity },
      { label: '突发应对力', value: summary.dimensions.adaptability },
      { label: '表达地道度', value: summary.dimensions.naturalness }
    ];

    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExitToScenarios}
            className="min-h-[44px] text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            ← 换个场景
          </button>
          <span className="text-xs text-[var(--muted)]">{scenario.title}</span>
        </div>

        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
            <div className="min-w-0 flex-1">
              <span className="text-xs font-medium text-[var(--accent)]">外语环境应对复盘</span>
              <h2 className="mt-1 text-xl font-semibold text-[var(--ink)]">{scenario.title}</h2>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">{summary.fluencyNote}</p>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-2.5 text-center">
              <div className="text-2xl font-semibold text-[var(--ink)] tabular-nums">
                {summary.overallScore}
              </div>
              <div className="text-xs text-[var(--muted)]">实战评分</div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            {dimItems.map((d) => (
              <div key={d.label} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                <div className="text-[11px] text-[var(--muted)]">{d.label}</div>
                <div className="mt-1 text-base font-semibold text-[var(--ink)] tabular-nums">
                  {d.value} <span className="text-xs font-normal text-[var(--muted)]">/ 5</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${Math.round((d.value / 5) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {summary.goalsStatus.length > 0 && (
            <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              <div className="text-xs font-medium text-[var(--muted)]">场景沟通目标达成</div>
              <ul className="mt-2.5 space-y-2">
                {summary.goalsStatus.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs">
                    <span
                      className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                        item.achieved
                          ? 'bg-[var(--ok)]/15 text-[var(--ok)]'
                          : 'border border-[var(--line-strong)] text-[var(--muted)]'
                      }`}
                    >
                      {item.achieved ? <Check className="h-3 w-3" /> : idx + 1}
                    </span>
                    <span className={item.achieved ? 'text-[var(--ink)]' : 'text-[var(--muted)]'}>
                      {item.goal}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {summary.upgrades.length > 0 && (
            <div className="mt-5 space-y-2.5">
              <div className="text-xs font-medium text-[var(--muted)]">地道表达升级</div>
              {summary.upgrades.map((u, i) => (
                <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
                  {u.original && <div className="text-xs text-[var(--muted)] line-through">{u.original}</div>}
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--ink)]">{u.upgraded}</span>
                    <button
                      type="button"
                      onClick={() => void speakLine(u.upgraded, false)}
                      aria-label="朗读表达"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {u.reason && <div className="mt-1 text-xs text-[var(--ink-soft)]">{u.reason}</div>}
                </div>
              ))}
            </div>
          )}

          {summary.takeawayPhrases.length > 0 && (
            <div className="mt-5 space-y-2">
              <div className="text-xs font-medium text-[var(--muted)]">本场景必带生存句（点击跟读）</div>
              {summary.takeawayPhrases.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--ink)]">{p.en}</div>
                    {p.zh && <div className="mt-0.5 text-[11px] text-[var(--muted)]">{p.zh}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => void speakLine(p.en, false)}
                    aria-label="朗读生存句"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {challengeWords.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-3 text-xs">
              <span className="text-[var(--muted)]">顺带词汇命中：</span>
              {challengeWords.map((w) => {
                const hit = summary.usedWords.includes(w);
                return (
                  <span
                    key={w}
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      hit ? 'bg-[var(--ok)]/15 text-[var(--ok)]' : 'bg-[var(--surface)] text-[var(--muted)]'
                    }`}
                  >
                    {hit ? '✓ ' : ''}
                    {w}
                  </span>
                );
              })}
            </div>
          )}

          <p className="mt-4 text-xs leading-relaxed text-[var(--ink-soft)]">{summary.nextTip}</p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
            >
              <RotateCcw className="h-4 w-4" />
              再练一次
            </button>
            <button
              type="button"
              onClick={onExitToScenarios}
              className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              切换其他场景
            </button>
            {onExitToStudy && (
              <button
                type="button"
                onClick={onExitToStudy}
                className="min-h-[44px] rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm text-[var(--ink-soft)] hover:bg-[var(--raised)]"
              >
                去背词
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // Honest voice engine badge (never claims "真人声线" after falling back to browser TTS!)
  const engineBadge =
    voiceEngineUsed === 'realtime' || (!voiceEngineUsed && bailianRealtimeReady)
      ? { label: '实时真人语音', tone: 'ok' as const }
      : voiceEngineUsed === 'browser'
        ? { label: '本机语音（降级）', tone: 'warn' as const }
        : voiceEngineUsed === 'neural' || (!voiceEngineUsed && neuralTtsEnabled)
          ? { label: '真人声线', tone: 'accent' as const }
          : null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 pb-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            endVoiceCall();
            onExitToScenarios();
          }}
          className="min-h-[44px] text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          ← 场景列表
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={training.blindListening}
            onClick={() => onUpdateTraining({ blindListening: !training.blindListening })}
            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium ${
              training.blindListening
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
            }`}
          >
            <Ear className="h-3.5 w-3.5" />
            盲听
          </button>

          <button
            type="button"
            aria-pressed={showTranslations}
            onClick={() => setShowTranslations((v) => !v)}
            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-xs ${
              showTranslations
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
            }`}
          >
            <Languages className="h-3.5 w-3.5" />
            译文
          </button>

          <button
            type="button"
            onClick={cycleRate}
            aria-label="切换朗读语速"
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink-soft)] tabular-nums"
          >
            <Gauge className="h-3.5 w-3.5" />
            {training.speechRate}x
          </button>

          <button
            type="button"
            onClick={onOpenApiModal}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink-soft)]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            API
          </button>
        </div>
      </div>

      {/* Live Mission Checklist */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
        <button
          type="button"
          onClick={() => setShowGoals((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
              <Target className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              沟通目标 {completedGoals.length}/{scenario.goals.length}
            </span>
            <span className="rounded-md bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--muted)]">
              {training.difficulty}
            </span>
            {training.enableTwist && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                  twistTriggered
                    ? 'bg-[var(--amber)]/15 text-[var(--amber)]'
                    : 'bg-[var(--bg)] text-[var(--muted)]'
                }`}
              >
                <Zap className="h-3 w-3" />
                {twistTriggered ? '突发状况已触发' : '含突发挑战'}
              </span>
            )}
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${showGoals ? 'rotate-180' : ''}`}
          />
        </button>

        {showGoals && (
          <div className="mt-2.5 space-y-1.5 border-t border-[var(--line)] pt-2.5">
            {scenario.goals.map((goal, idx) => {
              const done = completedGoals.includes(idx);
              return (
                <div key={idx} className="flex items-start gap-2 text-xs">
                  <span
                    className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                      done
                        ? 'bg-[var(--ok)]/15 text-[var(--ok)]'
                        : 'border border-[var(--line-strong)] text-[var(--muted)]'
                    }`}
                  >
                    {done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
                  </span>
                  <span className={done ? 'text-[var(--muted)] line-through' : 'text-[var(--ink-soft)]'}>
                    {goal}
                  </span>
                </div>
              );
            })}

            {challengeWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 text-[11px]">
                <span className="text-[var(--muted)]">顺带词：</span>
                {challengeWords.map((w) => {
                  const hit = usedWords.includes(w);
                  return (
                    <span
                      key={w}
                      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium ${
                        hit ? 'bg-[var(--ok)]/15 text-[var(--ok)]' : 'bg-[var(--raised)] text-[var(--ink-soft)]'
                      }`}
                    >
                      {hit && <CheckCircle2 className="h-3 w-3" />}
                      {w}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-3.5 py-2.5 text-xs text-[var(--warn)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="关闭提示"
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {fallbackNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-3.5 py-2.5 text-xs text-[var(--amber)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">
            <span>{fallbackNotice}</span>
            <button
              type="button"
              onClick={onOpenApiModal}
              className="ml-2 font-medium underline hover:opacity-80"
            >
              切换国内实时语音
            </button>
          </div>
          <button
            type="button"
            onClick={() => setFallbackNotice(null)}
            aria-label="关闭降级提示"
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Dialogue Stream + Hands-Free Voice Console */}
      <div className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-2.5 text-xs text-[var(--muted)]">
          <span className="truncate">
            {scenario.title} · 对方：{scenario.aiRoleZh}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {engineBadge && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  engineBadge.tone === 'ok'
                    ? 'bg-[var(--ok)]/15 text-[var(--ok)]'
                    : engineBadge.tone === 'warn'
                      ? 'bg-[var(--amber)]/15 text-[var(--amber)]'
                      : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                }`}
              >
                {engineBadge.tone === 'ok' ? (
                  <Radio className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                )}
                {engineBadge.label}
              </span>
            )}
            {scenario.accentLabel && (
              <span className="rounded-md bg-[var(--bg)] px-2 py-0.5 text-[11px]">
                {scenario.accentLabel}
              </span>
            )}
          </div>
        </div>

        <div className="max-h-[42vh] space-y-3 overflow-y-auto pr-1">
          {!hasConversationStarted ? (
            <div className="rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--bg)] px-4 py-6 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                <Phone className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-medium text-[var(--ink)]">
                {scenario.aiRoleZh}已就位，准备开始对话
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                {scenario.setting}
              </p>
              <p className="mt-2 text-[11px] text-[var(--accent)]">
                点击下方「开始真人语音通话」后，对方将率先开口向你打招呼（接通前不提前剧透台词）
              </p>
            </div>
          ) : (
            <>
              {messages.map((m) => {
                const isHiddenByBlind =
                  m.role === 'assistant' && training.blindListening && !revealedIds[m.id];
                return (
                  <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[var(--cta-bg)] text-[var(--cta-ink)]'
                          : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                      }`}
                    >
                      {m.isTwist && (
                        <div className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-[var(--amber)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--amber)]">
                          <Zap className="h-3 w-3" />
                          突发状况
                        </div>
                      )}

                      {isHiddenByBlind ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => replayLine(m.content)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)]"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            再听一遍原声
                          </button>
                          <button
                            type="button"
                            onClick={() => setRevealedIds((prev) => ({ ...prev, [m.id]: true }))}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            查看原文
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2">
                          <span className="flex-1">{m.content}</span>
                          {m.role === 'assistant' && (
                            <button
                              type="button"
                              onClick={() => replayLine(m.content)}
                              aria-label="朗读"
                              className="mt-0.5 shrink-0 text-[var(--muted)] hover:text-[var(--ink)]"
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      )}

                      {m.role === 'assistant' && showTranslations && m.translation && !isHiddenByBlind && (
                        <p className="mt-1.5 border-t border-[var(--line)] pt-1.5 text-xs text-[var(--ink-soft)]">
                          {m.translation}
                        </p>
                      )}
                    </div>

                    {m.role === 'user' && m.coaching && (m.coaching.feedback || m.coaching.pronunciationNote) && (
                      <div className="mt-1 max-w-[90%] space-y-0.5 px-1 text-[11px] text-[var(--muted)]">
                        {m.coaching.pronunciationNote && (
                          <div className="text-[var(--accent)]">语音语调：{m.coaching.pronunciationNote}</div>
                        )}
                        {m.coaching.feedback && <div>{m.coaching.feedback}</div>}
                        {m.coaching.betterWay && (
                          <div className="flex items-center gap-1.5 text-[var(--ink-soft)]">
                            <span>地道参考：{m.coaching.betterWay}</span>
                            <button
                              type="button"
                              onClick={() => replayLine(m.coaching!.betterWay)}
                              aria-label="朗读地道参考"
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--accent)] hover:bg-[var(--raised)]"
                            >
                              <Volume2 className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Live streaming AI caption during WebRTC Realtime speech */}
              {streamingAssistant && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[90%] rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg)] px-4 py-2.5 text-sm leading-relaxed text-[var(--ink)]">
                    {training.blindListening ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)]">
                        <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                        {scenario.aiRoleZh}正在说话（盲听模式隐藏字幕）…
                      </span>
                    ) : (
                      <span>{streamingAssistant.text}</span>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {thinking && (
            <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{scenario.aiRoleZh}正在听你的语音并思考回复…</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* AI Rescue Hint Card */}
        {rescueHint && (
          <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--accent)]">临场救场建议（可直接照着念出来）</span>
              <button
                type="button"
                onClick={() => setRescueHint(null)}
                aria-label="收起提示"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[var(--ink-soft)]">{rescueHint.tip}</p>
            <div className="mt-2 space-y-1.5">
              {[
                { label: '极简救场', text: rescueHint.simple },
                { label: '地道表达', text: rescueHint.natural }
              ].map((opt) => (
                <div
                  key={opt.label}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <span className="mr-1.5 rounded bg-[var(--bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                      {opt.label}
                    </span>
                    <span className="text-[var(--ink)]">{opt.text}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => replayLine(opt.text)}
                      aria-label={`朗读${opt.label}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    {inputMode === 'text' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftInput(opt.text);
                          setRescueHint(null);
                        }}
                        className="min-h-[32px] rounded-lg border border-[var(--line-strong)] px-2 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                      >
                        填入
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Offline Survival Phrases Drawer */}
        {showPhraseDrawer && (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--ink)]">场景生存句 & 听不懂救场</span>
              <button
                type="button"
                onClick={() => setShowPhraseDrawer(false)}
                aria-label="收起急救句"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {[...scenario.survivalPhrases, ...UNIVERSAL_REPAIR_PHRASES.slice(0, 2)].map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--ink)]">{p.en}</div>
                    <div className="text-[11px] text-[var(--muted)]">{p.zh}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => replayLine(p.en)}
                      aria-label="朗读急救句"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    {inputMode === 'text' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftInput(p.en);
                          setShowPhraseDrawer(false);
                        }}
                        className="min-h-[32px] rounded-lg border border-[var(--line-strong)] px-2 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                      >
                        填入
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Real-World Coping Quick Action Bar */}
        <div className="grid grid-cols-3 gap-1.5 border-t border-[var(--line)] pt-2.5">
          <button
            type="button"
            disabled={thinking || !hasConversationStarted}
            onClick={() =>
              void sendText("Sorry, I didn't quite catch that. Could you say it a bit slower?")
            }
            className="inline-flex min-h-[38px] items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)] disabled:opacity-45"
          >
            <Ear className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            请放慢
          </button>

          <button
            type="button"
            disabled={rescueLoading || thinking || !hasConversationStarted}
            onClick={() => void handleRequestRescue()}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 text-xs font-medium text-[var(--accent)] hover:opacity-90 disabled:opacity-45"
          >
            {rescueLoading ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <LifeBuoy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            {rescueLoading ? '思考中…' : '卡壳求助'}
          </button>

          <button
            type="button"
            aria-expanded={showPhraseDrawer}
            onClick={() => setShowPhraseDrawer((v) => !v)}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-2 text-xs ${
              showPhraseDrawer
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            急救句
          </button>
        </div>

        {/* PRIMARY: Automatic Hands-Free Direct-Voice / Realtime WebRTC Call Console */}
        {inputMode === 'voice' ? (
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            {!callActive ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={callPhase === 'connecting'}
                  onClick={() => void startVoiceCall()}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-5 py-3 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] disabled:opacity-60"
                >
                  {callPhase === 'connecting' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      正在接通语音通话…
                    </>
                  ) : (
                    <>
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      {bailianRealtimeReady
                        ? '开始国内低延迟实时通话（支持随时插话）'
                        : '开始真人语音通话（自动接麦）'}
                    </>
                  )}
                </button>
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span>
                    {bailianRealtimeReady
                      ? 'WebRTC 端到端直连阿里云北京节点 · 真人声线 + 硬件消回声 + 随时打断'
                      : directAudioSupported
                        ? '对方说完自动开麦 · 开场白已预加载，支持原声识别与自然停顿提交'
                        : '当前配置为打字模式；如需真人语音通话请在右上角 API 切换阿里云百炼或 Gemini'}
                  </span>
                  <button
                    type="button"
                    onClick={switchToTextMode}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                    改用打字
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Live Voice Call State Strip with Real Audio Amplitude Bars */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
                        callPhase === 'user_speaking'
                          ? 'bg-[var(--ok)] text-white'
                          : callPhase === 'waiting_speech'
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : callPhase === 'ai_speaking'
                              ? 'bg-[var(--amber)]/20 text-[var(--amber)]'
                              : 'bg-[var(--raised)] text-[var(--ink-soft)]'
                      }`}
                    >
                      {(callPhase === 'waiting_speech' || callPhase === 'user_speaking') && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full border-2 border-current opacity-35 transition-transform duration-75"
                          style={{ transform: `scale(${1 + micLevel * 0.45})` }}
                        />
                      )}
                      {callPhase === 'ai_thinking' ||
                      callPhase === 'connecting' ||
                      callPhase === 'ai_synthesizing' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : callPhase === 'ai_speaking' ? (
                        <Volume2 className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--ink)]">
                        {callPhase === 'connecting'
                          ? '正在接通语音通话…'
                          : callPhase === 'ai_synthesizing'
                            ? `${scenario.aiRoleZh} 正在准备语音…`
                            : callPhase === 'ai_speaking'
                              ? `${scenario.aiRoleZh} 正在说话…`
                              : callPhase === 'ai_thinking'
                                ? '正在听你的语音并回复…'
                                : callPhase === 'user_speaking'
                                  ? '正在收听你说话…'
                                  : '麦克风已自动打开 · 请直接说英语'}
                      </div>
                      <div className="text-xs text-[var(--muted)]">
                        {quietNotice ||
                          (callPhase === 'connecting'
                            ? '正在初始化麦克风与低延迟语音通道'
                            : callPhase === 'ai_synthesizing'
                              ? '正在拉取真人语音音频，马上开口'
                              : callPhase === 'ai_speaking'
                                ? realtimeRef.current
                                  ? '全双工实时通话中，可直接开口插话打断'
                                  : '说完会自动为你打开麦克风，也可点下方打断'
                                : callPhase === 'user_speaking'
                                  ? realtimeRef.current
                                    ? '说完自然停顿约 0.8 秒对方立刻回应'
                                    : '说完停顿约 1 秒自动发送，也可点立即发送'
                                  : callPhase === 'ai_thinking'
                                    ? '直接分析你的语音内容、语调与目标达成'
                                    : '无需点击按钮，像真实打电话一样开口即可')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Audio Waveform Meter when Mic is Open */}
                {(callPhase === 'waiting_speech' || callPhase === 'user_speaking') && (
                  <div className="flex h-5 items-center justify-center gap-1" aria-hidden="true">
                    {[0.35, 0.65, 0.9, 1, 0.85, 0.6, 0.4].map((weight, idx) => (
                      <span
                        key={idx}
                        className={`w-1.5 rounded-full transition-all duration-75 ${
                          callPhase === 'user_speaking' ? 'bg-[var(--ok)]' : 'bg-[var(--accent)]/60'
                        }`}
                        style={{
                          height: `${Math.max(4, Math.min(20, Math.round(4 + micLevel * weight * 20)))}px`
                        }}
                      />
                    ))}
                  </div>
                )}

                {/* Call Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(callPhase === 'ai_speaking' || callPhase === 'ai_synthesizing') && (
                      <button
                        type="button"
                        onClick={handleBargeIn}
                        className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent)]"
                      >
                        <Mic className="h-3.5 w-3.5 shrink-0" />
                        打断说话
                      </button>
                    )}
                    {callPhase === 'user_speaking' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (realtimeRef.current) realtimeRef.current.commitTurn();
                          else handsFreeRef.current?.commitNow();
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--ok)] px-3 py-1.5 text-xs font-medium text-white transition-colors"
                      >
                        <Send className="h-3.5 w-3.5 shrink-0" />
                        立即发送
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={switchToTextMode}
                      className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    >
                      <Keyboard className="h-3.5 w-3.5 shrink-0" />
                      打字
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={endVoiceCall}
                    className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 px-3 py-1.5 text-xs font-medium text-[var(--warn)] hover:bg-[var(--warn)]/20"
                  >
                    <PhoneOff className="h-3.5 w-3.5 shrink-0" />
                    暂停通话
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Quiet Text Mode Fallback (when user is in a silent place like library/bus) */
          <div className="space-y-2 pt-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendText(draftInput);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={draftInput}
                onChange={(e) => setDraftInput(e.target.value)}
                placeholder="用英文打字应对当前状况…"
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-sm"
              />

              <button
                type="submit"
                disabled={!draftInput.trim() || thinking}
                aria-label="发送"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--cta-bg)] text-[var(--cta-ink)] disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInputMode('voice')}
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                切回真人语音通话
              </button>
            </div>
          </div>
        )}

        {userTurns >= 1 && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={reviewing}
              onClick={() => void handleFinishAndEvaluate()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2 text-xs font-medium text-[var(--accent)] hover:opacity-90 disabled:opacity-40"
            >
              {reviewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
              {reviewing ? '正在生成实战复盘…' : '结束对话并生成实战复盘'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
