import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { RoleplayCategory, RoleplayDifficulty } from '../types/roleplay';

interface CustomScenarioModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (input: {
    title: string;
    category: RoleplayCategory;
    difficulty: RoleplayDifficulty;
    aiRoleZh: string;
    setting: string;
    goals: string[];
    twistZh?: string;
    openingLine?: string;
  }) => void;
}

const CATEGORIES: { id: RoleplayCategory; label: string }[] = [
  { id: 'travel', label: '出行' },
  { id: 'daily', label: '日常' },
  { id: 'campus', label: '校园' },
  { id: 'emergency', label: '应急求助' },
  { id: 'work', label: '面试' }
];

const DIFFICULTIES: { id: RoleplayDifficulty; label: string }[] = [
  { id: 'A2', label: '初阶 A2' },
  { id: 'B1', label: '日常 B1' },
  { id: 'B2', label: '实战 B2' }
];

export function CustomScenarioModal({ open, onClose, onCreate }: CustomScenarioModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RoleplayCategory>('travel');
  const [difficulty, setDifficulty] = useState<RoleplayDifficulty>('B1');
  const [aiRoleZh, setAiRoleZh] = useState('');
  const [setting, setSetting] = useState('');
  const [goalsText, setGoalsText] = useState('');
  const [twistZh, setTwistZh] = useState('');
  const [openingLine, setOpeningLine] = useState('');

  if (!open) return null;

  const canSubmit = title.trim().length > 0 && setting.trim().length > 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const goals = goalsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 3);
    onCreate({
      title: title.trim(),
      category,
      difficulty,
      aiRoleZh: aiRoleZh.trim() || '当地工作人员',
      setting: setting.trim(),
      goals,
      twistZh: twistZh.trim() || undefined,
      openingLine: openingLine.trim() || undefined
    });
    setTitle('');
    setAiRoleZh('');
    setSetting('');
    setGoalsText('');
    setTwistZh('');
    setOpeningLine('');
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="创建自定义外语场景"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--ink)]">自定义真实外语场景</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs text-[var(--muted)]">
          模拟你即将面对的真实海外或全英文场合，设定沟通目标和突发状况提前演练。
        </p>

        <div className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="cs-title" className="block text-xs font-medium text-[var(--muted)]">
              场景名称 *
            </label>
            <input
              id="cs-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="如：伦敦租房看房与押金沟通"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cs-category" className="block text-xs font-medium text-[var(--muted)]">
                分类
              </label>
              <select
                id="cs-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RoleplayCategory)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cs-diff" className="block text-xs font-medium text-[var(--muted)]">
                难度
              </label>
              <select
                id="cs-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as RoleplayDifficulty)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="cs-role" className="block text-xs font-medium text-[var(--muted)]">
              对方角色
            </label>
            <input
              id="cs-role"
              type="text"
              value={aiRoleZh}
              onChange={(e) => setAiRoleZh(e.target.value)}
              placeholder="如：房东 / 航司客服 / 寄宿家庭妈妈"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
            />
          </div>

          <div>
            <label htmlFor="cs-setting" className="block text-xs font-medium text-[var(--muted)]">
              场景背景 *
            </label>
            <textarea
              id="cs-setting"
              rows={2}
              required
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
              placeholder="描述你在什么外语环境里、需要解决什么事"
              className="mt-1 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
            />
          </div>

          <div>
            <label htmlFor="cs-goals" className="block text-xs font-medium text-[var(--muted)]">
              沟通目标（每行 1 条，最多 3 条，选填）
            </label>
            <textarea
              id="cs-goals"
              rows={3}
              value={goalsText}
              onChange={(e) => setGoalsText(e.target.value)}
              placeholder={'确认水电网是否包含在房租内\n询问押金退还条件\n约定签合同时间'}
              className="mt-1 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
            />
          </div>

          <div>
            <label htmlFor="cs-twist" className="block text-xs font-medium text-[var(--muted)]">
              突发状况挑战（选填）
            </label>
            <input
              id="cs-twist"
              type="text"
              value={twistZh}
              onChange={(e) => setTwistZh(e.target.value)}
              placeholder="如：对方临时提出不能做饭或要多收一个月押金"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
            />
          </div>

          <div>
            <label htmlFor="cs-opening" className="block text-xs font-medium text-[var(--muted)]">
              对方英文开场白（选填）
            </label>
            <input
              id="cs-opening"
              type="text"
              value={openingLine}
              onChange={(e) => setOpeningLine(e.target.value)}
              placeholder="留空则使用自然英文问候开场"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="min-h-[44px] rounded-xl bg-[var(--cta-bg)] px-5 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
          >
            创建并保存
          </button>
        </div>
      </form>
    </div>
  );
}
