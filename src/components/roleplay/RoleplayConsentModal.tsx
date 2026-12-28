import { X } from 'lucide-react';
import type { AgeGroup } from '../../lib/compliance';
import type { RoleplayApiConfig } from '../../types/roleplay';

interface RoleplayConsentModalProps {
  config: RoleplayApiConfig;
  consentAgeGroup: AgeGroup;
  consentGuardianOk: boolean;
  consentMicOk: boolean;
  onAgeGroupChange: (group: AgeGroup) => void;
  onGuardianChange: (checked: boolean) => void;
  onMicChange: (checked: boolean) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function RoleplayConsentModal({
  config,
  consentAgeGroup,
  consentGuardianOk,
  consentMicOk,
  onAgeGroupChange,
  onGuardianChange,
  onMicChange,
  onClose,
  onConfirm
}: RoleplayConsentModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="语音与第三方 AI 授权确认"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--ink)]">开启麦克风前请确认授权</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
          本次对话为 <strong>AI 模拟对话（非真人）</strong>。开启语音后，麦克风采集的音频或转写文本将发送至你选择的第三方服务商：
          <code className="ml-1 rounded bg-[var(--raised)] px-1 py-0.5 font-mono text-[11px]">
            {config.providerId} ({config.baseUrl || '默认接口'})
          </code>
        </p>
        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--ink)]">请选择使用者年龄段</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['under14', '未满 14 周岁'],
                ['teen14to17', '14–17 周岁'],
                ['adult18plus', '18 周岁及以上']
              ] as [AgeGroup, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onAgeGroupChange(val)}
                className={`min-h-[38px] rounded-lg border px-2 py-1.5 text-xs font-medium ${
                  consentAgeGroup === val
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--line)] text-[var(--ink-soft)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {consentAgeGroup === 'under14' && (
            <label className="flex items-start gap-2 rounded-lg border border-[var(--amber)]/35 bg-[var(--amber)]/10 p-2.5 text-xs text-[var(--ink)]">
              <input
                type="checkbox"
                checked={consentGuardianOk}
                onChange={(e) => onGuardianChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>已获得父母/监护人知情并同意使用语音口语功能。</span>
            </label>
          )}
          <label className="flex items-start gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={consentMicOk}
              onChange={(e) => onMicChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span>我同意开启麦克风，并将本次语音/转写发送至上述第三方 AI 接口用于口语练习。</span>
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-[var(--line-strong)] px-4 text-xs text-[var(--ink-soft)]"
          >
            暂不开启
          </button>
          <button
            type="button"
            disabled={
              !consentMicOk ||
              consentAgeGroup === 'unset' ||
              (consentAgeGroup === 'under14' && !consentGuardianOk)
            }
            onClick={onConfirm}
            className="min-h-[42px] rounded-xl bg-[var(--cta-bg)] px-4 text-xs font-medium text-[var(--cta-ink)] disabled:opacity-40"
          >
            同意并开始语音
          </button>
        </div>
      </div>
    </div>
  );
}
