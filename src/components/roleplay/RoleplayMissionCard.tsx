import { Check, CheckCircle2, ChevronDown, Clock, Target, Zap } from 'lucide-react';
import type { RoleplayScenario, RoleplayTrainingSettings } from '../../types/roleplay';
import { formatClock } from './roleplayRoomHelpers';

interface RoleplayMissionCardProps {
  scenario: RoleplayScenario;
  training: RoleplayTrainingSettings;
  completedGoals: number[];
  elapsedSec: number;
  targetDurationSec: number;
  effectiveUserTurns: number;
  targetTurns: number;
  isWrappingUp: boolean;
  autoEnding: boolean;
  twistTriggered: boolean;
  challengeWords: string[];
  usedWords: string[];
  showGoals: boolean;
  reportDoneMsg: string | null;
  onToggleGoals: () => void;
}

export function RoleplayMissionCard({
  scenario,
  training,
  completedGoals,
  elapsedSec,
  targetDurationSec,
  effectiveUserTurns,
  targetTurns,
  isWrappingUp,
  autoEnding,
  twistTriggered,
  challengeWords,
  usedWords,
  showGoals,
  reportDoneMsg,
  onToggleGoals
}: RoleplayMissionCardProps) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
        <span>AI 模拟对话 · 非真人（仅供口语练习）</span>
        {reportDoneMsg && <span className="text-[var(--ok)]">{reportDoneMsg}</span>}
      </div>
      <button
        type="button"
        aria-expanded={showGoals}
        onClick={onToggleGoals}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
            <Target className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            沟通目标 {completedGoals.length}/{scenario.goals.length}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--ink-soft)] tabular-nums">
            <Clock className="h-3 w-3 text-[var(--muted)]" aria-hidden="true" />
            {formatClock(elapsedSec)} / {formatClock(targetDurationSec)} · 第 {effectiveUserTurns}/{targetTurns} 轮
          </span>
          {isWrappingUp && !autoEnding && (
            <span className="rounded-md bg-[var(--amber)]/15 px-1.5 py-0.5 text-[11px] font-medium text-[var(--amber)]">
              即将收尾
            </span>
          )}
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
              <Zap className="h-3 w-3" aria-hidden="true" />
              {twistTriggered ? '突发状况已触发' : '含突发挑战'}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${showGoals ? 'rotate-180' : ''}`}
          aria-hidden="true"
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
                  {done ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : idx + 1}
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
                    {hit && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                    {w}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
