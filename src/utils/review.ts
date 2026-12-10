import type { GradeResult, Question, UserAnswer, WrongRecord } from '../types';
import { correctAnswerText } from './grading';

export const DEFAULT_MASTERY_STREAK = 3;

/**
 * 풀이 결과를 오답 노트에 반영한다 (순수 함수).
 * - 틀리면: 기존 기록이 있으면 오답 횟수만 갱신(중복 추가 없음), 연속 정답 0으로 초기화, 복습 완료 해제
 * - 맞히면: 기존 오답 기록의 연속 정답 +1, 기준(기본 3회)에 도달하면 복습 완료
 * - 처음부터 맞힌 문제는 기록하지 않는다
 */
export function applyToReview(
  records: Record<string, WrongRecord>,
  q: Question,
  answer: UserAnswer,
  result: GradeResult,
  now: number,
  threshold = DEFAULT_MASTERY_STREAK,
): Record<string, WrongRecord> {
  if (result.pending) return records;
  const prev = records[q.key];
  if (result.correct) {
    if (!prev) return records;
    const streak = prev.streak + 1;
    const mastered = prev.mastered || streak >= threshold;
    return {
      ...records,
      [q.key]: {
        ...prev,
        streak,
        reviewCount: prev.reviewCount + 1,
        lastAt: now,
        mastered,
        masteredAt: mastered && !prev.mastered ? now : prev.masteredAt,
      },
    };
  }
  const rec: WrongRecord = prev
    ? {
        ...prev,
        question: q,
        userAnswer: answer,
        wrongCount: prev.wrongCount + 1,
        reviewCount: prev.reviewCount + 1,
        streak: 0,
        lastAt: now,
        mastered: false,
        masteredAt: undefined,
      }
    : {
        key: q.key,
        question: q,
        userAnswer: answer,
        correctAnswer: correctAnswerText(q),
        explanation: q.explanation,
        passageId: q.source.passageId,
        page: q.source.page ?? q.source.pages?.[0],
        grammarKeys: q.grammarKeys,
        type: q.type,
        category: q.category,
        source: q.source,
        wrongCount: 1,
        reviewCount: 0,
        streak: 0,
        firstWrongAt: now,
        lastAt: now,
        mastered: false,
      };
  return { ...records, [q.key]: rec };
}

export type ReviewFilter =
  | { kind: 'all' }
  | { kind: 'vocab' }
  | { kind: 'passage'; passageId: string }
  | { kind: 'page'; passageId: string; page: number }
  | { kind: 'grammar'; key: string }
  | { kind: 'mastered' };

export function filterRecords(records: WrongRecord[], f: ReviewFilter): WrongRecord[] {
  return records.filter((r) => {
    if (f.kind === 'mastered') return r.mastered;
    if (r.mastered) return false;
    switch (f.kind) {
      case 'all':
        return true;
      case 'vocab':
        return r.category === 'vocab';
      case 'passage':
        return r.passageId === f.passageId && r.category !== 'vocab';
      case 'page':
        return r.passageId === f.passageId && (r.page === f.page || r.source.pages?.includes(f.page));
      case 'grammar':
        return r.grammarKeys.includes(f.key);
    }
  });
}

/** 자주 틀린 순 → 최근 순 */
export function sortByPriority(records: WrongRecord[]): WrongRecord[] {
  return records.slice().sort((a, b) => b.wrongCount - a.wrongCount || a.streak - b.streak || b.lastAt - a.lastAt);
}

export function masteryRate(records: WrongRecord[]): number {
  if (!records.length) return 0;
  return records.filter((r) => r.mastered).length / records.length;
}
