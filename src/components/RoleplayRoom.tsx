import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  Crown,
  Ear,
  Flag,
  LifeBuoy,
  Loader2,
  Radio,
  Sparkles,
  Volume2,
  X
} from 'lucide-react';
import {
  createOpeningMessage,
  resolveVoiceEngineBadge,
  type VoiceCallPhase
} from './roleplay/roleplayRoomHelpers';
import { RoleplayHeader } from './roleplay/RoleplayHeader';
import { RoleplayMissionCard } from './roleplay/RoleplayMissionCard';
import { RoleplayTranscriptList } from './roleplay/RoleplayTranscriptList';
import { RoleplayVoiceConsole } from './roleplay/RoleplayVoiceConsole';
import { RoleplayConsentModal } from './roleplay/RoleplayConsentModal';
import { RoleplaySafetyModal } from './roleplay/RoleplaySafetyModal';
import type {
  RescueHint,
  RoleplayApiConfig,
  RoleplayEndReason,
  RoleplayMessage,
  RoleplayScenario,
  RoleplaySessionSummary,
  RoleplaySpeechRate,
  RoleplayTrainingSettings
} from '../types/roleplay';
import {
  canUseBailianRealtime,
  isApiConfigReady
} from '../lib/roleplayConfig';
import { getGuestQuotaSnapshot, isQuotaExceededError } from '../lib/hostedRoleplayClient';
import { isHostedAiAvailable, type MembershipStatus } from '../lib/membership';
import { UNIVERSAL_REPAIR_PHRASES } from '../lib/roleplayScenarios';
import {
  buildLocalFallbackSummary,
  buildRealtimeVoiceInstructions,
  evaluateRoleplaySession,
  evaluateTurnCoachingAsync,
  evaluateTurnPacing,
  findUsedChallengeWords,
  getScenarioPacing,
  requestRescueHint,
  sendRoleplayAudioTurn,
  sendRoleplayTurn
} from '../lib/roleplayAi';
import { RoleplayReportView } from './RoleplayReportView';
import { getSupabase } from '../lib/supabase';
import {
  canUseThirdPartyVoice,
  loadCompliancePrefs,
  saveCompliancePrefs,
  saveSafetyReport,
  type AgeGroup,
  type SafetyReportReason
} from '../lib/compliance';
import { checkRoleplaySafety, redactSensitiveInfo } from '../lib/contentSafety';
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
  membership: MembershipStatus;
  userEmail: string | null;
  hasSupabaseSession?: boolean;
  onUpdateTraining: (patch: Partial<RoleplayTrainingSettings>) => void;
  onOpenProModal: (reason?: string) => void;
  onOpenAuth: () => void;
  onCompleteSession?: (scenarioId: string, score: number, goalsCompleted: number, totalGoals: number) => void;
  onPickRandomScenario?: () => void;
  onExitToScenarios: () => void;
  onExitToStudy?: () => void;
}

const RATE_CYCLE: RoleplaySpeechRate[] = [0.8, 0.95, 1.1];

export function RoleplayRoom({
  scenario,
  config,
  training,
  challengeWords,
  membership,
  userEmail,
  hasSupabaseSession = false,
  onUpdateTraining,
  onOpenProModal,
  onOpenAuth,
  onCompleteSession,
  onPickRandomScenario,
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
  const [autoEnding, setAutoEnding] = useState(false);
  const [autoEndReason, setAutoEndReason] = useState<RoleplayEndReason>('natural');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [realtimeUserCount, setRealtimeUserCount] = useState(0);
  const [showTranslations, setShowTranslations] = useState(false);
  const [showGoals, setShowGoals] = useState(true);
  const [showPhraseDrawer, setShowPhraseDrawer] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [completedGoals, setCompletedGoals] = useState<number[]>([]);
  const [twistTriggered, setTwistTriggered] = useState(false);
  const [rescueLoading, setRescueLoading] = useState(false);
  const [rescueHint, setRescueHint] = useState<RescueHint | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaErrorMsg, setQuotaErrorMsg] = useState<string | null>(null);
  const [voiceConsentOpen, setVoiceConsentOpen] = useState(false);
  const [consentAgeGroup, setConsentAgeGroup] = useState<AgeGroup>(() => loadCompliancePrefs().ageGroup);
  const [consentGuardianOk, setConsentGuardianOk] = useState<boolean>(() => loadCompliancePrefs().guardianConsentConfirmed);
  const [consentMicOk, setConsentMicOk] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<SafetyReportReason>('inappropriate');
  const [reportNote, setReportNote] = useState('');
  const [reportDoneMsg, setReportDoneMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<RoleplaySessionSummary | null>(null);

  const handsFreeRef = useRef<HandsFreeAudioSession | null>(null);
  const realtimeRef = useRef<RealtimeVoiceSession | null>(null);
  const callActiveRef = useRef(false);
  const connectingRef = useRef(false);
  const callGenerationRef = useRef(0);
  const turnAbortRef = useRef<AbortController | null>(null);
  const evalAbortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef(messages);
  const completedGoalsRef = useRef(completedGoals);
  const twistRef = useRef(twistTriggered);
  const thinkingRef = useRef(thinking);
  const reviewingRef = useRef(reviewing);
  const autoEndingRef = useRef(autoEnding);
  const elapsedSecRef = useRef(elapsedSec);
  const sessionStartAtRef = useRef<number | null>(null);
  const autoResumeTimerRef = useRef<number | null>(null);
  const autoFinishTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastRealtimeUserMsgIdRef = useRef<string | null>(null);
  const lastRealtimeUserTextRef = useRef<string>('');
  const realtimeOpeningDoneRef = useRef(false);
  const realtimeClosingTurnRef = useRef(false);
  const realtimeUserSpeechCountRef = useRef(0);
  const lastEvalReasonRef = useRef<RoleplayEndReason>('manual');
  const handleCapturedAudioRef = useRef<(u: CapturedVoiceUtterance) => void>(() => {});
  const finishAndEvaluateRef = useRef<(reason?: RoleplayEndReason, isRetry?: boolean) => void>(() => {});

  messagesRef.current = messages;
  completedGoalsRef.current = completedGoals;
  twistRef.current = twistTriggered;
  thinkingRef.current = thinking;
  reviewingRef.current = reviewing;
  autoEndingRef.current = autoEnding;
  elapsedSecRef.current = elapsedSec;
  callActiveRef.current = callActive;

  const pacing = useMemo(() => getScenarioPacing(scenario), [scenario]);
  const hostedMode = isHostedAiAvailable();
  const apiReady = hostedMode || isApiConfigReady(config, hasSupabaseSession);
  const bailianRealtimeReady =
    isWebRtcRealtimeSupported() && canUseBailianRealtime(config, hasSupabaseSession);
  const neuralTtsEnabled = canUseNeuralTts(config);
  const directAudioSupported = isDirectAudioRecordingSupported() && canUseDirectAudioInput(config);
  const anyVoiceCallSupported = bailianRealtimeReady || directAudioSupported;
  const accentLang = scenario.accentLang ?? 'en-US';
  const userTurns = useMemo(() => messages.filter((m) => m.role === 'user').length, [messages]);
  const effectiveUserTurns = Math.max(userTurns, realtimeUserCount);
  const hasConversationStarted = messages.length > 0 || Boolean(streamingAssistant);
  const usedWords = useMemo(
    () => findUsedChallengeWords(messages, challengeWords),
    [challengeWords, messages]
  );
  const livePacingState = useMemo(
    () =>
      evaluateTurnPacing({
        turnNumber: userTurns,
        targetTurns: pacing.targetTurns,
        elapsedSec,
        targetDurationSec: pacing.targetDurationSec,
        completedGoalsCount: completedGoals.length,
        totalGoalsCount: scenario.goals.length,
        enableTwist: training.enableTwist,
        twistAlreadyTriggered: twistTriggered
      }),
    [
      completedGoals.length,
      elapsedSec,
      pacing.targetDurationSec,
      pacing.targetTurns,
      scenario.goals.length,
      training.enableTwist,
      twistTriggered,
      userTurns
    ]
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

  const clearAutoFinishTimer = useCallback(() => {
    if (autoFinishTimerRef.current !== null) {
      window.clearTimeout(autoFinishTimerRef.current);
      autoFinishTimerRef.current = null;
    }
  }, []);

  const abortPendingTurn = useCallback(() => {
    if (turnAbortRef.current) {
      turnAbortRef.current.abort();
      turnAbortRef.current = null;
    }
  }, []);

  const abortPendingEval = useCallback(() => {
    if (evalAbortRef.current) {
      evalAbortRef.current.abort();
      evalAbortRef.current = null;
    }
  }, []);

  // Track elapsed session duration (1s interval) once conversation starts
  useEffect(() => {
    if (!hasConversationStarted || summary || reviewing || autoEnding) return;
    if (sessionStartAtRef.current === null) {
      sessionStartAtRef.current = Date.now() - elapsedSecRef.current * 1000;
    }
    const timer = window.setInterval(() => {
      if (sessionStartAtRef.current === null) return;
      const secs = Math.floor((Date.now() - sessionStartAtRef.current) / 1000);
      elapsedSecRef.current = secs;
      setElapsedSec(secs);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoEnding, hasConversationStarted, reviewing, summary]);

  // Hard 5-minute safety watchdog: automatically wrap up and produce the report
  useEffect(() => {
    if (
      elapsedSec >= pacing.targetDurationSec &&
      effectiveUserTurns >= 1 &&
      !autoEndingRef.current &&
      !reviewingRef.current &&
      !summary
    ) {
      autoEndingRef.current = true;
      setAutoEnding(true);
      setAutoEndReason('time_limit');
      clearAutoResumeTimer();
      handsFreeRef.current?.pauseListening();
      finishAndEvaluateRef.current('time_limit', false);
    }
  }, [clearAutoResumeTimer, effectiveUserTurns, elapsedSec, pacing.targetDurationSec, summary]);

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
          if (reason === 'PRO_ONLY_TTS') {
            setFallbackNotice('当前使用本机语音朗读，开通拾词 Pro 可解锁 AI 真人声线。');
          } else {
            setFallbackNotice(`神经语音暂不可用（${reason}），本句已切换为本机语音。`);
          }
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
      clearAutoFinishTimer();
      abortPendingTurn();
      abortPendingEval();
      cancelPrefetchRoleplayLine();
      callActiveRef.current = false;
      connectingRef.current = false;
      handsFreeRef.current?.destroy();
      handsFreeRef.current = null;
      realtimeRef.current?.destroy();
      realtimeRef.current = null;
      stopRoleplayVoice();
    };
  }, [abortPendingEval, abortPendingTurn, clearAutoFinishTimer, clearAutoResumeTimer]);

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
    clearAutoFinishTimer();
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
  }, [abortPendingTurn, clearAutoFinishTimer, clearAutoResumeTimer]);

  const scheduleAutoFinish = useCallback(
    (reason: RoleplayEndReason, delayMs = 900) => {
      clearAutoFinishTimer();
      clearAutoResumeTimer();
      handsFreeRef.current?.pauseListening();
      autoEndingRef.current = true;
      setAutoEnding(true);
      setAutoEndReason(reason);
      const gen = callGenerationRef.current;
      autoFinishTimerRef.current = window.setTimeout(() => {
        autoFinishTimerRef.current = null;
        if (gen === callGenerationRef.current) {
          finishAndEvaluateRef.current(reason, false);
        }
      }, delayMs);
    },
    [clearAutoFinishTimer, clearAutoResumeTimer]
  );

  const handleCapturedAudio = useCallback(
    async (utterance: CapturedVoiceUtterance) => {
      if (thinkingRef.current || !callActiveRef.current) return;
      if (!apiReady) {
        endVoiceCall();
        setErrorMsg('当前为本地演示环境，线上版已内置免密钥 AI 口语服务。');
        return;
      }

      const gen = callGenerationRef.current;
      abortPendingTurn();
      const controller = new AbortController();
      turnAbortRef.current = controller;

      setErrorMsg(null);
      setQuotaErrorMsg(null);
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
          elapsedSec: elapsedSecRef.current,
          completedGoalsCount: completedGoalsRef.current.length,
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
        const nextTwistTriggered = twistRef.current || firedTwist;
        if (firedTwist) {
          twistRef.current = true;
          setTwistTriggered(true);
        }

        const nextCompletedGoals =
          res.goalsAchieved && res.goalsAchieved.length > 0
            ? Array.from(new Set([...completedGoalsRef.current, ...res.goalsAchieved])).sort((a, b) => a - b)
            : completedGoalsRef.current;
        if (nextCompletedGoals !== completedGoalsRef.current) {
          completedGoalsRef.current = nextCompletedGoals;
          setCompletedGoals(nextCompletedGoals);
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

        const nextMessages = [...messagesRef.current, userMsg, aiMsg];
        messagesRef.current = nextMessages;
        setMessages(nextMessages);
        setThinking(false);
        thinkingRef.current = false;

        const nextUserTurns = nextMessages.filter((m) => m.role === 'user').length;
        const pacingState = evaluateTurnPacing({
          turnNumber: nextUserTurns,
          targetTurns: pacing.targetTurns,
          elapsedSec: elapsedSecRef.current,
          targetDurationSec: pacing.targetDurationSec,
          completedGoalsCount: nextCompletedGoals.length,
          totalGoalsCount: scenario.goals.length,
          enableTwist: training.enableTwist,
          twistAlreadyTriggered: nextTwistTriggered
        });
        const shouldAutoEnd =
          pacingState.mustWrapUpNow || (Boolean(res.conversationEnded) && nextUserTurns >= 3);
        const endReason: RoleplayEndReason = pacingState.reason || 'natural';

        if (shouldAutoEnd) {
          autoEndingRef.current = true;
          setAutoEnding(true);
          setAutoEndReason(endReason);
        }

        // Speak AI reply with human neural voice -> auto-finish if wrapped up, else reopen mic!
        if (callActiveRef.current && gen === callGenerationRef.current) {
          await speakLine(res.reply, !shouldAutoEnd);
        }
        if (shouldAutoEnd && gen === callGenerationRef.current) {
          scheduleAutoFinish(endReason, 900);
        }
      } catch (err) {
        if (gen !== callGenerationRef.current || (err as Error)?.name === 'AbortError') return;
        setThinking(false);
        thinkingRef.current = false;
        if (isQuotaExceededError(err)) {
          endVoiceCall();
          setQuotaErrorMsg(err.message);
          return;
        }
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
      pacing.targetDurationSec,
      pacing.targetTurns,
      scenario,
      scheduleAutoFinish,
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
          const merged = Array.from(
            new Set([...completedGoalsRef.current, ...sidecar.goalsAchieved])
          ).sort((a, b) => a - b);
          completedGoalsRef.current = merged;
          setCompletedGoals(merged);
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

  const startVoiceCall = useCallback(async (bypassConsentCheck = false) => {
    if (connectingRef.current || callActiveRef.current) return;

    setErrorMsg(null);
    setQuotaErrorMsg(null);
    setQuietNotice(null);
    setFallbackNotice(null);

    if (!apiReady) {
      setErrorMsg('当前为本地演示环境，线上版已内置免密钥 AI 口语服务；可点击下方「改用打字」预览完整场景。');
      return;
    }

    if (!anyVoiceCallSupported) {
      setErrorMsg('当前浏览器环境暂不支持直接录音，可点击下方「改用打字」继续练习。');
      return;
    }

    if (!bypassConsentCheck && !canUseThirdPartyVoice(loadCompliancePrefs())) {
      const prefs = loadCompliancePrefs();
      setConsentAgeGroup(prefs.ageGroup);
      setConsentGuardianOk(prefs.guardianConsentConfirmed);
      setConsentMicOk(prefs.voiceUploadConsent);
      setVoiceConsentOpen(true);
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
            if (phase === 'ai_thinking') {
              realtimeUserSpeechCountRef.current += 1;
              setRealtimeUserCount(realtimeUserSpeechCountRef.current);
            }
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
            const nextMessages = [...messagesRef.current, userMsg];
            messagesRef.current = nextMessages;
            const nextUserTurns = nextMessages.filter((m) => m.role === 'user').length;
            realtimeUserSpeechCountRef.current = Math.max(
              realtimeUserSpeechCountRef.current,
              nextUserTurns
            );
            setRealtimeUserCount(realtimeUserSpeechCountRef.current);
            setMessages(nextMessages);

            const rtPacing = evaluateTurnPacing({
              turnNumber: nextUserTurns,
              targetTurns: pacing.targetTurns,
              elapsedSec: elapsedSecRef.current,
              targetDurationSec: pacing.targetDurationSec,
              completedGoalsCount: completedGoalsRef.current.length,
              totalGoalsCount: scenario.goals.length,
              enableTwist: training.enableTwist,
              twistAlreadyTriggered: twistRef.current
            });

            if (rtPacing.mustWrapUpNow || elapsedSecRef.current >= pacing.targetDurationSec - 15) {
              realtimeClosingTurnRef.current = true;
              const reason: RoleplayEndReason = rtPacing.reason || 'turn_limit';
              lastEvalReasonRef.current = reason;
              setAutoEndReason(reason);
              realtimeRef.current?.updateInstructions(
                buildRealtimeVoiceInstructions(scenario, {
                  difficulty: training.difficulty,
                  enableTwist: training.enableTwist,
                  twistActive: twistRef.current,
                  isFinalTurn: true,
                  turnNumber: nextUserTurns,
                  targetTurns: pacing.targetTurns,
                  challengeWords,
                  speechRate: training.speechRate
                })
              );
              return;
            }

            // Inject mid-conversation Twist smoothly on Turn 2 over DataChannel!
            if (training.enableTwist && scenario.twist && !twistRef.current && nextUserTurns >= 2) {
              twistRef.current = true;
              setTwistTriggered(true);
              realtimeRef.current?.updateInstructions(
                buildRealtimeVoiceInstructions(scenario, {
                  difficulty: training.difficulty,
                  enableTwist: true,
                  twistActive: true,
                  turnNumber: nextUserTurns,
                  targetTurns: pacing.targetTurns,
                  challengeWords,
                  speechRate: training.speechRate
                })
              );
            } else if (
              nextUserTurns >= pacing.targetTurns - 1 ||
              elapsedSecRef.current >= pacing.targetDurationSec - 45
            ) {
              realtimeRef.current?.updateInstructions(
                buildRealtimeVoiceInstructions(scenario, {
                  difficulty: training.difficulty,
                  enableTwist: training.enableTwist,
                  twistActive: twistRef.current,
                  isFinalTurn: true,
                  turnNumber: nextUserTurns,
                  targetTurns: pacing.targetTurns,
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
            const nextMessages = [...messagesRef.current, aiMsg];
            messagesRef.current = nextMessages;
            setMessages(nextMessages);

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

            if (realtimeClosingTurnRef.current && !autoEndingRef.current) {
              realtimeClosingTurnRef.current = false;
              scheduleAutoFinish(
                lastEvalReasonRef.current === 'manual' ? 'turn_limit' : lastEvalReasonRef.current,
                1200
              );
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
    pacing.targetDurationSec,
    pacing.targetTurns,
    runSidecarCoaching,
    scenario,
    scheduleAutoFinish,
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
      const safetyCheck = checkRoleplaySafety(text);
      if (!safetyCheck.safe) {
        setErrorMsg(safetyCheck.reason || '内容未通过安全检查，已拦截未发送。');
        return;
      }
      if (!apiReady) {
        setErrorMsg('当前为本地演示环境，线上版已内置免密钥 AI 口语服务。');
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
      setQuotaErrorMsg(null);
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
          elapsedSec: elapsedSecRef.current,
          completedGoalsCount: completedGoalsRef.current.length,
          signal: controller.signal
        });

        if (gen !== callGenerationRef.current || controller.signal.aborted) return;

        const firedTwist = Boolean(res.twistTriggered && !twistRef.current);
        const nextTwistTriggered = twistRef.current || firedTwist;
        if (firedTwist) {
          twistRef.current = true;
          setTwistTriggered(true);
        }

        const nextCompletedGoals =
          res.goalsAchieved && res.goalsAchieved.length > 0
            ? Array.from(new Set([...completedGoalsRef.current, ...res.goalsAchieved])).sort((a, b) => a - b)
            : completedGoalsRef.current;
        if (nextCompletedGoals !== completedGoalsRef.current) {
          completedGoalsRef.current = nextCompletedGoals;
          setCompletedGoals(nextCompletedGoals);
        }

        const replySafety = checkRoleplaySafety(res.reply);
        const safeReply = replySafety.safe
          ? res.reply
          : 'This AI reply was hidden by our safety filter. Please continue the practice or click Report.';
        const safeTranslation = replySafety.safe
          ? res.translation
          : '该条 AI 回复未通过安全过滤，已隐藏。可点击右上角「举报」反馈或继续对话。';

        const aiMsg: RoleplayMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: safeReply,
          translation: safeTranslation,
          isTwist: firedTwist,
          timestamp: Date.now()
        };

        const updatedMessages = messagesRef.current
          .map((m) => (m.id === userMsg.id && res.coaching ? { ...m, coaching: res.coaching } : m))
          .concat(aiMsg);
        messagesRef.current = updatedMessages;
        setMessages(updatedMessages);
        setThinking(false);
        thinkingRef.current = false;

        const nextUserTurns = updatedMessages.filter((m) => m.role === 'user').length;
        const pacingState = evaluateTurnPacing({
          turnNumber: nextUserTurns,
          targetTurns: pacing.targetTurns,
          elapsedSec: elapsedSecRef.current,
          targetDurationSec: pacing.targetDurationSec,
          completedGoalsCount: nextCompletedGoals.length,
          totalGoalsCount: scenario.goals.length,
          enableTwist: training.enableTwist,
          twistAlreadyTriggered: nextTwistTriggered
        });
        const shouldAutoEnd =
          pacingState.mustWrapUpNow || (Boolean(res.conversationEnded) && nextUserTurns >= 3);
        const endReason: RoleplayEndReason = pacingState.reason || 'natural';

        if (shouldAutoEnd) {
          autoEndingRef.current = true;
          setAutoEnding(true);
          setAutoEndReason(endReason);
        }

        if (config.autoSpeak || callActiveRef.current) {
          await speakLine(res.reply, callActiveRef.current && !shouldAutoEnd);
        }
        if (shouldAutoEnd && gen === callGenerationRef.current) {
          scheduleAutoFinish(endReason, 900);
        }
      } catch (err) {
        if (gen !== callGenerationRef.current || (err as Error)?.name === 'AbortError') return;
        setThinking(false);
        thinkingRef.current = false;
        if (isQuotaExceededError(err)) {
          setQuotaErrorMsg(err.message);
          return;
        }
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
      pacing.targetDurationSec,
      pacing.targetTurns,
      scenario,
      scheduleAutoFinish,
      scheduleAutoListen,
      speakLine,
      training.difficulty,
      training.enableTwist
    ]
  );

  async function handleRequestRescue() {
    if (rescueLoading || !hasConversationStarted) return;
    if (!apiReady) {
      setShowPhraseDrawer(true);
      return;
    }
    setRescueLoading(true);
    setErrorMsg(null);
    setQuotaErrorMsg(null);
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
      if (isQuotaExceededError(err)) {
        setQuotaErrorMsg(err.message);
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : '暂时无法获取卡壳提示，可打开「急救句」参考。');
    } finally {
      setRescueLoading(false);
    }
  }

  const handleFinishAndEvaluate = useCallback(
    async (endReason: RoleplayEndReason = 'manual', isRetry = false) => {
      if (reviewingRef.current) return;
      const snapshotMessages = messagesRef.current;
      const snapshotGoals = completedGoalsRef.current;
      const hasUserTurn =
        snapshotMessages.some((m) => m.role === 'user') ||
        realtimeUserSpeechCountRef.current >= 1 ||
        snapshotMessages.length >= 2;
      if (!hasUserTurn && !isRetry) {
        setErrorMsg('请先和对方至少聊 1 句，再生成复盘报告。');
        return;
      }

      lastEvalReasonRef.current = endReason;
      clearAutoFinishTimer();
      endVoiceCall();
      abortPendingEval();

      const controller = new AbortController();
      evalAbortRef.current = controller;

      autoEndingRef.current = false;
      setAutoEnding(false);
      reviewingRef.current = true;
      setReviewing(true);
      setErrorMsg(null);
      if (!isRetry) {
        setSummary(null);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });

      const durationSec = Math.max(1, elapsedSecRef.current);

      try {
        const res = await evaluateRoleplaySession({
          config,
          scenario,
          messages: snapshotMessages,
          challengeWords,
          completedGoalIndices: snapshotGoals,
          durationSec,
          endReason,
          signal: controller.signal
        });
        if (controller.signal.aborted) return;
        setSummary(res);
        onCompleteSession?.(
          scenario.id,
          res.overallScore,
          res.goalsStatus.filter((g) => g.achieved).length,
          res.goalsStatus.length
        );
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        if (controller.signal.aborted) return;
        const fallback = buildLocalFallbackSummary({
          scenario,
          messages: snapshotMessages,
          challengeWords,
          completedGoalIndices: snapshotGoals,
          durationSec,
          endReason,
          fallbackError: err instanceof Error ? err.message : '网络波动导致 AI 深度分析暂不可用'
        });
        setSummary(fallback);
        onCompleteSession?.(
          scenario.id,
          fallback.overallScore,
          fallback.goalsStatus.filter((g) => g.achieved).length,
          fallback.goalsStatus.length
        );
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } finally {
        if (evalAbortRef.current === controller) evalAbortRef.current = null;
        reviewingRef.current = false;
        setReviewing(false);
      }
    },
    [abortPendingEval, challengeWords, clearAutoFinishTimer, config, endVoiceCall, onCompleteSession, scenario]
  );

  finishAndEvaluateRef.current = (reason = 'manual', isRetry = false) => {
    void handleFinishAndEvaluate(reason, isRetry);
  };

  function handleSkipAiEvaluation() {
    abortPendingEval();
    reviewingRef.current = false;
    setReviewing(false);
    const fallback = buildLocalFallbackSummary({
      scenario,
      messages: messagesRef.current,
      challengeWords,
      completedGoalIndices: completedGoalsRef.current,
      durationSec: Math.max(1, elapsedSecRef.current),
      endReason: lastEvalReasonRef.current,
      fallbackError: '已跳过 AI 等待，可随时点击「重试 AI 深度分析」。'
    });
    setSummary(fallback);
    onCompleteSession?.(
      scenario.id,
      fallback.overallScore,
      fallback.goalsStatus.filter((g) => g.achieved).length,
      fallback.goalsStatus.length
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleRestart() {
    clearAutoFinishTimer();
    abortPendingEval();
    endVoiceCall();
    setSummary(null);
    setReviewing(false);
    reviewingRef.current = false;
    setAutoEnding(false);
    autoEndingRef.current = false;
    setElapsedSec(0);
    elapsedSecRef.current = 0;
    sessionStartAtRef.current = null;
    realtimeUserSpeechCountRef.current = 0;
    setRealtimeUserCount(0);
    realtimeClosingTurnRef.current = false;
    setErrorMsg(null);
    setFallbackNotice(null);
    setQuietNotice(null);
    setRescueHint(null);
    setVoiceEngineUsed(null);
    completedGoalsRef.current = [];
    setCompletedGoals([]);
    setTwistTriggered(false);
    twistRef.current = false;
    realtimeOpeningDoneRef.current = false;
    setRevealedIds({});
    setStreamingAssistant(null);
    // Keep empty in voice mode (no spoiler before starting the new call); show opening only if already in text mode
    const initial = inputMode === 'text' ? [createOpeningMessage(scenario)] : [];
    messagesRef.current = initial;
    setMessages(initial);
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

  // Full-panel generating feedback so clicking "结束对话并生成实战复盘" NEVER feels unresponsive
  if (reviewing && !summary) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <section className="flex flex-col items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-6 py-14 text-center shadow-[var(--shadow-card)]">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[var(--ink)]">
            正在生成你的详细上下文复盘报告…
          </h2>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--muted)]">
            正在逐轮对照电脑台词与你的回复，整理语法、用词、地道表达与突发应对改进建议（通常 3–8 秒）。
          </p>
          <button
            type="button"
            onClick={handleSkipAiEvaluation}
            className="mt-6 min-h-[42px] rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            跳过 AI 等待，先看本地上下文对照
          </button>
        </section>
      </div>
    );
  }

  if (summary) {
    return (
      <RoleplayReportView
        scenario={scenario}
        summary={summary}
        challengeWords={challengeWords}
        retryingAi={reviewing}
        onSpeak={(text) => void speakLine(text, false)}
        onRetryAiEvaluation={() => void handleFinishAndEvaluate(summary.endReason || 'manual', true)}
        onRestart={handleRestart}
        onPickRandomScenario={onPickRandomScenario}
        onExitToScenarios={onExitToScenarios}
        onExitToStudy={onExitToStudy}
      />
    );
  }

  // Honest voice engine badge (never claims "AI 真人声线" after falling back to browser TTS!)
  const engineBadge = resolveVoiceEngineBadge({
    realtimeActive: voiceEngineUsed === 'realtime',
    bailianRealtimeReady,
    voiceEngineUsed: voiceEngineUsed === 'browser' || voiceEngineUsed === 'neural' ? voiceEngineUsed : null,
    neuralTtsEnabled
  });

  const guestQuota = getGuestQuotaSnapshot();
  const chatLimit = userEmail ? membership.dailyChatLimit : guestQuota.limit;
  const chatUsed = userEmail ? membership.dailyChatUsed : guestQuota.used;
  const chatRem = Math.max(0, chatLimit - chatUsed);
  const proLabel = membership.isPro ? `Pro ${chatRem}` : `额度 ${chatRem}/${chatLimit}`;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 pb-4">
      <RoleplayHeader
        hasConversationStarted={hasConversationStarted}
        canPickRandom={Boolean(onPickRandomScenario)}
        training={training}
        showTranslations={showTranslations}
        proLabel={proLabel}
        isPro={membership.isPro}
        onExit={() => {
          endVoiceCall();
          onExitToScenarios();
        }}
        onPickRandom={() => {
          endVoiceCall();
          onPickRandomScenario?.();
        }}
        onToggleBlind={() => onUpdateTraining({ blindListening: !training.blindListening })}
        onToggleTranslations={() => setShowTranslations((v) => !v)}
        onCycleRate={cycleRate}
        onOpenReport={() => {
          setReportDoneMsg(null);
          setReportOpen(true);
        }}
        onOpenProModal={() => onOpenProModal()}
      />

      <RoleplayMissionCard
        scenario={scenario}
        training={training}
        completedGoals={completedGoals}
        elapsedSec={elapsedSec}
        targetDurationSec={pacing.targetDurationSec}
        effectiveUserTurns={effectiveUserTurns}
        targetTurns={pacing.targetTurns}
        isWrappingUp={livePacingState.isWrappingUp}
        autoEnding={autoEnding}
        twistTriggered={twistTriggered}
        challengeWords={challengeWords}
        usedWords={usedWords}
        showGoals={showGoals}
        reportDoneMsg={reportDoneMsg}
        onToggleGoals={() => setShowGoals((v) => !v)}
      />

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-3.5 py-2.5 text-xs text-[var(--warn)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="关闭提示"
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {quotaErrorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--amber)]/40 bg-[var(--amber)]/10 px-3.5 py-3 text-xs text-[var(--amber)]"
        >
          <span className="flex-1 leading-relaxed">{quotaErrorMsg}</span>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {!userEmail && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[36px] rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
              >
                登录领 3 轮/天
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenProModal(quotaErrorMsg)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[var(--cta-bg)] px-3 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
            >
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              开通拾词 Pro
            </button>
          </div>
        </div>
      )}

      {fallbackNotice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-3.5 py-2.5 text-xs text-[var(--amber)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <span>{fallbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setFallbackNotice(null)}
            aria-label="关闭降级提示"
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {autoEnding && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--ok)]/35 bg-[var(--ok)]/10 px-3.5 py-2.5 text-xs font-medium text-[var(--ok)]"
        >
          <span className="inline-flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {autoEndReason === 'goals_completed'
              ? '沟通目标已完成，正在收尾并自动生成详细复盘报告…'
              : autoEndReason === 'time_limit'
                ? '已达 5 分钟实战时长，正在自动生成详细复盘报告…'
                : '本场对话已自然收尾，播完最后一句自动为你生成详细复盘报告…'}
          </span>
          <button
            type="button"
            onClick={() => void handleFinishAndEvaluate(autoEndReason, false)}
            className="shrink-0 underline hover:opacity-80"
          >
            立即看报告
          </button>
        </div>
      )}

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

        <RoleplayTranscriptList
          scenario={scenario}
          hasConversationStarted={hasConversationStarted}
          messages={messages}
          blindListening={training.blindListening}
          revealedIds={revealedIds}
          showTranslations={showTranslations}
          streamingAssistant={streamingAssistant}
          thinking={thinking}
          chatEndRef={chatEndRef}
          onReplayLine={replayLine}
          onRevealMessage={(id) => setRevealedIds((prev) => ({ ...prev, [id]: true }))}
        />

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
                <X className="h-3.5 w-3.5" aria-hidden="true" />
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
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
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
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {[...scenario.survivalPhrases, ...UNIVERSAL_REPAIR_PHRASES.slice(0, 2)].map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--ink)]">{item.en}</div>
                    <div className="text-[11px] text-[var(--muted)]">{item.zh}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => replayLine(item.en)}
                      aria-label="朗读急救句"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {inputMode === 'text' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftInput(item.en);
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
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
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

        <RoleplayVoiceConsole
          inputMode={inputMode}
          callActive={callActive}
          callPhase={callPhase}
          aiRoleZh={scenario.aiRoleZh}
          bailianRealtimeReady={bailianRealtimeReady}
          directAudioSupported={directAudioSupported}
          realtimeConnected={Boolean(realtimeRef.current)}
          quietNotice={quietNotice}
          micLevel={micLevel}
          draftInput={draftInput}
          thinking={thinking}
          onStartVoiceCall={() => void startVoiceCall()}
          onSwitchToText={switchToTextMode}
          onSwitchToVoice={() => setInputMode('voice')}
          onBargeIn={handleBargeIn}
          onCommitTurn={() => {
            if (realtimeRef.current) realtimeRef.current.commitTurn();
            else handsFreeRef.current?.commitNow();
          }}
          onEndVoiceCall={endVoiceCall}
          onDraftChange={setDraftInput}
          onSendText={(txt) => void sendText(txt)}
        />

        {effectiveUserTurns >= 1 && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={reviewing}
              onClick={() => void handleFinishAndEvaluate('manual', false)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2 text-xs font-medium text-[var(--accent)] hover:opacity-90 disabled:opacity-40"
            >
              {reviewing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {reviewing ? '正在生成详细复盘…' : '结束对话并生成详细复盘'}
            </button>
          </div>
        )}
      </div>

      {voiceConsentOpen && (
        <RoleplayConsentModal
          consentAgeGroup={consentAgeGroup}
          consentGuardianOk={consentGuardianOk}
          consentMicOk={consentMicOk}
          onAgeGroupChange={setConsentAgeGroup}
          onGuardianChange={setConsentGuardianOk}
          onMicChange={setConsentMicOk}
          onClose={() => setVoiceConsentOpen(false)}
          onConfirm={() => {
            const nowIso = new Date().toISOString();
            saveCompliancePrefs({
              ageGroup: consentAgeGroup,
              guardianConsentConfirmed: consentAgeGroup === 'under14' ? consentGuardianOk : false,
              guardianConsentAt: consentAgeGroup === 'under14' && consentGuardianOk ? nowIso : null,
              voiceUploadConsent: true,
              voiceUploadConsentAt: nowIso,
              voiceConsentProvider: 'hosted'
            });
            setVoiceConsentOpen(false);
            void startVoiceCall(true);
          }}
        />
      )}

      {reportOpen && (
        <RoleplaySafetyModal
          reportReason={reportReason}
          reportNote={reportNote}
          onReasonChange={setReportReason}
          onNoteChange={setReportNote}
          onClose={() => setReportOpen(false)}
          onSubmit={() => {
            const lastAi = [...messages].reverse().find((m) => m.role === 'assistant');
            saveSafetyReport({
              scenarioId: scenario.id,
              scenarioTitle: scenario.title,
              reason: reportReason,
              excerpt: redactSensitiveInfo(lastAi?.content || '').slice(0, 200),
              note: redactSensitiveInfo(reportNote).slice(0, 300)
            });
            setReportNote('');
            setReportOpen(false);
            setReportDoneMsg('已记录举报反馈');
          }}
        />
      )}
    </div>
  );
}
