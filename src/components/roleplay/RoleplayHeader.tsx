import { Crown, Ear, Flag, Gauge, Languages, Shuffle } from 'lucide-react';
import type { RoleplayTrainingSettings } from '../../types/roleplay';

interface RoleplayHeaderProps {
  hasConversationStarted: boolean;
  canPickRandom: boolean;
  training: RoleplayTrainingSettings;
  showTranslations: boolean;
  proLabel: string;
  isPro: boolean;
  onExit: () => void;
  onPickRandom: () => void;
  onToggleBlind: () => void;
  onToggleTranslations: () => void;
  onCycleRate: () => void;
  onOpenReport: () => void;
  onOpenProModal: () => void;
}

export function RoleplayHeader({
  hasConversationStarted,
  canPickRandom,
  training,
  showTranslations,
  proLabel,
  isPro,
  onExit,
  onPickRandom,
  onToggleBlind,
  onToggleTranslations,
  onCycleRate,
  onOpenReport,
  onOpenProModal
}: RoleplayHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          ← 场景列表
        </button>
        {!hasConversationStarted && canPickRandom && (
          <button
            type="button"
            onClick={onPickRandom}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--raised)]"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            换一个
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={training.blindListening}
          onClick={onToggleBlind}
          className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium ${
            training.blindListening
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
          }`}
        >
          <Ear className="h-3.5 w-3.5" aria-hidden="true" />
          盲听
        </button>

        <button
          type="button"
          aria-pressed={showTranslations}
          onClick={onToggleTranslations}
          className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-xs ${
            showTranslations
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
          }`}
        >
          <Languages className="h-3.5 w-3.5" aria-hidden="true" />
          译文
        </button>

        <button
          type="button"
          onClick={onCycleRate}
          aria-label="切换朗读语速"
          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink-soft)] tabular-nums"
        >
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          {training.speechRate}x
        </button>

        <button
          type="button"
          onClick={onOpenReport}
          aria-label="举报"
          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink-soft)] hover:text-[var(--warn)]"
        >
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          举报
        </button>

        <button
          type="button"
          onClick={onOpenProModal}
          className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium tabular-nums ${
            isPro
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
          }`}
        >
          <Crown className="h-3.5 w-3.5" aria-hidden="true" />
          {proLabel}
        </button>
      </div>
    </div>
  );
}
