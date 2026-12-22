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
  KeyRound,
  Languages,
  LifeBuoy,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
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
import { isApiConfigReady } from '../lib/roleplayConfig';
import { UNIVERSAL_REPAIR_PHRASES } from '../lib/roleplayScenarios';
import {
  evaluateRoleplaySession,
  findUsedChallengeWords,
  requestRescueHint,
  sendRoleplayTurn
} from '../lib/roleplayAi';
import {
  isBrowserSpeechRecognitionSupported,
  speakRoleplayLine,
  startBrowserSpeechRecognition,
  stopRoleplayVoice,
  type BrowserSpeechSession
} from '../lib/voiceEngine';

interface RoleplayRoomProps {
  scenario: RoleplayScenario;
  config: RoleplayApiConfig;
  training: RoleplayTrainingSettings;
  challengeWords: string[];
  onUpdateTraining: (patch: Partial<RoleplayTrainingSettings>) => void;
  onOpenApiModal: () => void;
  onCompleteSession?: (scenarioId: string, score: number, goalsCompleted: number, totalGoals: number) => void;
  onExitToScenarios: () => void;
  onExitToStudy?: () => void;
}

const RATE_CYCLE: RoleplaySpeechRate[] = [0.8, 0.95, 1.1];

export function RoleplayRoom({
  scenario,
  config,
  training,
  challengeWords,
  onUpdateTraining,
  onOpenApiModal,
  onCompleteSession,
  onExitToScenarios,
  onExitToStudy
}: RoleplayRoomProps) {
  const [messages, setMessages] = useState<RoleplayMessage[]>(() => [
    {
      id: `init_${Date.now()}`,
      role: 'assistant',
      content: scenario.openingLine,
      translation: scenario.openingTranslation,
      timestamp: Date.now()
    }
  ]);
  const [draftInput, setDraftInput] = useState('');
  const [listening, setListening] = useState(false);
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

  const speechRef = useRef<BrowserSpeechSession | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const apiReady = isApiConfigReady(config);
  const speechSupported = isBrowserSpeechRecognitionSupported();
  const accentLang = scenario.accentLang ?? 'en-US';
  const userTurns = useMemo(() => messages.filter((m) => m.role === 'user').length, [messages]);
  const usedWords = useMemo(
    () => findUsedChallengeWords(messages, challengeWords),
    [challengeWords, messages]
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, thinking, rescueHint]);

  useEffect(() => {
    if (config.autoSpeak) {
      void speakRoleplayLine(scenario.openingLine, training.speechRate, undefined, accentLang);
    }
    return () => {
      speechRef.current?.abort();
      stopRoleplayVoice();
    };
  }, [accentLang, config.autoSpeak, scenario.openingLine, training.speechRate]);

  function cycleRate() {
    const idx = RATE_CYCLE.indexOf(training.speechRate);
    const next = RATE_CYCLE[(idx + 1) % RATE_CYCLE.length];
    onUpdateTraining({ speechRate: next });
  }

  const sendText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || thinking) return;
      if (!apiReady) {
        setErrorMsg('请先点击右上角「API」配置密钥（或让智能体一键配置）后再开始实战对话。');
        onOpenApiModal();
        return;
      }

      setErrorMsg(null);
      setRescueHint(null);
      setDraftInput('');
      const userMsg: RoleplayMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: Date.now()
      };
      const snapshotHistory = [...messages];
      setMessages((prev) => [...prev, userMsg]);
      setThinking(true);

      try {
        const res = await sendRoleplayTurn({
          config,
          scenario,
          history: snapshotHistory,
          userText: text,
          challengeWords,
          difficulty: training.difficulty,
          enableTwist: training.enableTwist,
          twistAlreadyTriggered: twistTriggered
        });

        const firedTwist = Boolean(res.twistTriggered && !twistTriggered);
        if (firedTwist) setTwistTriggered(true);

        if (res.goalsAchieved && res.goalsAchieved.length > 0) {
          setCompletedGoals((prev) => Array.from(new Set([...prev, ...res.goalsAchieved!])).sort((a, b) => a - b));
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

        if (config.autoSpeak) {
          void speakRoleplayLine(res.reply, training.speechRate, undefined, accentLang);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '发送失败，请重试。');
      } finally {
        setThinking(false);
      }
    },
    [
      accentLang,
      apiReady,
      challengeWords,
      config,
      messages,
      onOpenApiModal,
      scenario,
      thinking,
      training.difficulty,
      training.enableTwist,
      training.speechRate,
      twistTriggered
    ]
  );

  function toggleMic() {
    if (listening) {
      speechRef.current?.stop();
      setListening(false);
      return;
    }
    setErrorMsg(null);
    const session = startBrowserSpeechRecognition({
      onInterim: (txt) => setDraftInput(txt),
      onFinal: (txt) => {
        setListening(false);
        void sendText(txt);
      },
      onError: (msg) => {
        setListening(false);
        setErrorMsg(msg);
      },
      onEnd: () => setListening(false)
    });
    if (session) {
      speechRef.current = session;
      setListening(true);
    }
  }

  async function handleRequestRescue() {
    if (rescueLoading) return;
    if (!apiReady) {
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
    speechRef.current?.abort();
    stopRoleplayVoice();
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
    speechRef.current?.abort();
    stopRoleplayVoice();
    setSummary(null);
    setErrorMsg(null);
    setRescueHint(null);
    setCompletedGoals([]);
    setTwistTriggered(false);
    setRevealedIds({});
    setMessages([
      {
        id: `init_${Date.now()}`,
        role: 'assistant',
        content: scenario.openingLine,
        translation: scenario.openingTranslation,
        timestamp: Date.now()
      }
    ]);
  }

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

          {/* 3 Coping Dimensions */}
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

          {/* Scenario Goals Achievement */}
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

          {/* Sentence Upgrades */}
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
                      onClick={() => void speakRoleplayLine(u.upgraded, training.speechRate, undefined, accentLang)}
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

          {/* Takeaway Survival Phrases */}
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
                    onClick={() => void speakRoleplayLine(p.en, training.speechRate, undefined, accentLang)}
                    aria-label="朗读生存句"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Optional Vocab Bonus Breakdown */}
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

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 pb-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExitToScenarios}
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
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Dialogue Stream */}
      <div className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-2.5 text-xs text-[var(--muted)]">
          <span className="truncate">
            {scenario.title} · 对方：{scenario.aiRoleZh}
          </span>
          {scenario.accentLabel && (
            <span className="shrink-0 rounded-md bg-[var(--bg)] px-2 py-0.5 text-[11px]">
              {scenario.accentLabel}
            </span>
          )}
        </div>

        <div className="max-h-[46vh] space-y-3 overflow-y-auto pr-1">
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
                        onClick={() =>
                          void speakRoleplayLine(m.content, training.speechRate, undefined, accentLang)
                        }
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
                          onClick={() =>
                            void speakRoleplayLine(m.content, training.speechRate, undefined, accentLang)
                          }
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

                {m.role === 'user' && m.coaching?.feedback && (
                  <div className="mt-1 max-w-[90%] space-y-0.5 px-1 text-[11px] text-[var(--muted)]">
                    <div>{m.coaching.feedback}</div>
                    {m.coaching.betterWay && (
                      <div className="flex items-center gap-1.5 text-[var(--ink-soft)]">
                        <span>地道参考：{m.coaching.betterWay}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void speakRoleplayLine(
                              m.coaching!.betterWay,
                              training.speechRate,
                              undefined,
                              accentLang
                            )
                          }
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
          {thinking && (
            <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{scenario.aiRoleZh}正在回复…</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* AI Rescue Hint Card (when learner clicked 卡壳求助) */}
        {rescueHint && (
          <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--accent)]">临场救场建议</span>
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
                      onClick={() => void speakRoleplayLine(opt.text, training.speechRate, undefined, accentLang)}
                      aria-label={`朗读${opt.label}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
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
                      onClick={() => void speakRoleplayLine(p.en, training.speechRate, undefined, accentLang)}
                      aria-label="朗读急救句"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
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
            disabled={thinking}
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
            disabled={rescueLoading || thinking}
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

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendText(draftInput);
          }}
          className="flex items-center gap-2 pt-1"
        >
          {speechSupported && (
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? '停止语音输入' : '语音输入'}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                listening
                  ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]'
                  : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}

          <input
            type="text"
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            placeholder={listening ? '正在听写英语…' : '用英文直接应对当前状况…'}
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
