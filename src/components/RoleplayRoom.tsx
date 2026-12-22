import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Flag,
  KeyRound,
  Languages,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2
} from 'lucide-react';
import type {
  RoleplayApiConfig,
  RoleplayMessage,
  RoleplayScenario,
  RoleplaySessionSummary
} from '../types/roleplay';
import { isApiConfigReady } from '../lib/roleplayConfig';
import {
  evaluateRoleplaySession,
  findUsedChallengeWords,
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
  challengeWords: string[];
  onOpenApiModal: () => void;
  onExitToScenarios: () => void;
  onExitToStudy?: () => void;
}

export function RoleplayRoom({
  scenario,
  config,
  challengeWords,
  onOpenApiModal,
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<RoleplaySessionSummary | null>(null);

  const speechRef = useRef<BrowserSpeechSession | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const apiReady = isApiConfigReady(config);
  const speechSupported = isBrowserSpeechRecognitionSupported();
  const userTurns = useMemo(() => messages.filter((m) => m.role === 'user').length, [messages]);
  const usedWords = useMemo(
    () => findUsedChallengeWords(messages, challengeWords),
    [challengeWords, messages]
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, thinking]);

  useEffect(() => {
    if (config.autoSpeak) {
      void speakRoleplayLine(scenario.openingLine, config.speechRate ?? 0.94);
    }
    return () => {
      speechRef.current?.abort();
      stopRoleplayVoice();
    };
  }, [config.autoSpeak, config.speechRate, scenario.openingLine]);

  const sendText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || thinking) return;
      if (!apiReady) {
        setErrorMsg('请先点击右上角「配置 API」填写密钥后再对话。');
        onOpenApiModal();
        return;
      }

      setErrorMsg(null);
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
          challengeWords
        });

        const aiMsg: RoleplayMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          translation: res.translation,
          timestamp: Date.now()
        };

        setMessages((prev) =>
          prev
            .map((m) => (m.id === userMsg.id && res.coaching ? { ...m, coaching: res.coaching } : m))
            .concat(aiMsg)
        );

        if (config.autoSpeak) {
          void speakRoleplayLine(res.reply, config.speechRate ?? 0.94);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '发送失败，请重试。');
      } finally {
        setThinking(false);
      }
    },
    [apiReady, challengeWords, config, messages, onOpenApiModal, scenario, thinking]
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
        challengeWords
      });
      setSummary(res);
    } catch (err) {
      const missed = challengeWords.filter((w) => !usedWords.includes(w));
      setSummary({
        overallScore: 80,
        fluencyNote: `完成 ${userTurns} 轮对话，已运用 ${usedWords.length} / ${challengeWords.length} 个目标词。`,
        usedWords,
        missedWords: missed,
        upgrades: [],
        nextTip: err instanceof Error ? `未能拉取 AI 点评：${err.message}` : '可在下次对话中继续尝试未用到的词。'
      });
    } finally {
      setReviewing(false);
    }
  }

  function handleRestart() {
    speechRef.current?.abort();
    stopRoleplayVoice();
    setSummary(null);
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
  }

  if (summary) {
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
            <div>
              <span className="text-xs font-medium text-[var(--accent)]">用词与表达反馈</span>
              <h2 className="mt-1 text-xl font-semibold text-[var(--ink)]">{scenario.title}</h2>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">{summary.fluencyNote}</p>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-2.5 text-center">
              <div className="text-2xl font-semibold text-[var(--ink)] tabular-nums">{summary.overallScore}</div>
              <div className="text-xs text-[var(--muted)]">表达评分</div>
            </div>
          </div>

          {/* Vocabulary usage breakdown */}
          {challengeWords.length > 0 && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                <div className="text-xs font-medium text-[var(--ok)]">
                  本轮已用出（{summary.usedWords.length}）
                </div>
                {summary.usedWords.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {summary.usedWords.map((w) => (
                      <span
                        key={w}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok)]/15 px-2.5 py-1 text-xs font-medium text-[var(--ok)]"
                      >
                        <Check className="h-3 w-3" />
                        {w}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--muted)]">本轮暂未用出带练词</p>
                )}
              </div>

              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                <div className="text-xs font-medium text-[var(--amber)]">
                  待继续巩固（{summary.missedWords.length}）
                </div>
                {summary.missedWords.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {summary.missedWords.map((w) => (
                      <span
                        key={w}
                        className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink)]"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--ok)]">目标词全部开口用出！</p>
                )}
              </div>
            </div>
          )}

          {summary.upgrades.length > 0 && (
            <div className="mt-5 space-y-2.5">
              <div className="text-xs font-medium text-[var(--muted)]">地道表达优化</div>
              {summary.upgrades.map((u, i) => (
                <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
                  {u.original && <div className="text-xs text-[var(--muted)] line-through">{u.original}</div>}
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--ink)]">{u.upgraded}</span>
                    <button
                      type="button"
                      onClick={() => void speakRoleplayLine(u.upgraded, config.speechRate ?? 0.94)}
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
            {onExitToStudy && (
              <button
                type="button"
                onClick={onExitToStudy}
                className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
              >
                返回背词
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3.5 pb-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExitToScenarios}
          className="min-h-[44px] text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          ← 返回场景
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTranslations((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-xs text-[var(--ink-soft)]"
          >
            <Languages className="h-3.5 w-3.5" />
            {showTranslations ? '隐藏译文' : '译文'}
          </button>
          <button
            type="button"
            onClick={onOpenApiModal}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-xs text-[var(--ink-soft)]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            API
          </button>
        </div>
      </div>

      {/* Target Challenge Words Strip */}
      {challengeWords.length > 0 && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-[var(--muted)]">试着用出这些词：</span>
            {challengeWords.map((w) => {
              const hit = usedWords.includes(w);
              return (
                <span
                  key={w}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-medium ${
                    hit
                      ? 'bg-[var(--ok)]/15 text-[var(--ok)]'
                      : 'bg-[var(--raised)] text-[var(--ink)]'
                  }`}
                >
                  {hit && <CheckCircle2 className="h-3 w-3" />}
                  {w}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-3.5 py-2.5 text-xs text-[var(--warn)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Dialogue Stream */}
      <div className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="border-b border-[var(--line)] pb-2.5 text-xs text-[var(--muted)]">
          {scenario.title} · 对话角色：{scenario.aiRoleZh}
        </div>

        <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[var(--cta-bg)] text-[var(--cta-ink)]'
                    : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                }`}
              >
                <div className="flex items-start gap-2">
                  <span className="flex-1">{m.content}</span>
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => void speakRoleplayLine(m.content, config.speechRate ?? 0.94)}
                      aria-label="朗读"
                      className="mt-0.5 shrink-0 text-[var(--muted)] hover:text-[var(--ink)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {m.role === 'assistant' && showTranslations && m.translation && (
                  <p className="mt-1.5 border-t border-[var(--line)] pt-1.5 text-xs text-[var(--ink-soft)]">
                    {m.translation}
                  </p>
                )}
              </div>

              {m.role === 'user' && m.coaching?.feedback && (
                <div className="mt-1 max-w-[88%] px-1 text-[11px] text-[var(--muted)]">
                  {m.coaching.feedback}
                  {m.coaching.betterWay && ` · 地道参考：${m.coaching.betterWay}`}
                </div>
              )}
            </div>
          ))}
          {thinking && (
            <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{scenario.aiRoleZh}正在回复…</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendText(draftInput);
          }}
          className="flex items-center gap-2 border-t border-[var(--line)] pt-3"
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
            placeholder={listening ? '正在听写英语…' : '用英文回答，尽量带上上面的词汇'}
            className="min-h-[44px] flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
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
              {reviewing ? '正在生成用词反馈…' : '结束对话并查看用词反馈'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
