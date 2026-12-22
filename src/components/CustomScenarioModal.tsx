import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { RoleplayDifficulty, RoleplayScenario } from '../types/roleplay';

interface CustomScenarioModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (scenario: RoleplayScenario) => void;
}

export function CustomScenarioModal({ open, onClose, onCreate }: CustomScenarioModalProps) {
  const [title, setTitle] = useState('');
  const [aiRole, setAiRole] = useState('');
  const [setting, setSetting] = useState('');
  const [missionsText, setMissionsText] = useState('');
  const [openingLine, setOpeningLine] = useState('');
  const [difficulty, setDifficulty] = useState<RoleplayDifficulty>('B1');

  if (!open) return null;

  const canSubmit = title.trim().length > 0 && aiRole.trim().length > 0 && setting.trim().length > 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const missions = missionsText
      .split(/\n|；|;/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    const scenario: RoleplayScenario = {
      id: `custom_${Date.now()}`,
      title: title.trim(),
      category: 'custom',
      difficulty,
      aiRole: aiRole.trim(),
      aiRoleZh: aiRole.trim(),
      userRole: 'Learner',
      setting: setting.trim(),
      missions: missions.length > 0 ? missions : ['自然开启对话并表达核心需求', '完成至少 3 轮真实问答'],
      openingLine:
        openingLine.trim() ||
        `Hi there! Welcome. How can I help you today?`,
      openingTranslation: '你好，欢迎！请问今天有什么可以帮你的？',
      usefulPhrases: [
        { en: 'Could you please repeat that a bit more slowly?', zh: '能麻烦您稍微说慢一点再说一遍吗？' },
        { en: 'What I mean is...', zh: '我的意思是……' },
        { en: 'Thanks so much for your help!', zh: '非常感谢你的帮助！' }
      ],
      recommendedVoice: 'female',
      isCustom: true
    };
    onCreate(scenario);
    setTitle('');
    setAiRole('');
    setSetting('');
    setMissionsText('');
    setOpeningLine('');
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="创建自定义情景对话"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--ink)]">创建自定义真实场景</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="cs-title" className="block text-xs font-medium text-[var(--muted)]">
              场景名称
            </label>
            <input
              id="cs-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：伦敦看房租房 / 社团招新面试"
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cs-role" className="block text-xs font-medium text-[var(--muted)]">
                AI 扮演角色
              </label>
              <input
                id="cs-role"
                type="text"
                required
                value={aiRole}
                onChange={(e) => setAiRole(e.target.value)}
                placeholder="例如：房东 / 社团负责人"
                className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label htmlFor="cs-diff" className="block text-xs font-medium text-[var(--muted)]">
                推荐难度
              </label>
              <select
                id="cs-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as RoleplayDifficulty)}
                className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              >
                <option value="A2">A2 轻松入门</option>
                <option value="B1">B1 日常标准</option>
                <option value="B2">B2 地道流利</option>
                <option value="C1">C1 深度挑战</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="cs-setting" className="block text-xs font-medium text-[var(--muted)]">
              场景背景描述
            </label>
            <textarea
              id="cs-setting"
              required
              rows={2}
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
              placeholder="例如：你在伦敦看一套合租公寓，需要询问房租是否包水电、租期以及室友情况。"
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label htmlFor="cs-missions" className="block text-xs font-medium text-[var(--muted)]">
              沟通目标（每行一条，可选）
            </label>
            <textarea
              id="cs-missions"
              rows={2}
              value={missionsText}
              onChange={(e) => setMissionsText(e.target.value)}
              placeholder={"询问月租是否包含水电网\n确认最短租期和押金退还方式"}
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label htmlFor="cs-opening" className="block text-xs font-medium text-[var(--muted)]">
              AI 英文开场白（可选，留空自动生成）
            </label>
            <input
              id="cs-opening"
              type="text"
              value={openingLine}
              onChange={(e) => setOpeningLine(e.target.value)}
              placeholder="Hi! Thanks for coming by to view the flat. What do you think so far?"
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)]"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
          >
            创建并保存
          </button>
        </div>
      </form>
    </div>
  );
}
