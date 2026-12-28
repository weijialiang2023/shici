import type { RefObject } from 'react';
import { Eye, Loader2, Phone, Volume2, Zap } from 'lucide-react';
import type { RoleplayMessage, RoleplayScenario } from '../../types/roleplay';

interface RoleplayTranscriptListProps {
  scenario: RoleplayScenario;
  hasConversationStarted: boolean;
  messages: RoleplayMessage[];
  blindListening: boolean;
  revealedIds: Record<string, boolean>;
  showTranslations: boolean;
  streamingAssistant: { id: string; text: string } | null;
  thinking: boolean;
  chatEndRef: RefObject<HTMLDivElement | null>;
  onReplayLine: (text: string) => void;
  onRevealMessage: (id: string) => void;
}

export function RoleplayTranscriptList({
  scenario,
  hasConversationStarted,
  messages,
  blindListening,
  revealedIds,
  showTranslations,
  streamingAssistant,
  thinking,
  chatEndRef,
  onReplayLine,
  onRevealMessage
}: RoleplayTranscriptListProps) {
  return (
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
            const isHiddenByBlind = m.role === 'assistant' && blindListening && !revealedIds[m.id];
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
                      <Zap className="h-3 w-3" aria-hidden="true" />
                      突发状况
                    </div>
                  )}

                  {isHiddenByBlind ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onReplayLine(m.content)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)]"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        再听一遍原声
                      </button>
                      <button
                        type="button"
                        onClick={() => onRevealMessage(m.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        查看原文
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <span className="flex-1">{m.content}</span>
                      {m.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => onReplayLine(m.content)}
                          aria-label="朗读"
                          className="mt-0.5 shrink-0 text-[var(--muted)] hover:text-[var(--ink)]"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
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
                          onClick={() => onReplayLine(m.coaching!.betterWay)}
                          aria-label="朗读地道参考"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--accent)] hover:bg-[var(--raised)]"
                        >
                          <Volume2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {streamingAssistant && (
            <div className="flex flex-col items-start">
              <div className="max-w-[90%] rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg)] px-4 py-2.5 text-sm leading-relaxed text-[var(--ink)]">
                {blindListening ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)]">
                    <Volume2 className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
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
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]" role="status" aria-live="polite">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>{scenario.aiRoleZh}正在听你的语音并思考回复…</span>
        </div>
      )}
      <div ref={chatEndRef} />
    </div>
  );
}
