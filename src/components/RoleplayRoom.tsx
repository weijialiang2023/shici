import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  HelpCircle,
  KeyRound,
  Keyboard,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  X
} from 'lucide-react';
import type {
  RoleplayApiConfig,
  RoleplayDifficulty,
  RoleplayHistoryItem,
  RoleplayMessage,
  RoleplayPhrase,
  RoleplayScenario,
  RoleplaySessionSummary
} from '../types/roleplay';
import { isApiConfigReady } from '../lib/roleplayConfig';
import {
  evaluateRoleplaySession,
  generateStuckHints,
  sendRoleplayTurn
} from '../lib/roleplayAi';
import {
  isBrowserSpeechRecognitionSupported,
  isMediaRecorderSupported,
  speakRoleplayLine,
  startApiAudioRecording,
  startBrowserSpeechRecognition,
  stopRoleplayVoice,
  type ApiRecorderSession,
  type BrowserSpeechSession
} from '../lib/voiceEngine';

interface RoleplayRoomProps {
  scenario: RoleplayScenario;
  difficulty: RoleplayDifficulty;
  config: RoleplayApiConfig;
  challengeWords: string[];
  onOpenApiModal: () => void;
  onUpdateConfig: (patch: Partial<RoleplayApiConfig>) => void;
  onSaveHistory: (item: RoleplayHistoryItem) => void;
  onExit: () => void;
}

type VoiceStage = 'idle' | 'speaking' | 'listening' | 'transcribing' | 'thinking';

export function RoleplayRoom({
  scenario,
  difficulty,
  config,
  challengeWords,
  onOpenApiModal,
  onUpdateConfig,
  onSaveHistory,
  onExit
}: RoleplayRoomProps) {
  const [viewMode, setViewMode] = useState<'voice' | 'chat'>('voice');
  const [blindMode, setBlindMode] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [showTextInputInVoice, setShowTextInputInVoice] = useState(false);
  const [stage, setStage] = useState<VoiceStage>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [interimText, setInterimText] = useState('');
  const [draftInput, setDraftInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [messages, setMessages] = useState<RoleplayMessage[]>(() => [
    {
      id: `init_${Date.now()}`,
      role: 'assistant',
      content: scenario.openingLine,
      translation: scenario.openingTranslation,
      timestamp: Date.now()
    }
  ]);
  const [completedMissions, setCompletedMissions] = useState<number[]>([]);
  const [showHints, setShowHints] = useState(false);
  const [hintIntent, setHintIntent] = useState('');
  const [dynamicHints, setDynamicHints] = useState<RoleplayPhrase[] | null>(null);
  const [loadingHints, setLoadingHints] = useState(false);

  const [reviewing, setReviewing] = useState(false);
  const [summary, setSummary] = useState<RoleplaySessionSummary | null>(null);

  const browserSpeechRef = useRef<BrowserSpeechSession | null>(null);
  const apiRecorderRef = useRef<ApiRecorderSession | null>(null);
  const mountedRef = useRef(true);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<RoleplayMessage[]>(messages);
  const configRef = useRef<RoleplayApiConfig>(config);
  const summaryRef = useRef<RoleplaySessionSummary | null>(summary);

  messagesRef.current = messages;
  configRef.current = config;
  summaryRef.current = summary;

  const apiReady = isApiConfigReady(config);
  const browserSttAvailable = isBrowserSpeechRecognitionSupported();
  const canUseVoiceInput = config.useApiStt ? isMediaRecorderSupported() : browserSttAvailable;

  const userMessages = useMemo(
    () => messages.filter((m) => m.role === 'user'),
    [messages]
  );
  const lastAssistantMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return messages[i];
    }
    return messages[0];
  }, [messages]);
  const lastUserMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') return messages[i];
    }
    return null;
  }, [messages]);

  const usedChallengeWords = useMemo(() => {
    const joined = userMessages.map((m) => m.content.toLowerCase()).join(' ');
    const matched = new Set<string>();
    for (const w of challengeWords) {
      const clean = w.trim().toLowerCase();
      if (!clean) continue;
      const root = clean.length > 4 ? clean.slice(0, clean.length - 1) : clean;
      if (joined.includes(clean) || (root.length >= 4 && joined.includes(root))) {
        matched.add(w);
      }
    }
    return matched;
  }, [challengeWords, userMessages]);

  const stopAllCapture = useCallback(() => {
    if (browserSpeechRef.current) {
      browserSpeechRef.current.abort();
      browserSpeechRef.current = null;
    }
    if (apiRecorderRef.current) {
      apiRecorderRef.current.abort();
      apiRecorderRef.current = null;
    }
    setMicLevel(0);
    setInterimText('');
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAllCapture();
      stopRoleplayVoice();
    };
  }, [stopAllCapture]);

  useEffect(() => {
    if (viewMode === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, viewMode, stage]);

  const submitUserTextRef = useRef<(text: string) => Promise<void>>(async () => {});

  const beginListening = useCallback(async () => {
    if (!mountedRef.current || summaryRef.current) return;
    if (!isApiConfigReady(configRef.current)) {
      setErrorMsg('请先点击右上角「配置 API」填入你的模型接口，即可开启对话。');
      return;
    }

    stopRoleplayVoice();
    stopAllCapture();
    setErrorMsg(null);
    setInterimText('');

    if (configRef.current.useApiStt) {
      try {
        setStage('listening');
        const recorder = await startApiAudioRecording(configRef.current, (lvl) => {
          if (mountedRef.current) setMicLevel(lvl);
        });
        if (!mountedRef.current) {
          recorder.abort();
          return;
        }
        apiRecorderRef.current = recorder;
      } catch (err) {
        if (!mountedRef.current) return;
        setStage('idle');
        setErrorMsg(
          err instanceof Error ? err.message : '无法启动麦克风录音，请检查麦克风权限。'
        );
      }
      return;
    }

    if (!isBrowserSpeechRecognitionSupported()) {
      setShowTextInputInVoice(true);
      setErrorMsg('当前环境不支持浏览器内置语音识别，已为你打开文字输入框（也可在 API 设置中开启 Whisper 识别）。');
      setStage('idle');
      return;
    }

    setStage('listening');
    const session = startBrowserSpeechRecognition({
      lang: 'en-US',
      autoSubmitSilenceMs: configRef.current.handsFree ? 1900 : 0,
      onInterim: (text) => {
        if (mountedRef.current) setInterimText(text);
      },
      onFinal: (finalTranscript) => {
        if (!mountedRef.current) return;
        browserSpeechRef.current = null;
        setInterimText('');
        if (finalTranscript.trim()) {
          void submitUserTextRef.current(finalTranscript.trim());
        } else {
          setStage('idle');
        }
      },
      onError: (msg) => {
        if (!mountedRef.current) return;
        setErrorMsg(msg);
      },
      onEnd: () => {
        if (!mountedRef.current) return;
        browserSpeechRef.current = null;
        setStage((prev) => (prev === 'listening' ? 'idle' : prev));
      }
    });

    if (!session) {
      setStage('idle');
    } else {
      browserSpeechRef.current = session;
    }
  }, [stopAllCapture]);

  const playAssistantLine = useCallback(
    async (line: string, autoListenAfter: boolean) => {
      if (!mountedRef.current) return;
      stopAllCapture();
      setStage('speaking');
      await speakRoleplayLine(line, configRef.current, {
        gender: scenario.recommendedVoice,
        onStart: () => {
          if (mountedRef.current) setStage('speaking');
        },
        onEnd: () => {
          if (!mountedRef.current) return;
          setStage((prev) => (prev === 'speaking' ? 'idle' : prev));
        }
      });
      if (!mountedRef.current || summaryRef.current) return;
      if (
        autoListenAfter &&
        configRef.current.handsFree &&
        isApiConfigReady(configRef.current) &&
        !configRef.current.useApiStt &&
        isBrowserSpeechRecognitionSupported()
      ) {
        // Gentle natural beat before auto-opening mic
        await new Promise((r) => setTimeout(r, 320));
        if (mountedRef.current && !summaryRef.current) {
          void beginListening();
        }
      }
    },
    [beginListening, scenario.recommendedVoice, stopAllCapture]
  );

  // Speak opening line automatically on entering the scenario
  useEffect(() => {
    if (!config.autoSpeak) return;
    const timer = setTimeout(() => {
      void playAssistantLine(scenario.openingLine, false);
    }, 280);
    return () => clearTimeout(timer);
    // Only on initial scenario entry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario.id]);

  const submitUserText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || !mountedRef.current) return;
      if (!isApiConfigReady(configRef.current)) {
        setErrorMsg('请先配置你的 API 后再开始对话。');
        onOpenApiModal();
        return;
      }

      stopAllCapture();
      stopRoleplayVoice();
      setErrorMsg(null);
      setDraftInput('');
      setShowHints(false);
      setDynamicHints(null);

      const userMsgId = `u_${Date.now()}`;
      const userMessage: RoleplayMessage = {
        id: userMsgId,
        role: 'user',
        content: text,
        timestamp: Date.now()
      };

      const prevHistory = messagesRef.current;
      setMessages([...prevHistory, userMessage]);
      setStage('thinking');

      try {
        const result = await sendRoleplayTurn({
          config: configRef.current,
          scenario,
          difficulty,
          history: prevHistory,
          userText: text,
          challengeWords
        });

        if (!mountedRef.current) return;

        const assistantMessage: RoleplayMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: result.reply,
          translation: result.translation,
          suggestedReplies: result.suggestedReplies,
          timestamp: Date.now()
        };

        setMessages((curr) => [
          ...curr.map((m) => (m.id === userMsgId ? { ...m, coaching: result.coaching } : m)),
          assistantMessage
        ]);

        if (result.completedMissions.length > 0) {
          setCompletedMissions((prev) =>
            Array.from(new Set([...prev, ...result.completedMissions])).sort((a, b) => a - b)
          );
        }

        if (configRef.current.autoSpeak) {
          void playAssistantLine(result.reply, true);
        } else {
          setStage('idle');
        }
      } catch (err) {
        if (!mountedRef.current) return;
        setStage('idle');
        setErrorMsg(err instanceof Error ? err.message : '发送失败，请检查 API 配置后重试。');
      }
    },
    [challengeWords, difficulty, onOpenApiModal, playAssistantLine, scenario, stopAllCapture]
  );

  submitUserTextRef.current = submitUserText;

  const handleMicToggle = useCallback(async () => {
    if (stage === 'thinking' || stage === 'transcribing') return;

    if (stage === 'speaking') {
      stopRoleplayVoice();
      void beginListening();
      return;
    }

    if (stage === 'listening') {
      if (apiRecorderRef.current) {
        const rec = apiRecorderRef.current;
        apiRecorderRef.current = null;
        setStage('transcribing');
        try {
          const transcript = await rec.stopAndTranscribe();
          if (!mountedRef.current) return;
          if (transcript) {
            void submitUserText(transcript);
          } else {
            setStage('idle');
            setErrorMsg('没有录到清晰的英文语音，请靠近麦克风再试一次。');
          }
        } catch (err) {
          if (!mountedRef.current) return;
          setStage('idle');
          setErrorMsg(err instanceof Error ? err.message : '语音转文字失败');
        }
        return;
      }

      if (browserSpeechRef.current) {
        browserSpeechRef.current.stop();
        return;
      }
      setStage('idle');
      return;
    }

    void beginListening();
  }, [beginListening, stage, submitUserText]);

  // Desktop Spacebar shortcut for push-to-talk in Voice mode
  useEffect(() => {
    if (viewMode !== 'voice' || summary) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void handleMicToggle();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMicToggle, summary, viewMode]);

  async function handleRequestHints() {
    if (!apiReady) {
      setDynamicHints(scenario.usefulPhrases);
      return;
    }
    setLoadingHints(true);
    setErrorMsg(null);
    try {
      const hints = await generateStuckHints({
        config,
        scenario,
        difficulty,
        lastAssistantLine: lastAssistantMsg?.content ?? scenario.openingLine,
        chineseIntent: hintIntent
      });
      if (mountedRef.current) {
        setDynamicHints(hints);
      }
    } catch (err) {
      if (mountedRef.current) {
        setDynamicHints(scenario.usefulPhrases);
        setErrorMsg(err instanceof Error ? err.message : '生成提示失败，已显示场景常用句。');
      }
    } finally {
      if (mountedRef.current) setLoadingHints(false);
    }
  }

  async function handleFinishSession() {
    stopAllCapture();
    stopRoleplayVoice();
    if (userMessages.length === 0) {
      onExit();
      return;
    }

    setReviewing(true);
    setErrorMsg(null);
    try {
      const evalRes = apiReady
        ? await evaluateRoleplaySession({
            config,
            scenario,
            difficulty,
            messages
          })
        : {
            overallScore: 80,
            fluencyNote: '已完成本轮真实场景口语演练。',
            strengths: ['积极开口完成情境沟通'],
            upgrades: [],
            nextTip: '下次可开启盲听模式加强听力反应。'
          };
      if (!mountedRef.current) return;
      setSummary(evalRes);
      onSaveHistory({
        id: `rp_${Date.now()}`,
        scenarioId: scenario.id,
        scenarioTitle: scenario.title,
        difficulty,
        turnCount: userMessages.length,
        completedMissions: completedMissions.length,
        totalMissions: scenario.missions.length,
        overallScore: evalRes.overallScore,
        updatedAt: Date.now()
      });
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : '生成复盘失败');
    } finally {
      if (mountedRef.current) setReviewing(false);
    }
  }

  function handleRestart() {
    stopAllCapture();
    stopRoleplayVoice();
    setSummary(null);
    setCompletedMissions([]);
    setDynamicHints(null);
    setShowHints(false);
    setErrorMsg(null);
    setMessages([
      {
        id: `init_${Date.now()}`,
        role: 'assistant',
        content: scenario.openingLine,
        translation: scenario.openingTranslation,
        timestamp: Date.now()
      }
    ]);
    if (config.autoSpeak) {
      void playAssistantLine(scenario.openingLine, false);
    }
  }

  // Review / Summary screen
  if (summary) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            ← 返回场景库
          </button>
          <span className="text-xs text-[var(--muted)]">
            {scenario.title} · {difficulty}
          </span>
        </div>

        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
            <div>
              <span className="text-xs font-medium text-[var(--accent)]">场景对话复盘</span>
              <h2 className="mt-1 text-2xl font-semibold text-[var(--ink)]">{scenario.title}</h2>
              <p className="mt-1.5 text-sm text-[var(--ink-soft)]">{summary.fluencyNote}</p>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-5 py-3 text-center">
              <div className="text-3xl font-semibold text-[var(--ink)] tabular-nums">
                {summary.overallScore}
              </div>
              <div className="text-xs text-[var(--muted)]">临场表现分</div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              <div className="text-xs font-medium text-[var(--muted)]">任务与亮点</div>
              <div className="mt-2 text-xs text-[var(--ink-soft)]">
                完成目标：<strong className="text-[var(--ink)]">{completedMissions.length} / {scenario.missions.length}</strong> · 对话 {userMessages.length} 轮
              </div>
              <ul className="mt-2.5 space-y-1.5 text-sm text-[var(--ink)]">
                {summary.strengths.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ok)]" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              <div className="text-xs font-medium text-[var(--muted)]">下次突破建议</div>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">{summary.nextTip}</p>
            </div>
          </div>

          {summary.upgrades.length > 0 && (
            <div className="mt-5">
              <div className="text-xs font-medium text-[var(--muted)]">值得记住的地道升级表达</div>
              <div className="mt-2.5 space-y-2.5">
                {summary.upgrades.map((u, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5"
                  >
                    {u.original && (
                      <div className="text-xs text-[var(--muted)] line-through">{u.original}</div>
                    )}
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-[var(--ink)]">{u.upgraded}</span>
                      <button
                        type="button"
                        onClick={() => void playAssistantLine(u.upgraded, false)}
                        aria-label="跟读朗读"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {u.reason && <div className="mt-1 text-xs text-[var(--ink-soft)]">{u.reason}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
            >
              <RotateCcw className="h-4 w-4" />
              再练一次
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              换个场景
            </button>
          </div>
        </section>
      </div>
    );
  }

  const stageLabel =
    stage === 'speaking'
      ? `${scenario.aiRoleZh}正在说话…`
      : stage === 'listening'
        ? '正在听你说英文…'
        : stage === 'transcribing'
          ? '正在识别语音…'
          : stage === 'thinking'
            ? '对方思考中…'
            : apiReady
              ? '轻按麦克风开口说话'
              : '请先配置你的 API';

  const bars = [0.45, 0.85, 1, 0.75, 0.5];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopAllCapture();
              stopRoleplayVoice();
              onExit();
            }}
            className="text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            ← 返回
          </button>
          <span className="text-sm font-semibold text-[var(--ink)]">{scenario.title}</span>
          <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-xs text-[var(--ink-soft)]">
            {difficulty}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Voice / Chat Mode Switch */}
          <div
            role="group"
            aria-label="对话模式"
            className="inline-flex rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'voice'}
              onClick={() => setViewMode('voice')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                viewMode === 'voice'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Phone className="h-3 w-3" />
              语音通话
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'chat'}
              onClick={() => setViewMode('chat')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                viewMode === 'chat'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <MessageSquare className="h-3 w-3" />
              对话记录
            </button>
          </div>

          <button
            type="button"
            onClick={() => setBlindMode((v) => !v)}
            aria-pressed={blindMode}
            title="盲听模式：隐藏对方英文字幕，专注练听力"
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              blindMode
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
            }`}
          >
            {blindMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            盲听
          </button>

          <button
            type="button"
            onClick={onOpenApiModal}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
              apiReady
                ? 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                : 'border-[var(--amber)]/50 bg-[var(--amber)]/10 text-[var(--amber)]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {apiReady ? 'API' : '配置 API'}
          </button>

          {userMessages.length > 0 && (
            <button
              type="button"
              disabled={reviewing}
              onClick={() => void handleFinishSession()}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-50"
            >
              {reviewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
              结束复盘
            </button>
          )}
        </div>
      </div>

      {/* Mission & Bonus Vocab Bar */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-[var(--muted)]">场景任务</span>
          {scenario.missions.map((mission, idx) => {
            const done = completedMissions.includes(idx);
            return (
              <span
                key={idx}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 ${
                  done
                    ? 'border-[var(--ok)]/40 bg-[var(--ok)]/10 text-[var(--ok)]'
                    : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)]'
                }`}
              >
                {done && <Check className="h-3 w-3 shrink-0" />}
                {mission}
              </span>
            );
          })}
        </div>

        {challengeWords.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] pt-2 text-xs">
            <span className="text-[var(--muted)]">顺便用上刚背的词：</span>
            {challengeWords.map((w) => {
              const used = usedChallengeWords.has(w);
              return (
                <span
                  key={w}
                  className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${
                    used
                      ? 'bg-[var(--ok)]/15 font-medium text-[var(--ok)]'
                      : 'bg-[var(--raised)] text-[var(--ink-soft)]'
                  }`}
                >
                  {used ? `✓ ${w}` : w}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Error Notice */}
      {errorMsg && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-4 py-3 text-xs text-[var(--warn)]">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="关闭提示"
            className="shrink-0 opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Area: Voice Call Stage vs Chat Transcript */}
      {viewMode === 'voice' ? (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
          {/* AI Persona Status & Audio Visualizer */}
          <div className="flex flex-col items-center text-center">
            <div
              className={`flex h-20 w-20 items-center justify-center rounded-full border-2 transition-colors ${
                stage === 'speaking'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : stage === 'listening'
                    ? 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]'
                    : stage === 'thinking' || stage === 'transcribing'
                      ? 'border-[var(--amber)] bg-[var(--amber)]/10 text-[var(--amber)]'
                      : 'border-[var(--line-strong)] bg-[var(--bg)] text-[var(--ink)]'
              }`}
            >
              {stage === 'thinking' || stage === 'transcribing' ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : stage === 'listening' || stage === 'speaking' ? (
                <div className="flex h-8 items-center gap-1" aria-hidden="true">
                  {bars.map((mult, idx) => {
                    const dynamicH =
                      stage === 'listening'
                        ? Math.max(8, Math.round((micLevel > 0.05 ? micLevel : 0.42) * 28 * mult))
                        : Math.round(14 + mult * 14);
                    return (
                      <span
                        key={idx}
                        className={`w-1 rounded-full bg-current transition-all duration-150 ${
                          stage === 'speaking' ? 'animate-pulse' : ''
                        }`}
                        style={{ height: `${dynamicH}px` }}
                      />
                    );
                  })}
                </div>
              ) : (
                <Radio className="h-7 w-7" />
              )}
            </div>

            <div className="mt-3 text-xs font-medium text-[var(--muted)]">
              {scenario.aiRoleZh}（{scenario.aiRole}）
            </div>
            <div className="mt-1 text-sm font-medium text-[var(--ink)]" role="status" aria-live="polite">
              {stageLabel}
            </div>
          </div>

          {/* Latest AI Line */}
          {lastAssistantMsg && (
            <div className="mt-6 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5">
              {blindMode ? (
                <div className="flex flex-col items-center gap-2 py-2 text-center">
                  <span className="text-xs text-[var(--muted)]">盲听训练已开启：请先用耳朵听懂再回答</span>
                  <button
                    type="button"
                    onClick={() => setBlindMode(false)}
                    className="rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                  >
                    临时查看英文原文
                  </button>
                </div>
              ) : (
                <p className="font-serif-display text-lg leading-relaxed text-[var(--ink)] sm:text-xl">
                  {lastAssistantMsg.content}
                </p>
              )}

              {showTranslation && lastAssistantMsg.translation && (
                <p className="mt-2 border-t border-[var(--line)] pt-2 text-sm text-[var(--ink-soft)]">
                  {lastAssistantMsg.translation}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void playAssistantLine(lastAssistantMsg.content, false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  重听
                </button>
                {lastAssistantMsg.translation && (
                  <button
                    type="button"
                    onClick={() => setShowTranslation((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  >
                    <Languages className="h-3.5 w-3.5" />
                    {showTranslation ? '隐藏译文' : '看译文'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Live User Transcript while Speaking */}
          {stage === 'listening' && (
            <div className="mt-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-4 py-3 text-sm text-[var(--ink)]">
              <div className="text-xs font-medium text-[var(--accent)]">实时识别中…</div>
              <p className="mt-1 min-h-[1.25rem]">
                {interimText || (config.useApiStt ? '录音中，说完再点一次停止并发送…' : '请直接开口说英语…')}
              </p>
            </div>
          )}

          {/* Last User Turn Coaching Tip */}
          {lastUserMsg?.coaching && stage !== 'listening' && (
            <div className="animate-card-reveal mt-4 rounded-xl border border-[var(--line)] bg-[var(--raised)]/60 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[var(--ink)]">
                  刚才你说：“{lastUserMsg.content}”
                </span>
                <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 font-medium text-[var(--accent)] tabular-nums">
                  地道度 {lastUserMsg.coaching.score} / 5
                </span>
              </div>
              <p className="mt-1.5 text-[var(--ink-soft)]">{lastUserMsg.coaching.feedback}</p>
              {lastUserMsg.coaching.grammarFix && (
                <p className="mt-1 text-[var(--amber)]">微调：{lastUserMsg.coaching.grammarFix}</p>
              )}
              {lastUserMsg.coaching.betterWay && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
                  <div>
                    <span className="text-[11px] text-[var(--muted)]">更地道说法：</span>
                    <span className="font-medium text-[var(--ink)]">{lastUserMsg.coaching.betterWay}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void playAssistantLine(lastUserMsg.coaching!.betterWay, false)}
                    aria-label="听地道说法"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Voice Action Dock */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setShowHints((v) => !v);
                if (!showHints && !dynamicHints) setDynamicHints(scenario.usefulPhrases);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors ${
                showHints
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
              }`}
            >
              <HelpCircle className="h-4 w-4" />
              救场提示
            </button>

            <button
              type="button"
              disabled={stage === 'thinking' || stage === 'transcribing'}
              onClick={() => void handleMicToggle()}
              aria-label={stage === 'listening' ? '停止说话并发送' : '点击说话'}
              className={`inline-flex h-14 items-center justify-center gap-2 rounded-full px-7 text-sm font-medium transition-[transform,background-color,opacity] duration-150 active:scale-[0.98] disabled:opacity-45 ${
                stage === 'listening'
                  ? 'bg-[var(--warn)] text-white'
                  : 'bg-[var(--cta-bg)] text-[var(--cta-ink)] hover:opacity-90'
              }`}
            >
              {stage === 'listening' ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  说完发送
                </>
              ) : canUseVoiceInput ? (
                <>
                  <Mic className="h-4 w-4" />
                  {stage === 'speaking' ? '打断并说话' : '点击说话'}
                </>
              ) : (
                <>
                  <MicOff className="h-4 w-4" />
                  语音不可用
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onUpdateConfig({ handsFree: !config.handsFree })}
              aria-pressed={config.handsFree}
              title="开启后，AI 说完会自动开麦，你停顿后自动发送"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors ${
                config.handsFree
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              自动连麦
            </button>

            <button
              type="button"
              onClick={() => setShowTextInputInVoice((v) => !v)}
              aria-pressed={showTextInputInVoice}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              <Keyboard className="h-4 w-4" />
              打字
            </button>
          </div>

          {/* Optional Inline Text Input inside Voice Mode */}
          {showTextInputInVoice && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitUserText(draftInput);
              }}
              className="mt-4 flex items-center gap-2 border-t border-[var(--line)] pt-4"
            >
              <input
                type="text"
                value={draftInput}
                onChange={(e) => setDraftInput(e.target.value)}
                placeholder="用英文输入你的回复，回车发送…"
                className="flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={!draftInput.trim() || stage === 'thinking'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2.5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                发送
              </button>
            </form>
          )}
        </section>
      ) : (
        /* Chat Transcript Mode */
        <section className="flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
          <div className="max-h-[54vh] space-y-4 overflow-y-auto p-5">
            {messages.map((m) => {
              const isAi = m.role === 'assistant';
              return (
                <div key={m.id} className={`flex flex-col ${isAi ? 'items-start' : 'items-end'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                      isAi
                        ? 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                        : 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--ink)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span>{isAi && blindMode ? '（盲听已隐藏，点击右侧喇叭收听）' : m.content}</span>
                      <button
                        type="button"
                        onClick={() => void playAssistantLine(m.content, false)}
                        aria-label="朗读此句"
                        className="mt-0.5 shrink-0 text-[var(--muted)] hover:text-[var(--ink)]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {isAi && showTranslation && m.translation && (
                      <p className="mt-1.5 border-t border-[var(--line)] pt-1.5 text-xs text-[var(--ink-soft)]">
                        {m.translation}
                      </p>
                    )}
                  </div>

                  {!isAi && m.coaching && (
                    <div className="mt-1.5 max-w-[85%] rounded-xl border border-[var(--line)] bg-[var(--raised)]/60 px-3 py-2 text-xs text-[var(--ink-soft)]">
                      <span>
                        地道度 <strong className="text-[var(--accent)]">{m.coaching.score}/5</strong> · {m.coaching.feedback}
                      </span>
                      {m.coaching.betterWay && (
                        <div className="mt-1 text-[var(--ink)]">升级：{m.coaching.betterWay}</div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {stage === 'thinking' && (
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                {scenario.aiRoleZh}正在回复…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Suggested quick replies */}
          {lastAssistantMsg?.suggestedReplies && lastAssistantMsg.suggestedReplies.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-t border-[var(--line)] px-4 py-2.5">
              {lastAssistantMsg.suggestedReplies.map((reply, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void submitUserText(reply)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-left text-xs text-[var(--ink-soft)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                >
                  {reply}
                </button>
              ))}
            </div>
          )}

          {/* Unified Chat Input + Mic */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitUserText(draftInput);
            }}
            className="flex items-center gap-2 border-t border-[var(--line)] p-3.5"
          >
            <button
              type="button"
              onClick={() => void handleMicToggle()}
              aria-label={stage === 'listening' ? '停止语音输入' : '语音输入'}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                stage === 'listening'
                  ? 'border-[var(--warn)] bg-[var(--warn)] text-white'
                  : 'border-[var(--line-strong)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {stage === 'listening' ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={stage === 'listening' ? interimText : draftInput}
              onChange={(e) => setDraftInput(e.target.value)}
              placeholder={stage === 'listening' ? '正在听你说英文…' : '输入英文回复或点击左侧麦克风开口…'}
              className="flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => setShowTranslation((v) => !v)}
              aria-label="切换译文"
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                showTranslation
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              <Languages className="h-4 w-4" />
            </button>
            <button
              type="submit"
              disabled={!draftInput.trim() || stage === 'thinking'}
              className="inline-flex h-10 items-center gap-1 rounded-xl bg-[var(--cta-bg)] px-4 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              发送
            </button>
          </form>
        </section>
      )}

      {/* Stuck Helper Drawer (救场提示) */}
      {showHints && (
        <section className="animate-card-reveal rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink)]">卡壳救场 · 怎么用英文地道接话</span>
            <button
              type="button"
              onClick={() => setShowHints(false)}
              className="text-xs text-[var(--muted)] hover:text-[var(--ink)]"
            >
              收起
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRequestHints();
            }}
            className="mt-2.5 flex gap-2"
          >
            <input
              type="text"
              value={hintIntent}
              onChange={(e) => setHintIntent(e.target.value)}
              placeholder="输入你想表达的中文意思（留空则直接根据对方上一句给建议）"
              className="flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={loadingHints}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-50"
            >
              {loadingHints && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              帮我组织
            </button>
          </form>

          <div className="mt-3 space-y-2">
            {(dynamicHints ?? scenario.usefulPhrases).map((phrase, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--ink)]">{phrase.en}</div>
                  {phrase.zh && <div className="mt-0.5 text-xs text-[var(--muted)]">{phrase.zh}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void playAssistantLine(phrase.en, false)}
                    aria-label="先听发音"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void submitUserText(phrase.en)}
                    className="rounded-lg bg-[var(--cta-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
                  >
                    直接说这句
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
