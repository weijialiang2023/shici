import { db, type ShiciDatabase } from '../db/database';
import type { CalibrationSample, Subject, VocabBandsData, WordProgress } from '../types/vocab';

const BANDS_META_KEY = 'vocabBandsCache';
const DAY_MS = 24 * 60 * 60 * 1000;

let memCache: VocabBandsData | null = null;
let loadPromise: Promise<VocabBandsData | null> | null = null;

function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.replace(/^\.?\//, '');
  return `${normalizedBase}${cleanRel}`;
}

export async function loadVocabBands(database: ShiciDatabase = db): Promise<VocabBandsData | null> {
  if (memCache) return memCache;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const cached = await database.appMeta.get(BANDS_META_KEY);
      if (cached?.value && typeof cached.value === 'object') {
        const parsed = cached.value as VocabBandsData;
        if (parsed.english?.wordBand && parsed.wenyan?.wordBand) {
          memCache = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore IndexedDB cache read error
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      loadPromise = null;
      return null;
    }

    try {
      const res = await fetch(assetUrl('data/vocab-bands.json'));
      if (!res.ok) return null;
      const data = (await res.json()) as VocabBandsData;
      if (data?.english?.wordBand && data?.wenyan?.wordBand) {
        memCache = data;
        try {
          await database.appMeta.put({ key: BANDS_META_KEY, value: data });
        } catch {
          // non-fatal
        }
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Continuous memory retention R_i in [0.05, 0.98] computed from SRS state,
 * stability (interval * easeFactor/2.5), time elapsed since last review, lapses, and reps.
 */
export function computeWordRetention(progress: WordProgress, now: Date = new Date()): number {
  if (progress.state === 'learning' && progress.intervalDays <= 0) {
    return progress.lapses > 0 ? 0.12 : 0.25;
  }

  const stabilityDays = Math.max(0.5, progress.intervalDays * (progress.easeFactor / 2.5));
  const lastMs = Date.parse(progress.lastReviewedAt || progress.updatedAt);
  const elapsedDays = Number.isFinite(lastMs) ? Math.max(0, (now.getTime() - lastMs) / DAY_MS) : 0;

  // Exponential forgetting curve with gentle half-life margin matching SM-2 intervals
  const rawDecay = Math.exp((-Math.LN2 * elapsedDays) / (stabilityDays * 1.45));

  const repCap =
    progress.reps <= 1 ? (progress.intervalDays >= 4 ? 0.9 : 0.78) : progress.reps === 2 ? 0.93 : 0.98;
  const lapsePenalty = progress.state === 'mastered' ? 0 : Math.min(0.18, progress.lapses * 0.05);

  return clamp(rawDecay * repCap - lapsePenalty, 0.05, 0.98);
}

export interface BandEstimate {
  band: number;
  label: string;
  totalInBand: number;
  observedCount: number;
  masteryPct: number;
  estimatedKnown: number;
}

export interface VocabularyEstimate {
  subject: Subject;
  estimatedTotal: number;
  rangeLow: number;
  rangeHigh: number;
  marginOfError: number;
  confidencePct: number;
  sampleCount: number;
  measuredKnown: number;
  corpusTotal: number;
  levelLabel: string;
  accuracyTip: string;
  bands: BandEstimate[];
}

interface BandDef {
  band: number;
  label: string;
  difficulty: number;
  basePrior: number;
  size: number;
}

function fitRaschTheta(
  observations: { difficulty: number; successes: number; trials: number }[]
): number {
  const totalTrials = observations.reduce((sum, o) => sum + o.trials, 0);
  if (totalTrials < 3) return 0;

  // Grid + local refinement maximizing regularized Bernoulli log-likelihood
  let bestTheta = 0;
  let bestLL = -Infinity;
  const priorTau = 2.0;

  const evalLL = (theta: number) => {
    let ll = -(theta * theta) / (2 * priorTau);
    for (const o of observations) {
      if (o.trials <= 0) continue;
      const p = clamp(sigmoid(theta - o.difficulty), 1e-4, 1 - 1e-4);
      ll += o.successes * Math.log(p) + (o.trials - o.successes) * Math.log(1 - p);
    }
    return ll;
  };

  for (let t = -2.5; t <= 3.0; t += 0.1) {
    const ll = evalLL(t);
    if (ll > bestLL) {
      bestLL = ll;
      bestTheta = t;
    }
  }
  for (let t = bestTheta - 0.1; t <= bestTheta + 0.1; t += 0.02) {
    const ll = evalLL(t);
    if (ll > bestLL) {
      bestLL = ll;
      bestTheta = t;
    }
  }
  return clamp(bestTheta, -2.5, 3.0);
}

function classifyEnglishLevel(total: number): string {
  if (total >= 6200) return '雅思高阶水平';
  if (total >= 4800) return '六级 / 雅思冲刺水平';
  if (total >= 3600) return '高考优秀 / 四级水平';
  if (total >= 2400) return '高考核心达标';
  return '高中基础夯实期';
}

function classifyWenyanLevel(total: number): string {
  if (total >= 950) return '古籍通读高手';
  if (total >= 600) return '高考文言冲刺水平';
  if (total >= 300) return '课内实词扎实';
  if (total >= 120) return '核心 120 达标';
  return '文言实词入门期';
}

function inferBookBandFallback(bookId: string, subject: Subject): number | null {
  if (subject === 'english') {
    if (bookId === 'gaokao' || bookId === 'zhongkao' || bookId === 'cambridge_pet') return 1;
    if (bookId === 'cet4') return 2;
    if (bookId === 'cet6' || bookId === 'cambridge_ielts') return 3;
    if (bookId === 'ielts' || bookId === 'toefl') return 4;
    return null;
  }
  if (bookId === 'curated' || bookId === 'zhongkao_wenyan') return 1;
  if (bookId === 'wenyan') return 2;
  return null;
}

export function estimateVocabulary(params: {
  subject: Subject;
  progressList: WordProgress[];
  calibrationSamples: CalibrationSample[];
  bandsData: VocabBandsData;
  now?: Date;
}): VocabularyEstimate {
  const { subject, progressList, calibrationSamples, bandsData, now = new Date() } = params;
  const wordBandMap = subject === 'english' ? bandsData.english.wordBand : bandsData.wenyan.wordBand;

  const bandDefs: BandDef[] =
    subject === 'english'
      ? [
          { band: 1, label: '高考核心基础', difficulty: 0.0, basePrior: 0.52, size: bandsData.english.bandSizes['1'] },
          { band: 2, label: '高考进阶 / 四级', difficulty: 0.75, basePrior: 0.36, size: bandsData.english.bandSizes['2'] },
          { band: 3, label: '六级学术词', difficulty: 1.45, basePrior: 0.2, size: bandsData.english.bandSizes['3'] },
          { band: 4, label: '雅思高阶词', difficulty: 2.1, basePrior: 0.12, size: bandsData.english.bandSizes['4'] }
        ]
      : [
          { band: 1, label: '核心必考 120', difficulty: 0.0, basePrior: 0.45, size: bandsData.wenyan.bandSizes['1'] },
          { band: 2, label: '教材精讲 80', difficulty: 0.75, basePrior: 0.3, size: bandsData.wenyan.bandSizes['2'] },
          { band: 3, label: '经典拓展 1000', difficulty: 1.55, basePrior: 0.18, size: bandsData.wenyan.bandSizes['3'] }
        ];

  // Unify evidence: real SRS progress takes priority over calibration samples for any given wordId
  const bandObs = new Map<number, { count: number; retentionSum: number }>();
  for (const def of bandDefs) bandObs.set(def.band, { count: 0, retentionSum: 0 });

  const seenWordIds = new Set<string>();

  for (const p of progressList) {
    const isSubjectMatch =
      subject === 'wenyan'
        ? p.wordId.startsWith('wy_') || p.bookId === 'wenyan' || p.bookId === 'curated'
        : !p.wordId.startsWith('wy_') && p.bookId !== 'wenyan' && p.bookId !== 'curated';
    if (!isSubjectMatch) continue;

    const band = wordBandMap[p.wordId] ?? inferBookBandFallback(p.bookId, subject);
    if (!band || !bandObs.has(band)) continue;
    if (seenWordIds.has(p.wordId)) continue;
    seenWordIds.add(p.wordId);

    const bucket = bandObs.get(band)!;
    bucket.count += 1;
    bucket.retentionSum += computeWordRetention(p, now);
  }

  for (const s of calibrationSamples) {
    if (s.subject !== subject) continue;
    if (seenWordIds.has(s.wordId)) continue;
    const band = wordBandMap[s.wordId] ?? s.band;
    if (!band || !bandObs.has(band)) continue;
    seenWordIds.add(s.wordId);

    const bucket = bandObs.get(band)!;
    bucket.count += 1;
    // Slight anti-guessing attenuation for 4-choice calibration items
    bucket.retentionSum += s.known ? 0.88 : 0.08;
  }

  const totalSamples = seenWordIds.size;

  // Step 1: Fit Rasch latent ability theta to blend empirical-Bayes priors across bands
  const thetaObs = bandDefs.map((def) => {
    const o = bandObs.get(def.band)!;
    return { difficulty: def.difficulty, successes: o.retentionSum, trials: o.count };
  });
  const theta = fitRaschTheta(thetaObs);
  const irtWeight = totalSamples / (totalSamples + 16);

  // Step 2: Beta-Binomial posterior + Finite-Population Correction per band
  const PRIOR_STRENGTH = 12;
  const bandResults: BandEstimate[] = [];
  let sumKnownEst = 0;
  let sumMeasuredKnown = 0;
  let sumVariance = 0;
  let band1Rate = 0.5;
  let band1VarRatio = 0.01;
  let sampledBandsCount = 0;

  for (const def of bandDefs) {
    const o = bandObs.get(def.band)!;
    const n = Math.min(def.size, o.count);
    const k = clamp(o.retentionSum, 0, n);
    if (n > 0) sampledBandsCount += 1;

    const irtPrior = clamp(sigmoid(theta - def.difficulty), 0.06, 0.96);
    const mu = (1 - irtWeight) * def.basePrior + irtWeight * irtPrior;

    const alphaPost = PRIOR_STRENGTH * mu + k;
    const betaPost = PRIOR_STRENGTH * (1 - mu) + (n - k);
    const totalPseudo = alphaPost + betaPost;
    const postRate = alphaPost / totalPseudo;

    const unmeasured = Math.max(0, def.size - n);
    const estInBand = k + unmeasured * postRate;
    const fpc = def.size > 0 ? Math.max(0, 1 - n / def.size) : 0;

    // Posterior variance combining cross-band IRT ability shrinkage + band-specific FPC
    const obsWeight = n / (n + PRIOR_STRENGTH);
    const rateSpread = (1 - obsWeight) * 0.22 + obsWeight * (postRate * (1 - postRate));
    const infoDenom = PRIOR_STRENGTH + 0.28 * totalSamples + n;
    const stabilizedRateVar = rateSpread / (infoDenom + 1);
    const bandVariance = unmeasured * unmeasured * stabilizedRateVar * fpc;

    sumKnownEst += estInBand;
    sumMeasuredKnown += k;
    sumVariance += bandVariance;

    if (def.band === 1) {
      band1Rate = postRate;
      band1VarRatio = stabilizedRateVar * fpc;
    }

    bandResults.push({
      band: def.band,
      label: def.label,
      totalInBand: def.size,
      observedCount: n,
      masteryPct: Math.round(postRate * 100),
      estimatedKnown: Math.round(estInBand)
    });
  }

  let corpusTotal = bandDefs.reduce((s, d) => s + d.size, 0);
  if (subject === 'english') {
    const foundation = bandsData.english.foundationSize;
    corpusTotal += foundation;
    const foundationRate = clamp(0.22 + 0.78 * Math.pow(band1Rate, 0.65), 0.25, 0.98);
    sumKnownEst += foundation * foundationRate;
    // Scale foundation uncertainty cleanly from band 1 epistemic uncertainty
    sumVariance += foundation * foundation * band1VarRatio * 0.45;
  }

  const step = subject === 'english' ? 10 : 5;
  const roundToStep = (val: number) => Math.round(val / step) * step;

  const estimatedTotal = Math.max(Math.round(sumMeasuredKnown), roundToStep(sumKnownEst));
  const totalStd = Math.sqrt(Math.max(0, sumVariance));
  const rawMargin = Math.round(1.96 * totalStd);
  const marginOfError = totalSamples >= bandDefs.reduce((s, d) => s + d.size, 0) ? 0 : Math.max(0, roundToStep(rawMargin));

  const rangeLow = Math.max(Math.round(sumMeasuredKnown), estimatedTotal - marginOfError);
  const rangeHigh = Math.min(corpusTotal, estimatedTotal + marginOfError);

  let confidencePct = 0;
  if (totalSamples > 0) {
    const targetRef = subject === 'english' ? 160 : 60;
    const sampleFactor = 1 - Math.exp(-totalSamples / targetRef);
    const breadthFactor = sampledBandsCount / bandDefs.length;
    const precisionFactor = clamp(1 - marginOfError / Math.max(subject === 'english' ? 2800 : 750, estimatedTotal), 0, 1);
    const rawConf = 18 + 52 * sampleFactor + 15 * breadthFactor + 14 * precisionFactor;
    confidencePct = Math.round(clamp(rawConf, 12, 99));
  }

  let accuracyTip = '每天背词或完成 1 分钟精准校准，估算误差将持续收窄。';
  if (totalSamples === 0) {
    accuracyTip = '当前尚无学习样本，可先点击右侧按钮用 1 分钟测出初始词汇量。';
  } else if (sampledBandsCount < bandDefs.length) {
    const missingBand = bandResults.find((b) => b.observedCount === 0);
    if (missingBand) {
      accuracyTip = `「${missingBand.label}」暂无抽样，完成 1 分钟分层校准可显著收窄 ±${marginOfError} 误差区间。`;
    }
  } else if (totalSamples < (subject === 'english' ? 120 : 50)) {
    accuracyTip = `再积累约 ${subject === 'english' ? 120 - totalSamples : 50 - totalSamples} 个词的复习记录，误差可收窄至更精准区间。`;
  } else {
    accuracyTip = `样本已覆盖全部难度层级（${totalSamples} 词），系统正结合你的遗忘曲线实时动态微调。`;
  }

  return {
    subject,
    estimatedTotal,
    rangeLow,
    rangeHigh,
    marginOfError,
    confidencePct,
    sampleCount: totalSamples,
    measuredKnown: Math.round(sumMeasuredKnown),
    corpusTotal,
    levelLabel: subject === 'english' ? classifyEnglishLevel(estimatedTotal) : classifyWenyanLevel(estimatedTotal),
    accuracyTip,
    bands: bandResults
  };
}
