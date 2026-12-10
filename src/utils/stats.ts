import { candidates, getLesson, lessonForKey, grammarName, passages, vocabulary } from '../data';
import type { AttemptLog, Category, WrongRecord } from '../types';
import type { AccStat, LearnerProfile } from './questionGenerator';
import { todayKey } from './text';

export interface DayStat {
  count: number;
  correct: number;
  ms: number;
}
export interface ExamRecord {
  id: string;
  at: number;
  title: string;
  total: number;
  correctCount: number;
  score: number; // 0~100
  durationMs: number;
  byCategory: Record<string, AccStat>;
}
export interface StatsData {
  attempts: AttemptLog[];
  grammar: Record<string, AccStat>;
  vocab: Record<string, AccStat>;
  types: Record<string, AccStat>;
  categories: Record<string, AccStat>;
  pages: Record<string, AccStat>; // "p1:93"
  daily: Record<string, DayStat>;
  totalMs: number;
  exams: ExamRecord[];
  recentKeys: string[];
  recordedIds: string[];
}
export const emptyStats = (): StatsData => ({
  attempts: [],
  grammar: {},
  vocab: {},
  types: {},
  categories: {},
  pages: {},
  daily: {},
  totalMs: 0,
  exams: [],
  recentKeys: [],
  recordedIds: [],
});

const MAX_ATTEMPTS = 3000;
const MAX_IDS = 800;

function bump(map: Record<string, AccStat>, key: string, correct: boolean): Record<string, AccStat> {
  const p = map[key] ?? { attempts: 0, correct: 0 };
  return { ...map, [key]: { attempts: p.attempts + 1, correct: p.correct + (correct ? 1 : 0) } };
}

/**
 * 풀이 1건을 통계에 반영 (순수 함수).
 * attemptId가 이미 기록되어 있으면 아무것도 바꾸지 않는다 → 중복 채점으로 통계가 늘지 않는다.
 */
export function applyAttempt(s: StatsData, log: AttemptLog, attemptId: string, ms = 0): StatsData {
  if (s.recordedIds.includes(attemptId)) return s;
  const ok = log.correct;
  let grammar = s.grammar;
  for (const g of new Set(log.grammarKeys)) grammar = bump(grammar, g, ok);
  let vocab = s.vocab;
  for (const v of new Set(log.vocabIds ?? [])) vocab = bump(vocab, v, ok);
  const day = todayKey(new Date(log.at));
  const d = s.daily[day] ?? { count: 0, correct: 0, ms: 0 };
  const spent = Math.max(0, Math.min(ms, 5 * 60 * 1000));
  return {
    ...s,
    attempts: [log, ...s.attempts].slice(0, MAX_ATTEMPTS),
    grammar,
    vocab,
    types: bump(s.types, log.type, ok),
    categories: bump(s.categories, log.category, ok),
    pages: log.passageId && log.page ? bump(s.pages, `${log.passageId}:${log.page}`, ok) : s.pages,
    daily: { ...s.daily, [day]: { count: d.count + 1, correct: d.correct + (ok ? 1 : 0), ms: d.ms + spent } },
    totalMs: s.totalMs + spent,
    recentKeys: [log.key, ...s.recentKeys.filter((k) => k !== log.key)].slice(0, 150),
    recordedIds: [attemptId, ...s.recordedIds].slice(0, MAX_IDS),
  };
}

export const accuracy = (a?: AccStat) => (a && a.attempts ? a.correct / a.attempts : 0);
export const pct = (x: number) => Math.round(x * 100);

export function totals(s: StatsData) {
  const all = Object.values(s.categories).reduce(
    (t, a) => ({ attempts: t.attempts + a.attempts, correct: t.correct + a.correct }),
    { attempts: 0, correct: 0 },
  );
  const today = s.daily[todayKey()] ?? { count: 0, correct: 0, ms: 0 };
  return { ...all, accuracy: accuracy(all), today, totalMs: s.totalMs };
}

/** 문제 생성기에 넘길 학습자 정보 */
export function toProfile(s: StatsData, records: Record<string, WrongRecord>): LearnerProfile {
  const wrongKeys: Record<string, number> = {};
  for (const r of Object.values(records)) if (!r.mastered) wrongKeys[r.key] = r.wrongCount;
  return { grammarStats: s.grammar, vocabStats: s.vocab, categoryStats: s.categories, wrongKeys, recentKeys: s.recentKeys };
}

// ───────────────────────── 진행률 ─────────────────────────
export interface ViewedState {
  vocab: string[];
  sentences: string[];
  lessons: string[];
  pages: string[]; // "p1:93"
  flows: string[]; // passage id
}
export interface PartProgress {
  id: string;
  label: string;
  study: number; // 학습 기록 확인 비율 0~1
  achieve: number; // 문제 풀이 성취도 0~1
}

/** 한 항목의 성취도: 정답률 × 풀이량 보정 (3회 이상 풀어야 온전히 반영) */
function itemAchieve(a?: AccStat, need = 3) {
  return a && a.attempts ? accuracy(a) * Math.min(1, a.attempts / need) : 0;
}

export function partProgress(viewed: ViewedState, s: StatsData): PartProgress[] {
  const vset = new Set(viewed.vocab);
  const out: PartProgress[] = [
    {
      id: 'vocab',
      label: '영영풀이',
      study: vocabulary.filter((v) => vset.has(v.id)).length / Math.max(1, vocabulary.length),
      achieve: vocabulary.reduce((t, v) => t + itemAchieve(s.vocab[v.id]), 0) / Math.max(1, vocabulary.length),
    },
  ];
  const sset = new Set(viewed.sentences);
  const pset = new Set(viewed.pages);
  for (const p of passages) {
    const pages = pageList(p.pageRange);
    const lessons = lessonsOfPassage(p.id);
    const studyParts = [
      p.sentences.filter((x) => sset.has(x.id)).length / Math.max(1, p.sentences.length),
      pages.filter((pg) => pset.has(`${p.id}:${pg}`)).length / pages.length,
      lessons.filter((l) => viewed.lessons.includes(l)).length / Math.max(1, lessons.length),
      viewed.flows.includes(p.id) ? 1 : 0,
    ];
    out.push({
      id: p.id,
      label: p.titleKo,
      study: studyParts[0] * 0.4 + studyParts[1] * 0.25 + studyParts[2] * 0.25 + studyParts[3] * 0.1,
      achieve: pages.reduce((t, pg) => t + itemAchieve(s.pages[`${p.id}:${pg}`], 6), 0) / pages.length,
    });
  }
  return out;
}

export function pageProgress(passageId: string, viewed: ViewedState, s: StatsData) {
  const p = passages.find((x) => x.id === passageId);
  if (!p) return [];
  const sset = new Set(viewed.sentences);
  return pageList(p.pageRange).map((pg) => {
    const sents = p.sentences.filter((x) => x.page === pg);
    const st = s.pages[`${p.id}:${pg}`];
    return {
      page: pg,
      study: (sents.filter((x) => sset.has(x.id)).length / Math.max(1, sents.length)) * 0.7 + (viewed.pages.includes(`${p.id}:${pg}`) ? 0.3 : 0),
      achieve: itemAchieve(st, 6),
      attempts: st?.attempts ?? 0,
      accuracy: accuracy(st),
    };
  });
}

export function overallProgress(parts: PartProgress[]) {
  const n = Math.max(1, parts.length);
  const study = parts.reduce((t, p) => t + p.study, 0) / n;
  const achieve = parts.reduce((t, p) => t + p.achieve, 0) / n;
  return { study, achieve, overall: study * 0.4 + achieve * 0.6 };
}

function pageList([a, b]: [number, number]) {
  return Array.from({ length: b - a + 1 }, (_, i) => a + i);
}
function lessonsOfPassage(pid: string): string[] {
  const keys = new Set(candidates.filter((c) => c.passageId === pid).flatMap((c) => c.targets.map((t) => t.grammar)));
  return Array.from(new Set(Array.from(keys).map((k) => lessonForKey(k)?.id).filter((x): x is string => !!x)));
}

// ───────────────────────── 취약 분석 · 추천 ─────────────────────────
export function weakGrammar(s: StatsData, min = 2, limit = 5) {
  return Object.entries(s.grammar)
    .filter(([, a]) => a.attempts >= min)
    .map(([key, a]) => ({ key, name: grammarName(key), acc: accuracy(a), attempts: a.attempts }))
    .filter((x) => x.acc < 0.8)
    .sort((a, b) => a.acc - b.acc || b.attempts - a.attempts)
    .slice(0, limit);
}
export function weakVocab(s: StatsData, min = 1, limit = 6) {
  return Object.entries(s.vocab)
    .filter(([, a]) => a.attempts >= min)
    .map(([id, a]) => ({ id, word: vocabulary.find((v) => v.id === id)?.word ?? id, acc: accuracy(a), attempts: a.attempts }))
    .filter((x) => x.acc < 0.8)
    .sort((a, b) => a.acc - b.acc || b.attempts - a.attempts)
    .slice(0, limit);
}

export interface Recommendation {
  title: string;
  reason: string;
  to: string;
}
export function recommend(s: StatsData, viewed: ViewedState, records: WrongRecord[]): Recommendation[] {
  const out: Recommendation[] = [];
  const parts = partProgress(viewed, s);
  const pending = records.filter((r) => !r.mastered);
  if (pending.length)
    out.push({ title: '오답 복습', reason: `복습이 끝나지 않은 문제 ${pending.length}개 (연속 3회 정답 시 완료)`, to: '/review' });
  const wg = weakGrammar(s);
  for (const g of wg.slice(0, 2)) {
    const l = lessonForKey(g.key);
    if (l) out.push({ title: `문법: ${l.name}`, reason: `${g.name} 정답률 ${pct(g.acc)}% (${g.attempts}회)`, to: `/grammar/${l.id}` });
  }
  const wv = weakVocab(s);
  if (wv.length) out.push({ title: '취약 단어 집중 복습', reason: wv.map((w) => w.word).join(', '), to: '/quiz/setup?preset=vocab-weak' });
  const unstudied = parts.filter((p) => p.study < 0.5).sort((a, b) => a.study - b.study)[0];
  if (unstudied)
    out.push({
      title: `${unstudied.label} 학습`,
      reason: `학습 확인 ${pct(unstudied.study)}% – 핵심 내용부터 확인해 보세요.`,
      to: unstudied.id === 'vocab' ? '/vocab' : `/passage/${unstudied.id}`,
    });
  const lowAch = parts.filter((p) => p.study >= 0.5 && p.achieve < 0.6).sort((a, b) => a.achieve - b.achieve)[0];
  if (lowAch)
    out.push({
      title: `${lowAch.label} 문제 풀이`,
      reason: `성취도 ${pct(lowAch.achieve)}% – 문제로 확인해 보세요.`,
      to: `/quiz/setup?preset=${lowAch.id === 'vocab' ? 'vocab-test' : `${lowAch.id}-test`}`,
    });
  if (!out.length) out.push({ title: '전체 범위 실전 테스트', reason: '실전처럼 시간을 정해 풀어 보세요.', to: '/exam' });
  return out.slice(0, 5);
}

export function categoryLabel(c: Category | string): string {
  return ({ vocab: '영영풀이', blank: '빈칸', grammar: '어법', order: '배열·삽입', reading: '독해', translation: '해석·영작' } as Record<string, string>)[c] ?? c;
}

export function lessonName(id: string) {
  return getLesson(id)?.name ?? id;
}
