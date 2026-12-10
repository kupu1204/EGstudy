import { useReview } from '../stores/review';
import { useSession, newSessionId, type QuizSession, type SessionMode, type Slot } from '../stores/session';
import { useSettings } from '../stores/settings';
import { useStats } from '../stores/stats';
import type { AttemptLog, GenerateConfig, GradeResult, Question, SelfGrade, UserAnswer } from '../types';
import { grade } from '../utils/grading';
import { generateQuestions } from '../utils/questionGenerator';
import { toProfile, type ExamRecord } from '../utils/stats';

/** 현재 학습 기록을 반영한 문제 생성 */
export function generate(cfg: GenerateConfig) {
  const profile = toProfile(useStats.getState(), useReview.getState().records);
  return generateQuestions(cfg, profile);
}

export function startSession(
  slot: Slot,
  opts: { mode: SessionMode; title: string; config: GenerateConfig | null; questions: Question[]; message?: string; timeLimitMin?: number },
): QuizSession {
  const now = Date.now();
  const s: QuizSession = {
    id: newSessionId(),
    mode: opts.mode,
    title: opts.title,
    config: opts.config,
    questions: opts.questions,
    answers: {},
    results: {},
    recorded: {},
    index: 0,
    flags: [],
    startedAt: now,
    shownAt: now,
    endsAt: opts.timeLimitMin ? now + opts.timeLimitMin * 60_000 : undefined,
    finished: false,
    message: opts.message,
  };
  useSession.getState().start(slot, s);
  return s;
}

function logOf(q: Question, r: GradeResult, mode: SessionMode): AttemptLog {
  return {
    key: q.key,
    type: q.type,
    category: q.category,
    correct: r.correct,
    score: r.score,
    at: Date.now(),
    passageId: q.source.passageId,
    page: q.source.page ?? q.source.pages?.[0],
    grammarKeys: q.grammarKeys,
    vocabIds: q.source.vocabIds ?? (q.source.vocabId ? [q.source.vocabId] : undefined),
    mode,
  };
}

/** 한 문제의 최종 결과를 통계·오답 노트에 한 번만 반영 */
function commit(slot: Slot, idx: number, q: Question, a: UserAnswer, r: GradeResult, ms: number) {
  const s = useSession.getState()[slot];
  if (!s || s.recorded[idx] || r.pending) return;
  useStats.getState().record(logOf(q, r, s.mode), `${s.id}:${idx}`, ms);
  useReview.getState().apply(q, a, r, useSettings.getState().reviewThreshold);
  useSession.getState().update(slot, (cur) => ({ recorded: { ...cur.recorded, [idx]: true } }));
}

export function setAnswer(slot: Slot, idx: number, a: UserAnswer) {
  useSession.getState().update(slot, (s) => (s.results[idx] && !s.results[idx].pending ? {} : { answers: { ...s.answers, [idx]: a } }));
}

/** 연습 모드: 즉시 채점 (이미 채점된 문제는 다시 채점하지 않음) */
export function submitPractice(idx: number, selfAnswer?: UserAnswer): GradeResult | null {
  const st = useSession.getState();
  const s = st.practice;
  if (!s) return null;
  const q = s.questions[idx];
  const a = selfAnswer ?? s.answers[idx];
  if (!q || !a) return null;
  const prev = s.results[idx];
  if (prev && !prev.pending) return prev;
  const r = grade(q, a);
  st.update('practice', (cur) => ({ answers: { ...cur.answers, [idx]: a }, results: { ...cur.results, [idx]: r } }));
  commit('practice', idx, q, a, r, Date.now() - s.shownAt);
  return r;
}

export function goTo(slot: Slot, idx: number) {
  useSession.getState().update(slot, (s) => ({ index: Math.max(0, Math.min(s.questions.length - 1, idx)), shownAt: Date.now() }));
}

export function finishPractice() {
  useSession.getState().update('practice', () => ({ finished: true, finishedAt: Date.now() }));
}

export function toggleFlag(idx: number) {
  useSession.getState().update('exam', (s) => ({ flags: s.flags.includes(idx) ? s.flags.filter((x) => x !== idx) : [...s.flags, idx] }));
}

/** 실전 모드: 일괄 채점. 자기 채점 문제는 결과 화면에서 따로 확정한다. */
export function finishExam() {
  const st = useSession.getState();
  const s = st.exam;
  if (!s || s.finished) return;
  const results: Record<number, GradeResult> = {};
  s.questions.forEach((q, i) => {
    const a = s.answers[i];
    results[i] = a ? grade(q, a) : { correct: false, score: 0, note: 'unanswered' };
  });
  st.update('exam', () => ({ results, finished: true, finishedAt: Date.now() }));
  const per = Math.round((Date.now() - s.startedAt) / Math.max(1, s.questions.length));
  s.questions.forEach((q, i) => {
    const a = s.answers[i] ?? emptyAnswer(q);
    commit('exam', i, q, a, results[i], per);
  });
  maybeSaveExam();
}

/** 실전 모드 결과 화면에서 해석 문제 자기 채점 */
export function selfGradeExam(idx: number, a: UserAnswer) {
  const st = useSession.getState();
  const s = st.exam;
  if (!s || !s.finished) return;
  const q = s.questions[idx];
  const r = grade(q, a);
  st.update('exam', (cur) => ({ answers: { ...cur.answers, [idx]: a }, results: { ...cur.results, [idx]: r } }));
  commit('exam', idx, q, a, r, 0);
  maybeSaveExam();
}

function maybeSaveExam() {
  const s = useSession.getState().exam;
  if (!s || !s.finished) return;
  const rs = s.questions.map((_, i) => s.results[i]);
  if (rs.some((r) => r?.pending)) return;
  const byCategory: ExamRecord['byCategory'] = {};
  s.questions.forEach((q, i) => {
    const c = (byCategory[q.category] ??= { attempts: 0, correct: 0 });
    c.attempts++;
    if (rs[i]?.correct) c.correct++;
  });
  const total = s.questions.length;
  const score = rs.reduce((t, r) => t + (r?.score ?? 0), 0);
  useStats.getState().addExam({
    id: s.id,
    at: s.finishedAt ?? Date.now(),
    title: s.title,
    total,
    correctCount: rs.filter((r) => r?.correct).length,
    score: Math.round((score / Math.max(1, total)) * 100),
    durationMs: (s.finishedAt ?? Date.now()) - s.startedAt,
    byCategory,
  });
}

/** 해석·영작 답안에 자기 채점 결과를 붙인다 */
export function withSelfGrade(a: UserAnswer, g: SelfGrade): UserAnswer {
  return a.format === 'blanks' || a.format === 'self' ? { ...a, selfGrade: g } : a;
}

export function emptyAnswer(q: Question): UserAnswer {
  switch (q.format) {
    case 'choice':
      return { format: 'choice', index: -1 };
    case 'blanks':
      return { format: 'blanks', values: q.blanks.map(() => '') };
    case 'order':
      return { format: 'order', sequence: [] };
    case 'match':
      return { format: 'match', pairs: {} };
    case 'self':
      return { format: 'self', text: '' };
    case 'error':
      return { format: 'error', index: -1 };
    case 'insert':
      return { format: 'insert', index: -1 };
  }
}
