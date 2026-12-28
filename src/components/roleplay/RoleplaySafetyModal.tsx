import { X } from 'lucide-react';
import type { SafetyReportReason } from '../../lib/compliance';

interface RoleplaySafetyModalProps {
  reportReason: SafetyReportReason;
  reportNote: string;
  onReasonChange: (reason: SafetyReportReason) => void;
  onNoteChange: (note: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function RoleplaySafetyModal({
  reportReason,
  reportNote,
  onReasonChange,
  onNoteChange,
  onClose,
  onSubmit
}: RoleplaySafetyModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="举报对话内容"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--ink)]">举报不当或误导内容</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['inappropriate', '不当/违规内容'],
              ['minor_unsafe', '未成年人不宜'],
              ['fact_error', '明显误导/错误'],
              ['privacy_leak', '隐私信息风险'],
              ['other', '其他']
            ] as [SafetyReportReason, string][]
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onReasonChange(val)}
              className={`min-h-[36px] rounded-lg border px-3 text-xs ${
                reportReason === val
                  ? 'border-[var(--warn)] bg-[var(--warn)]/10 font-medium text-[var(--warn)]'
                  : 'border-[var(--line)] text-[var(--ink-soft)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <textarea
          value={reportNote}
          onChange={(e) => onNoteChange(e.target.value)}
          rows={3}
          placeholder="可选：简要说明遇到的问题（手机号、身份证号会自动脱敏）"
          className="w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] p-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-[var(--line-strong)] px-4 text-xs text-[var(--ink-soft)]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onSubmit}
            className="min-h-[42px] rounded-xl bg-[var(--warn)] px-4 text-xs font-medium text-white"
          >
            提交举报记录
          </button>
        </div>
      </div>
    </div>
  );
}
