import { describe, expect, it } from 'vitest';
import type { BlankQuestion, ChoiceQuestion, ErrorQuestion, Question } from '../src/types';
import { grade, isAnswerComplete } from '../src/utils/grading';
import { findSpan, normalize, sameAnswer } from '../src/utils/text';

const base = { key: 'k', type: 'blank-input' as const, category: 'blank' as const, difficulty: 'medium' as const, grammarKeys: [] as string[], source: {}, explanation: '', prompt: '' };
const blanks = (answers: string[][], allowSelfGrade = false): BlankQuestion => ({
  ...base,
  format: 'blanks',
  segments: [],
  blanks: answers.map((a) => ({ answers: a })),
  allowSelfGrade,
});

describe('정규화와 정답 비교', () => {
  it('대소문자·앞뒤 공백·여러 공백·문장부호 차이를 무시한다', () => {
    expect(normalize('  The   Device, Was REPAIRED!  ')).toBe('the device was repaired');
    expect(sameAnswer(' Were Disassembled. ', ['were disassembled'])).toBe(true);
    expect(sameAnswer('‘ancient’', ["'ancient'"])).toBe(true);
  });
  it('형태가 다른 답은 정답으로 처리하지 않는다', () => {
    expect(sameAnswer('disassemble', ['disassembled'])).toBe(false);
    expect(sameAnswer('', ['x'])).toBe(false);
  });
  it('복수 정답 중 하나만 맞아도 정답', () => {
    expect(sameAnswer('because of', ['Due to', 'Because of'])).toBe(true);
  });
  it('단어 경계로 위치를 찾는다', () => {
    const s = 'Repair cafes are contributing in many ways in the community.';
    expect(findSpan(s, 'in')).toEqual({ start: s.indexOf(' in ') + 1, end: s.indexOf(' in ') + 3 });
    expect(findSpan(s, 'in', 2)!.start).toBe(s.lastIndexOf(' in ') + 1);
    expect(findSpan(s, 'in', 3)).toBeNull();
  });
});

describe('채점', () => {
  it('객관식', () => {
    const q: ChoiceQuestion = { ...base, type: 'blank-choice', format: 'choice', options: ['a', 'b'], answer: 1 };
    expect(grade(q, { format: 'choice', index: 1 })).toMatchObject({ correct: true, score: 1 });
    expect(grade(q, { format: 'choice', index: 0 })).toMatchObject({ correct: false, score: 0 });
  });
  it('여러 빈칸은 부분 점수를 준다', () => {
    const q = blanks([['is'], ['were', 'was']]);
    expect(grade(q, { format: 'blanks', values: ['IS', 'was'] })).toMatchObject({ correct: true, score: 1 });
    const r = grade(q, { format: 'blanks', values: ['is', 'are'] });
    expect(r.correct).toBe(false);
    expect(r.score).toBe(0.5);
    expect(r.parts).toEqual([true, false]);
  });
  it('자기 채점이 허용된 문제는 일치하지 않을 때 자기 채점을 기다린다', () => {
    const q = blanks([['in order to reduce waste']], true);
    expect(grade(q, { format: 'blanks', values: ['in order to reduce waste.'] }).correct).toBe(true);
    expect(grade(q, { format: 'blanks', values: ['so as to reduce waste'] }).pending).toBe(true);
    expect(grade(q, { format: 'blanks', values: ['so as to reduce waste'], selfGrade: 'correct' }).correct).toBe(true);
    expect(grade(q, { format: 'blanks', values: ['so as to'], selfGrade: 'partial' }).score).toBe(0.5);
  });
  it('어법 수정형: 위치만 맞으면 0.5점', () => {
    const q: ErrorQuestion = { ...base, type: 'grammar-correct', category: 'grammar', format: 'error', segments: [], marks: ['a', 'b', 'c'], wrongIndex: 2, corrections: ['were'], requireCorrection: true };
    expect(grade(q, { format: 'error', index: 2, correction: 'Were' })).toMatchObject({ correct: true, score: 1 });
    expect(grade(q, { format: 'error', index: 2, correction: 'was' })).toMatchObject({ correct: false, score: 0.5 });
    expect(grade(q, { format: 'error', index: 1, correction: 'were' })).toMatchObject({ correct: false, score: 0 });
  });
  it('같은 답안은 항상 같은 결과 (순수 함수)', () => {
    const q = blanks([['a'], ['b']]);
    const a = { format: 'blanks' as const, values: ['a', 'x'] };
    expect(grade(q, a)).toEqual(grade(q, a));
  });
  it('빈 답안은 제출할 수 없다', () => {
    const q: Question = blanks([['a'], ['b']]);
    expect(isAnswerComplete(q, undefined)).toBe(false);
    expect(isAnswerComplete(q, { format: 'blanks', values: ['a', ' '] })).toBe(false);
    expect(isAnswerComplete(q, { format: 'blanks', values: ['a', 'b'] })).toBe(true);
  });
});
