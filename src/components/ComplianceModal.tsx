import { useEffect, useState } from 'react';
import { BookOpenCheck, FileText, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import {
  ageGroupLabel,
  loadCompliancePrefs,
  loadSafetyReports,
  revokeVoiceConsent,
  saveCompliancePrefs,
  type AgeGroup,
  type CompliancePreferences,
  type SafetyReportRecord
} from '../lib/compliance';

export type ComplianceTab = 'sources' | 'privacy' | 'terms' | 'minors';

interface ComplianceModalProps {
  open: boolean;
  initialTab?: ComplianceTab;
  onClose: () => void;
  onPrefsChanged?: (prefs: CompliancePreferences) => void;
}

const TABS: { id: ComplianceTab; label: string; icon: typeof BookOpenCheck }[] = [
  { id: 'sources', label: '来源与许可', icon: BookOpenCheck },
  { id: 'privacy', label: '隐私政策', icon: ShieldCheck },
  { id: 'terms', label: '用户协议', icon: FileText },
  { id: 'minors', label: '未成年人保护', icon: ShieldAlert }
];

const REASON_LABELS: Record<SafetyReportRecord['reason'], string> = {
  inappropriate: '不当/违规内容',
  minor_unsafe: '涉及未成年人不宜内容',
  fact_error: '明显事实/语法误导',
  privacy_leak: '疑似隐私信息泄露',
  other: '其他问题'
};

export function ComplianceModal({
  open,
  initialTab = 'sources',
  onClose,
  onPrefsChanged
}: ComplianceModalProps) {
  const [tab, setTab] = useState<ComplianceTab>(initialTab);
  const [prefs, setPrefs] = useState<CompliancePreferences>(() => loadCompliancePrefs());
  const [reports, setReports] = useState<SafetyReportRecord[]>([]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setPrefs(loadCompliancePrefs());
    setReports(loadSafetyReports());
  }, [initialTab, open]);

  if (!open) return null;

  function updatePrefs(patch: Partial<CompliancePreferences>) {
    const next = saveCompliancePrefs(patch);
    setPrefs(next);
    onPrefsChanged?.(next);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="来源说明、隐私政策与合规设置"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] px-4 py-3 sm:px-5">
          <h2 className="text-sm font-semibold text-[var(--ink)]">来源说明与合规中心</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--line)] px-3 py-2" role="tablist">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs leading-relaxed text-[var(--ink-soft)] sm:p-5 sm:text-sm">
          {tab === 'sources' && (
            <>
              <div className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 p-3.5 text-xs text-[var(--ink)]">
                <div className="font-semibold text-[var(--amber)]">考试品牌无关联声明</div>
                <p className="mt-1">
                  「剑桥 / Cambridge / KET / PET」「雅思 / IELTS」「托福 / TOEFL」均为其各自权利方注册商标。
                  <strong>拾词为独立学习工具，与任何官方考试机构均无隶属、合作、认可或赞助关系。</strong>
                  相关词书名称仅用于说明目标学习阶段。
                </p>
              </div>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">一、词库数据来源与审核现状</h3>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    <strong>文言实词精讲 120 / 中考文言 80</strong>：基于统编教材常见篇目与公版古籍核对（当前 303 个义项已完成机审校验，45 个义项标「待审核」；待语文教师签字终审）。
                  </li>
                  <li>
                    <strong>高中文言重点字词 1200（Unit 7–33）</strong>：源自历史辞书整理，尚未完成商用授权核验与定本补译，全部标记「待审核」，仅开放浏览、不计入测验。
                  </li>
                  <li>
                    <strong>英语 8 本词书（含高中/初中/四六级/雅思/托福/剑桥）</strong>：历史词库汇总整理，部分释义与例句原始授权链待核验；其中 152 条雅思旧模板例句已标记待替换。已移除未证实的「真题高频」宣称。
                  </li>
                  <li>
                    完整清单、开源许可证及商用替换方案见仓库根目录 <code className="font-mono text-xs">SOURCES.md</code>。
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">二、字体、图标与配图</h3>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>字体</strong>：100% 调用操作系统本地字体栈，未内置第三方商业字体或外部字体 CDN。</li>
                  <li><strong>图标</strong>：应用图标为原创绘制；界面矢量图标使用 <code className="font-mono text-xs">lucide-react</code>（ISC）。</li>
                  <li><strong>单词配图</strong>：按需调用 Wikipedia REST 摘要接口（单图遵循 Wikimedia Commons 标明的 CC BY-SA / 公版协议）；用户上传或粘贴的自定义助记图仅保存在本机浏览器 IndexedDB。</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">三、核心开源软件许可证</h3>
                <p>React / ReactDOM（MIT）、Dexie（Apache-2.0）、@supabase/supabase-js（MIT）、Tailwind CSS（MIT）、Vite（MIT）、TypeScript（Apache-2.0）、Tauri（Apache-2.0 / MIT）。</p>
              </section>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">一、本地优先与最小收集原则</h3>
                <p>
                  拾词默认采用<strong>纯本地优先架构</strong>：不注册账号即可使用全部背词、收藏、测验与统计功能，数据仅存储在你的设备浏览器 IndexedDB / localStorage 中。
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">二、可选云端同步与账号</h3>
                <p>
                  仅当你主动登录云端账号时，邮箱地址、学习进度、收藏/错词及学习日志才会同步至 Supabase Postgres 数据库，并通过行级安全策略（RLS）严格限制仅本人可读写。
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">三、麦克风、语音与第三方 AI 接口</h3>
                <p>
                  使用「情景口语」实时语音功能时，应用会在<strong>征得你明确单独同意后</strong>才申请麦克风权限，并将对话音频/转写文本发送至你自己配置选择的第三方 AI 服务商（如阿里云百炼、Gemini、OpenAI 等）。你可以随时在「未成年人保护」页撤回授权。
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">四、你的导出与删除权</h3>
                <p>
                  你随时可以在「统计与设置」页一键<strong>导出 JSON 备份</strong>、<strong>清空全部本地数据</strong>，或在登录状态下执行<strong>删除云端数据并注销账号</strong>。
                </p>
              </section>
            </>
          )}

          {tab === 'terms' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">一、服务说明</h3>
                <p>
                  拾词为辅助背词与口语练习的学习工具。词库中的「待审核」条目仅供浏览参考，不代表最终教学定论或官方考试大纲。
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">二、AI 对话与生成内容免责</h3>
                <p>
                  情景口语功能由大语言模型实时生成，<strong>所有回复均属于 AI 模拟对话（非真人），不构成官方考试评分、法律/医疗或心理咨询建议</strong>。若发现不当内容或事实误导，请点击对话页右上角「举报」。
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">三、用户自带 API Key 责任</h3>
                <p>
                  在自配 API Key（BYOK）模式下，调用上游模型产生的费用、配额与服务商协议责任由 API Key 持有者自行承担。请勿在公开或共享设备上保存高权限密钥。
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--ink)]">四、禁止滥用</h3>
                <p>不得利用本工具或关联接口生成、传播违法违规、危害未成年人身心健康或侵犯他人合法权益的内容。</p>
              </section>
            </>
          )}

          {tab === 'minors' && (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--ink)]">一、年龄确认与监护人同意</h3>
                <p>当前状态：<strong className="text-[var(--ink)]">{ageGroupLabel(prefs.ageGroup)}</strong></p>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ['under14', '未满 14 周岁'],
                    ['teen14to17', '14–17 周岁'],
                    ['adult18plus', '18 周岁及以上']
                  ] as [AgeGroup, string][]).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => updatePrefs({ ageGroup: val })}
                      className={`min-h-[42px] rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                        prefs.ageGroup === val
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {prefs.ageGroup === 'under14' && (
                  <label className="mt-2 flex items-start gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 p-3 text-xs text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={prefs.guardianConsentConfirmed}
                      onChange={(e) =>
                        updatePrefs({
                          guardianConsentConfirmed: e.target.checked,
                          guardianConsentAt: e.target.checked ? new Date().toISOString() : null
                        })
                      }
                      className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>我已告知父母/监护人并获得同意使用拾词学习及（如启用）情景口语练习。</span>
                  </label>
                )}
              </section>

              <section className="space-y-2 border-t border-[var(--line)] pt-4">
                <h3 className="text-sm font-semibold text-[var(--ink)]">二、麦克风与第三方语音授权</h3>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div>
                    <div className="font-medium text-[var(--ink)]">
                      {prefs.voiceUploadConsent ? '已授权开启麦克风并发送至第三方 AI' : '尚未授权语音上传'}
                    </div>
                    {prefs.voiceUploadConsent && prefs.voiceConsentProvider && (
                      <div className="mt-0.5 text-xs text-[var(--muted)]">
                        最近授权服务商：{prefs.voiceConsentProvider}
                      </div>
                    )}
                  </div>
                  {prefs.voiceUploadConsent && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = revokeVoiceConsent();
                        setPrefs(next);
                        onPrefsChanged?.(next);
                      }}
                      className="min-h-[38px] rounded-lg border border-[var(--line-strong)] px-3 py-1.5 text-xs font-medium text-[var(--warn)] hover:bg-[var(--raised)]"
                    >
                      撤回授权
                    </button>
                  )}
                </div>
              </section>

              <section className="space-y-2 border-t border-[var(--line)] pt-4">
                <h3 className="text-sm font-semibold text-[var(--ink)]">三、本地安全举报记录（{reports.length} 条）</h3>
                {reports.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">暂无举报记录。在「情景口语」对话中点击右上角「举报」即可记录不当或误导内容（敏感信息会自动脱敏）。</p>
                ) : (
                  <ul className="space-y-2">
                    {reports.slice(0, 10).map((r) => (
                      <li key={r.id} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--ink)]">{REASON_LABELS[r.reason]}</span>
                          <span className="text-[var(--muted)]">{r.createdAt.slice(0, 10)}</span>
                        </div>
                        <div className="mt-0.5 text-[var(--muted)]">场景：{r.scenarioTitle}</div>
                        {r.note && <div className="mt-1 text-[var(--ink-soft)]">备注：{r.note}</div>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
export default ComplianceModal;
