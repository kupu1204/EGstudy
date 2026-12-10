import { beforeEach, describe, expect, it } from 'vitest';
import type { AttemptLog, ChoiceQuestion, GradeResult, WrongRecord } from '../src/types';
import { applyToReview, filterRecords } from '../src/utils/review';
import { applyAttempt, emptyStats, overallProgress, partProgress, recommend, toProfile } from '../src/utils/stats';
import { STORAGE_PREFIX, clearAll, exportAll, mergeWithDefaults, safeStorage, storageKey, validateBackup, writeBackup } from '../src/utils/storage';

const q = (key = 'q1'): ChoiceQuestion => ({
  key,
  type: 'blank-choice',
  category: 'blank',
  difficulty: 'medium',
  grammarKeys: ['passive'],
  source: { passageId: 'p1', page: 95, sentenceId: 'p1-s10' },
  explanation: 'e',
  prompt: 'p',
  format: 'choice',
  options: ['a', 'b', 'c'],
  answer: 1,
});
const WRONG: GradeResult = { correct: false, score: 0 };
const RIGHT: GradeResult = { correct: true, score: 1 };
const ans = (i: number) => ({ format: 'choice' as const, index: i });

describe('오답 노트', () => {
  it('처음 맞힌 문제는 기록하지 않는다', () => {
    expect(applyToReview({}, q(), ans(1), RIGHT, 1)).toEqual({});
  });
  it('같은 문제를 다시 틀리면 중복 저장하지 않고 오답 횟수만 늘린다', () => {
    let r = applyToReview({}, q(), ans(0), WRONG, 1);
    r = applyToReview(r, q(), ans(2), WRONG, 2);
    expect(Object.keys(r)).toHaveLength(1);
    expect(r.q1.wrongCount).toBe(2);
    expect(r.q1.userAnswer).toEqual(ans(2));
    expect(r.q1.correctAnswer).toBe('b');
  });
  it('연속 3회 맞히면 복습 완료, 중간에 틀리면 초기화', () => {
    let r: Record<string, WrongRecord> = applyToReview({}, q(), ans(0), WRONG, 1);
    r = applyToReview(r, q(), ans(1), RIGHT, 2);
    r = applyToReview(r, q(), ans(1), RIGHT, 3);
    r = applyToReview(r, q(), ans(0), WRONG, 4);
    expect(r.q1.streak).toBe(0);
    for (let i = 0; i < 2; i++) r = applyToReview(r, q(), ans(1), RIGHT, 5 + i);
    expect(r.q1.mastered).toBe(false);
    r = applyToReview(r, q(), ans(1), RIGHT, 9);
    expect(r.q1.mastered).toBe(true);
    expect(filterRecords(Object.values(r), { kind: 'all' })).toHaveLength(0);
    expect(filterRecords(Object.values(r), { kind: 'mastered' })).toHaveLength(1);
  });
  it('자기 채점 대기 중인 결과는 반영하지 않는다', () => {
    expect(applyToReview({}, q(), ans(0), { correct: false, score: 0, pending: true }, 1)).toEqual({});
  });
  it('페이지·문법 필터', () => {
    const r = Object.values(applyToReview({}, q(), ans(0), WRONG, 1));
    expect(filterRecords(r, { kind: 'page', passageId: 'p1', page: 95 })).toHaveLength(1);
    expect(filterRecords(r, { kind: 'page', passageId: 'p1', page: 96 })).toHaveLength(0);
    expect(filterRecords(r, { kind: 'grammar', key: 'passive' })).toHaveLength(1);
  });
});

describe('통계', () => {
  const log = (correct: boolean, at = Date.now()): AttemptLog => ({
    key: 'q1', type: 'blank-choice', category: 'blank', correct, score: correct ? 1 : 0, at, passageId: 'p1', page: 95, grammarKeys: ['passive'], mode: 'practice',
  });
  it('같은 풀이(attemptId)를 두 번 기록해도 통계가 한 번만 반영된다', () => {
    let s = applyAttempt(emptyStats(), log(true), 'a1', 1000);
    s = applyAttempt(s, log(true), 'a1', 1000);
    expect(s.attempts).toHaveLength(1);
    expect(s.categories.blank).toEqual({ attempts: 1, correct: 1 });
    s = applyAttempt(s, log(false), 'a2', 10 * 60 * 1000);
    expect(s.grammar.passive).toEqual({ attempts: 2, correct: 1 });
    expect(s.pages['p1:95']).toEqual({ attempts: 2, correct: 1 });
    expect(s.totalMs).toBe(1000 + 5 * 60 * 1000); // 비정상적으로 긴 시간은 5분으로 제한
  });
  it('학습 확인률과 성취도를 따로 계산한다', () => {
    const viewed = { vocab: ['v-vivid'], sentences: [], lessons: [], pages: [], flows: [] };
    const parts = partProgress(viewed, emptyStats());
    expect(parts.map((p) => p.id)).toEqual(['vocab', 'p1', 'p2']);
    expect(parts[0].study).toBeCloseTo(1 / 18);
    expect(parts[0].achieve).toBe(0);
    expect(overallProgress(parts).overall).toBeGreaterThan(0);
  });
  it('취약 문법과 오답을 추천하고 프로필에 반영한다', () => {
    let s = emptyStats();
    for (let i = 0; i < 4; i++) s = applyAttempt(s, log(false), `x${i}`);
    const records = applyToReview({}, q(), ans(0), WRONG, 1);
    const rec = recommend(s, { vocab: [], sentences: [], lessons: [], pages: [], flows: [] }, Object.values(records));
    expect(rec[0].to).toBe('/review');
    expect(rec.some((r) => r.to === '/grammar/g-passive')).toBe(true);
    expect(toProfile(s, records).wrongKeys).toEqual({ q1: 1 });
  });
});

describe('저장소 (LocalStorage)', () => {
  const mem = new Map<string, string>();
  beforeEach(() => {
    mem.clear();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, String(v)),
      removeItem: (k) => void mem.delete(k),
      clear: () => mem.clear(),
      key: (i) => Array.from(mem.keys())[i] ?? null,
      get length() {
        return mem.size;
      },
    };
  });

  it('손상된 데이터는 기본값으로 시작하고 원본을 보관한다', () => {
    mem.set(storageKey('stats'), '{broken');
    expect(safeStorage().getItem(storageKey('stats'))).toBeNull();
    expect(mem.get(storageKey('stats') + ':corrupt')).toBe('{broken');
    expect(mem.has(storageKey('stats'))).toBe(false);
  });
  it('버전 병합은 알 수 없는/형식이 다른 필드를 버린다', () => {
    expect(mergeWithDefaults({ a: 'x', b: 5, c: 1 }, { a: 1, b: 2 })).toEqual({ a: 1, b: 5 });
    expect(mergeWithDefaults(null, { a: 1 })).toEqual({ a: 1 });
  });
  it('백업 → 검증 → 복원 → 전체 삭제', () => {
    mem.set(storageKey('stats'), JSON.stringify({ state: { ...emptyStats() }, version: 1 }));
    mem.set(storageKey('review'), JSON.stringify({ state: { records: {} }, version: 1 }));
    mem.set('other-app', 'keep');
    const b = exportAll();
    expect(Object.keys(b.data).sort()).toEqual(['review', 'stats']);
    const v = validateBackup(JSON.parse(JSON.stringify(b)));
    expect(v.ok).toBe(true);
    clearAll();
    expect(Array.from(mem.keys()).filter((k) => k.startsWith(STORAGE_PREFIX))).toHaveLength(0);
    expect(mem.get('other-app')).toBe('keep');
    if (v.ok) writeBackup(v.backup);
    expect(mem.has(storageKey('stats'))).toBe(true);
  });
  it('잘못된 백업 파일을 거부한다', () => {
    expect(validateBackup('x').ok).toBe(false);
    expect(validateBackup({ app: 'other', format: 1, version: 1, data: {} }).ok).toBe(false);
    expect(validateBackup({ app: 'english-study', format: 1, version: 99, data: {} }).ok).toBe(false);
    expect(validateBackup({ app: 'english-study', format: 1, version: 1, data: { hack: { state: {} } } }).ok).toBe(false);
    expect(validateBackup({ app: 'english-study', format: 1, version: 1, data: { stats: { state: { attempts: 'x' } } } }).ok).toBe(false);
    expect(validateBackup({ app: 'english-study', format: 1, version: 1, data: {} }).ok).toBe(false);
  });
});
