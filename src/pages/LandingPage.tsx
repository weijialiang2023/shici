import { useEffect, useState } from 'react';
import { Monitor, Moon, Smartphone, Sun } from 'lucide-react';
import { getLegalPageUrl, IOS_APP_STORE_URL, SITE_DOMAIN } from '../lib/siteConfig';
import { trackProductEvent } from '../lib/telemetry';
import { applyTheme } from '../lib/theme';

interface LandingPageProps {
  onEnterApp: () => void;
}

const CORE_BOOKS: { title: string; count: string }[] = [
  { title: '初中英语 1600', count: '1,600' },
  { title: '中考文言实词 80', count: '80' },
  { title: '高中英语 3500', count: '3,663' },
  { title: '文言实词精讲 120', count: '120' },
  { title: '高中文言重点字词 1200', count: '1,200' }
];

const ADVANCED_BOOKS: { title: string; count: string }[] = [
  { title: '剑桥 KET / PET 核心词', count: '1,500' },
  { title: '雅思核心交叉词', count: '1,512' },
  { title: '雅思必背全库', count: '3,426' },
  { title: '托福学术核心词', count: '1,081' },
  { title: '四级核心词汇', count: '1,162' },
  { title: '六级进阶词汇', count: '1,228' }
];

const FEATURES: { index: string; title: string; description: string }[] = [
  {
    index: '01',
    title: '英语多形式英译中',
    description: '按掌握度在看词选义、语境判义、听音辨义与重点英译中之间切换，翻面高亮高考高频熟词生义。'
  },
  {
    index: '02',
    title: '文言实词字源脉络',
    description: '核心文言实词配「本义 → 引申义」脉络与课内出处，一词多义按义项独立记录掌握度。'
  },
  {
    index: '03',
    title: '防断档间隔重复',
    description: '每次评分自动计算下次复习时间；断档几天积压词自动平滑分摊，离线状态依然流畅刷词。'
  }
];

function getInitialDark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export function LandingPage({ onEnterApp }: LandingPageProps) {
  const [isDark, setIsDark] = useState<boolean>(getInitialDark);
  const [specimen, setSpecimen] = useState<'english' | 'wenyan'>('english');
  const [revealed, setRevealed] = useState(false);
  const [showIosNote, setShowIosNote] = useState(false);

  useEffect(() => {
    trackProductEvent('landing_visit');
  }, []);

  function handleToggleTheme() {
    const next = isDark ? 'light' : 'dark';
    applyTheme(next);
    setIsDark(!isDark);
  }

  function handleSwitchSpecimen(next: 'english' | 'wenyan') {
    setSpecimen(next);
    setRevealed(false);
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--bg)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between px-5 sm:px-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-[var(--ink)] transition-opacity hover:opacity-80"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ink)] font-serif-display text-base font-semibold text-[var(--bg)]">
              拾
            </span>
            <span className="text-base font-semibold tracking-tight">拾词</span>
            <span className="hidden text-xs text-[var(--muted)] sm:inline">{SITE_DOMAIN}</span>
          </a>

          <nav aria-label="官网导航" className="flex items-center gap-1 sm:gap-2">
            <a
              href="#features"
              className="hidden min-h-[36px] items-center rounded-lg px-3 text-sm text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)] md:inline-flex"
            >
              核心设计
            </a>
            <a
              href="#books"
              className="hidden min-h-[36px] items-center rounded-lg px-3 text-sm text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)] md:inline-flex"
            >
              词书
            </a>
            <a
              href="#ios"
              className="hidden min-h-[36px] items-center rounded-lg px-3 text-sm text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)] md:inline-flex"
            >
              iOS App
            </a>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="切换深浅色主题"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={onEnterApp}
              className="ml-1 inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[var(--cta-bg)] px-4 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.98]"
            >
              打开网页版
            </button>
          </nav>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="mx-auto max-w-[1080px] px-5 pb-16 pt-12 sm:px-8 sm:pb-24 sm:pt-20 lg:pb-24 lg:pt-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy */}
            <div className="min-w-0 lg:col-span-7">
              <h1 className="font-serif-display text-balance text-[2.25rem] font-semibold leading-[1.18] tracking-tight text-[var(--ink)] sm:text-[3.1rem] lg:text-[3.4rem]">
                把英语和文言实词，
                <br />
                背进长期记忆。
              </h1>
              <p className="mt-5 max-w-[38rem] text-base leading-relaxed text-[var(--ink-soft)] sm:text-[1.0625rem]">
                面向初高中生的双科背词工具。
                <br className="hidden sm:inline" />
                电脑打开网页即用，手机装 iOS App，进度自动同步。
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[var(--cta-bg)] px-6 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.98]"
                >
                  打开网页版
                </button>
                <a
                  href="#ios"
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-6 text-sm font-medium text-[var(--ink)] transition-[transform,background-color] duration-150 ease-out hover:bg-[var(--raised)] active:scale-[0.98]"
                >
                  获取 iOS App
                </a>
              </div>

              <dl className="mt-10 grid max-w-[30rem] grid-cols-3 gap-4 border-t border-[var(--line)] pt-6 sm:gap-6">
                <div>
                  <dt className="text-xs text-[var(--muted)]">免费内置词书</dt>
                  <dd className="mt-1 whitespace-nowrap font-serif-display text-xl font-semibold text-[var(--ink)] tabular-nums sm:text-2xl">
                    11 本
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--muted)]">双科词条总数</dt>
                  <dd className="mt-1 whitespace-nowrap font-serif-display text-xl font-semibold text-[var(--ink)] tabular-nums sm:text-2xl">
                    16,572
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--muted)]">账号实时同步</dt>
                  <dd className="mt-1 whitespace-nowrap font-serif-display text-lg font-semibold text-[var(--ink)] sm:text-2xl">
                    Web + iOS
                  </dd>
                </div>
              </dl>
            </div>

            {/* Right Interactive Card Specimen */}
            <div className="min-w-0 lg:col-span-5">
              <div
                role="tablist"
                aria-label="切换示例词卡"
                className="mb-3 inline-flex rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={specimen === 'english'}
                  onClick={() => handleSwitchSpecimen('english')}
                  className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition-colors ${
                    specimen === 'english'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  英语词卡
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={specimen === 'wenyan'}
                  onClick={() => handleSwitchSpecimen('wenyan')}
                  className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition-colors ${
                    specimen === 'wenyan'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  文言实词卡
                </button>
              </div>

              <article
                className="flex min-h-[332px] flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7"
                aria-live="polite"
              >
                {specimen === 'english' ? (
                  <div>
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span>高中英语 3500</span>
                      <span>熟词生义</span>
                    </div>

                    <div className="mt-6">
                      <h2 className="font-serif-display text-4xl font-semibold tracking-tight text-[var(--ink)]">
                        address
                      </h2>
                      <p className="mt-1.5 font-mono text-sm text-[var(--muted)]">/əˈdres/</p>
                    </div>

                    {revealed ? (
                      <div className="mt-6 space-y-3 border-t border-[var(--line)] pt-5 animate-card-reveal">
                        <div className="flex items-baseline gap-2.5 text-sm">
                          <span className="shrink-0 text-xs text-[var(--muted)]">熟义</span>
                          <span className="text-[var(--ink-soft)]">n. 地址；通信处</span>
                        </div>
                        <div className="rounded-xl bg-[var(--accent-soft)] px-3.5 py-2.5">
                          <div className="text-xs font-medium text-[var(--accent)]">考场生义</div>
                          <div className="mt-0.5 text-sm font-medium text-[var(--ink)]">
                            v. 处理，解决；向……发表演说
                          </div>
                        </div>
                        <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
                          The school is taking steps to address the shortage of lab equipment.
                        </p>
                      </div>
                    ) : (
                      <p className="mt-8 text-sm leading-relaxed text-[var(--muted)]">
                        先在心里回忆常见释义与考场引申义，再点击下方按钮核对。
                      </p>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span>文言实词精讲 120</span>
                      <span>字源脉络</span>
                    </div>

                    <div className="mt-6 flex items-baseline gap-4">
                      <h2 className="font-serif-display text-5xl font-semibold leading-none text-[var(--ink)]">
                        兵
                      </h2>
                      <span className="text-xs text-[var(--muted)]">
                        甲骨文像双手持斧钺之形
                      </span>
                    </div>

                    {revealed ? (
                      <div className="mt-6 border-t border-[var(--line)] pt-5 animate-card-reveal">
                        <div className="text-xs text-[var(--muted)]">本义</div>
                        <div className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                          兵器、武器
                        </div>

                        <div className="mt-3 ml-1.5 space-y-3 border-l border-[var(--line-strong)] pl-4">
                          <div className="relative">
                            <span
                              aria-hidden="true"
                              className="absolute -left-4 top-2.5 h-px w-3 bg-[var(--line-strong)]"
                            />
                            <div className="text-xs text-[var(--accent)]">持兵器的人</div>
                            <div className="text-sm font-medium text-[var(--ink)]">士兵、军队</div>
                            <div className="mt-0.5 text-xs text-[var(--muted)]">
                              必以长安君为质，兵乃出《触龙说赵太后》
                            </div>
                          </div>
                          <div className="relative">
                            <span
                              aria-hidden="true"
                              className="absolute -left-4 top-2.5 h-px w-3 bg-[var(--line-strong)]"
                            />
                            <div className="text-xs text-[var(--accent)]">使用兵器的行动</div>
                            <div className="text-sm font-medium text-[var(--ink)]">战争、军事</div>
                            <div className="mt-0.5 text-xs text-[var(--muted)]">
                              兵者，国之大事《孙子兵法》
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-8 text-sm leading-relaxed text-[var(--muted)]">
                        先想一想「兵」的造字本义，以及课内常见的两类引申义。
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-6 pt-2">
                  <button
                    type="button"
                    onClick={() => setRevealed((prev) => !prev)}
                    className={`flex min-h-[44px] w-full items-center justify-center rounded-xl text-sm font-medium transition-[transform,background-color,color,opacity] duration-150 ease-out active:scale-[0.985] ${
                      revealed
                        ? 'border border-[var(--line-strong)] bg-[var(--bg)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
                        : 'bg-[var(--cta-bg)] text-[var(--cta-ink)] hover:opacity-90'
                    }`}
                  >
                    {revealed ? '收起解析' : '显示释义'}
                  </button>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          className="border-t border-[var(--line)] bg-[var(--surface)]/55 py-16 sm:py-24"
        >
          <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
            <h2 className="font-serif-display text-balance text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">
              为考试场景打磨的每一张词卡
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
              {FEATURES.map((item) => (
                <div key={item.index} className="border-t border-[var(--line-strong)] pt-5">
                  <div className="font-mono text-xs text-[var(--accent)] tabular-nums">
                    {item.index}
                  </div>
                  <h3 className="mt-3 text-lg font-semibold tracking-tight text-[var(--ink)]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Books */}
        <section id="books" className="border-t border-[var(--line)] py-16 sm:py-24">
          <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
            <div className="max-w-xl">
              <h2 className="font-serif-display text-balance text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">
                11 本词书，全部免费
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)] sm:text-base">
                覆盖初中、高考、文言实词与拓展进阶，不锁词库。
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-14">
              <div>
                <h3 className="border-b border-[var(--line-strong)] pb-2.5 text-sm font-semibold text-[var(--ink)]">
                  初高中核心
                </h3>
                <ul className="divide-y divide-[var(--line)]">
                  {CORE_BOOKS.map((book) => (
                    <li
                      key={book.title}
                      className="flex items-center justify-between gap-4 py-3.5 text-sm"
                    >
                      <span className="text-[var(--ink)]">{book.title}</span>
                      <span className="shrink-0 text-[var(--muted)] tabular-nums">
                        {book.count} 词
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="border-b border-[var(--line-strong)] pb-2.5 text-sm font-semibold text-[var(--ink)]">
                  拓展进阶
                </h3>
                <ul className="divide-y divide-[var(--line)]">
                  {ADVANCED_BOOKS.map((book) => (
                    <li
                      key={book.title}
                      className="flex items-center justify-between gap-4 py-3.5 text-sm"
                    >
                      <span className="text-[var(--ink)]">{book.title}</span>
                      <span className="shrink-0 text-[var(--muted)] tabular-nums">
                        {book.count} 词
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-8">
              <button
                type="button"
                onClick={onEnterApp}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-5 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--raised)]"
              >
                在网页版中切换词书
              </button>
            </div>
          </div>
        </section>

        {/* Web x iOS */}
        <section
          id="ios"
          className="border-t border-[var(--line)] bg-[var(--surface)]/55 py-16 sm:py-24"
        >
          <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
            <h2 className="font-serif-display text-balance text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">
              电脑端打开网页，手机端用 iOS App
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Desktop Web */}
              <div className="flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--raised)] text-[var(--ink)]">
                    <Monitor className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-lg font-semibold text-[var(--ink)]">
                    电脑网页端（{SITE_DOMAIN}）
                  </h3>
                  <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                    <li>免下载即开即用，大屏复习更从容</li>
                    <li>支持 Space、1–4、R 全键盘高效刷词</li>
                    <li>可生成 A4 考前错词诊断卷直接打印</li>
                  </ul>
                </div>

                <div className="mt-8">
                  <button
                    type="button"
                    onClick={onEnterApp}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--cta-bg)] px-5 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.98]"
                  >
                    打开网页版
                  </button>
                </div>
              </div>

              {/* iOS Native App */}
              <div className="flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-lg font-semibold text-[var(--ink)]">
                    iPhone / iPad 原生 App（仅支持 iOS 16+）
                  </h3>
                  <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                    <li>单手碎片时间交互与系统触感反馈</li>
                    <li>内置完整词库缓存，通勤断网照常背词</li>
                    <li>与网页端共用账号并支持 Apple 内购</li>
                  </ul>
                </div>

                <div className="mt-8 space-y-3">
                  {IOS_APP_STORE_URL ? (
                    <a
                      href={IOS_APP_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-5 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--raised)]"
                    >
                      前往 App Store 下载
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowIosNote((prev) => !prev)}
                      aria-expanded={showIosNote}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-5 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--raised)]"
                    >
                      App Store 上架准备中
                    </button>
                  )}

                  {showIosNote && !IOS_APP_STORE_URL && (
                    <div className="rounded-xl bg-[var(--bg)] px-4 py-3 text-xs leading-relaxed text-[var(--ink-soft)] animate-card-reveal">
                      <p>
                        拾词 iOS 原生版（iOS 16+）正在进行 App Store 提审准备，上架后可在此直接跳转下载。现在你可以先在网页版开始背词，后续登录同一账号进度自动同步。
                      </p>
                      <button
                        type="button"
                        onClick={onEnterApp}
                        className="mt-2 font-medium text-[var(--accent)] underline underline-offset-4"
                      >
                        先用网页版体验
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--line)] py-8">
        <div className="mx-auto flex max-w-[1080px] flex-col items-start justify-between gap-4 px-5 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--ink)]">拾词</span>
            <span>{SITE_DOMAIN}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href={getLegalPageUrl('privacy')}
              className="transition-colors hover:text-[var(--ink)]"
            >
              隐私政策
            </a>
            <a
              href={getLegalPageUrl('terms')}
              className="transition-colors hover:text-[var(--ink)]"
            >
              服务条款
            </a>
            <a
              href={getLegalPageUrl('support')}
              className="transition-colors hover:text-[var(--ink)]"
            >
              技术支持
            </a>
            <button
              type="button"
              onClick={onEnterApp}
              className="font-medium text-[var(--ink)] transition-opacity hover:opacity-75"
            >
              打开网页版
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
