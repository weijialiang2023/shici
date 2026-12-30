import { useEffect, useState } from 'react';
import { Check, Flag, Loader2, X } from 'lucide-react';
import { submitWordFeedback, type WordFeedbackCategory } from '../lib/telemetry';

interface WordFeedbackModalProps {
  open: boolean;
  wordId: string;
  wordText: string;
  bookId: string;
  subject: 'english' | 'wenyan';
  onClose: () => void;
}

const CATEGORIES: { id: WordFeedbackCategory; label: string }[] = [
  { id: 'meaning', label: '释义有误' },
  { id: 'example', label: '例句 / 出处问题' },
  { id: 'phonetic', label: '音标 / 读音问题' },
  { id: 'other', label: '其他建议' }
];

export function WordFeedbackModal({
  open,
  wordId,
  wordText,
  bookId,
  subject,
  onClose
}: WordFeedbackModalProps) {
  const [category, setCategory] = useState<WordFeedbackCategory>('meaning');
  const [note, setNote] = useState('');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMode, setDoneMode] = useState<'cloud' | 'local' | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategory('meaning');
    setNote('');
    setDoneMode(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await submitWordFeedback({
        wordId,
        wordText,
        bookId,
        subject,
        category,
        note,
        contact
      });
      setDoneMode(res.mode);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="词条纠错"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              词条纠错 · {wordText}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {doneMode ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ok)]/15 text-[var(--ok)]">
              <Check className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-[var(--ink)]">
                {doneMode === 'cloud' ? '已收到你的纠错反馈' : '已保存在本机队列'}
              </p>
              <p className="text-xs leading-relaxed text-[var(--muted)]">
                核实采纳后我们会尽快修正词库；若留下了邮箱，将赠送 7 天拾词 Pro 体验。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] w-full rounded-xl bg-[var(--cta-bg)] text-sm font-medium text-[var(--cta-ink)]"
            >
              返回背词
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={category === item.id}
                  onClick={() => setCategory(item.id)}
                  className={`min-h-[40px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                    category === item.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="shici-fb-note" className="text-xs text-[var(--muted)]">
                补充说明（可选）
              </label>
              <textarea
                id="shici-fb-note"
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：该义项在课本中的准确解释或正确出处…"
                className="mt-1.5 w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>

            <div>
              <label htmlFor="shici-fb-contact" className="text-xs text-[var(--muted)]">
                联系邮箱（可选，采纳送 7 天 Pro）
              </label>
              <input
                id="shici-fb-contact"
                type="text"
                maxLength={120}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="your@email.com"
                className="mt-1.5 min-h-[40px] w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] text-sm font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              提交纠错
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
