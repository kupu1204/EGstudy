import type { GradeResult, Question, UserAnswer } from '../types';
import { normalize, sameAnswer } from './text';

const SELF_SCORE = { correct: 1, partial: 0.5, wrong: 0 } as const;

/**
 * 채점. 해석·영작은 문자열 일치로 판정하지 않고 사용자의 자기 채점(selfGrade)을 기다린다(pending).
 * 같은 입력이면 항상 같은 결과를 돌려주는 순수 함수이다.
 */
export function grade(q: Question, a: UserAnswer): GradeResult {
  switch (q.format) {
    case 'choice': {
      if (a.format !== 'choice') return wrongFormat();
      const ok = a.index === q.answer;
      return { correct: ok, score: ok ? 1 : 0 };
    }
    case 'blanks': {
      if (a.format !== 'blanks') return wrongFormat();
      const parts = q.blanks.map((b, i) => sameAnswer(a.values[i] ?? '', b.answers));
      const n = parts.filter(Boolean).length;
      const all = n === parts.length;
      if (!all && q.allowSelfGrade) {
        if (!a.selfGrade) return { correct: false, score: n / parts.length, parts, pending: true };
        return { correct: a.selfGrade === 'correct', score: SELF_SCORE[a.selfGrade], parts, note: 'self' };
      }
      return { correct: all, score: n / parts.length, parts };
    }
    case 'order': {
      if (a.format !== 'order') return wrongFormat();
      const textOf = new Map(q.items.map((it) => [it.id, it.text]));
      const seq = a.sequence.map((id) => textOf.get(id) ?? '');
      const parts = q.correct.map((t, i) => normalize(seq[i] ?? '') === normalize(t));
      const n = parts.filter(Boolean).length;
      const ok = seq.length === q.correct.length && n === q.correct.length;
      return { correct: ok, score: q.correct.length ? n / q.correct.length : 0, parts };
    }
    case 'match': {
      if (a.format !== 'match') return wrongFormat();
      const keys = Object.keys(q.pairs);
      const parts = keys.map((k) => a.pairs[k] === q.pairs[k]);
      const n = parts.filter(Boolean).length;
      return { correct: n === keys.length, score: keys.length ? n / keys.length : 0, parts };
    }
    case 'self': {
      if (a.format !== 'self') return wrongFormat();
      if (!a.selfGrade) return { correct: false, score: 0, pending: true };
      return { correct: a.selfGrade === 'correct', score: SELF_SCORE[a.selfGrade], note: 'self' };
    }
    case 'error': {
      if (a.format !== 'error') return wrongFormat();
      const found = a.index === q.wrongIndex;
      if (!q.requireCorrection) return { correct: found, score: found ? 1 : 0 };
      const fixed = found && sameAnswer(a.correction ?? '', q.corrections);
      return { correct: fixed, score: fixed ? 1 : found ? 0.5 : 0, parts: [found, fixed] };
    }
    case 'insert': {
      if (a.format !== 'insert') return wrongFormat();
      const ok = a.index === q.answer;
      return { correct: ok, score: ok ? 1 : 0 };
    }
  }
}

function wrongFormat(): GradeResult {
  return { correct: false, score: 0, note: 'format' };
}

/** 답안이 제출 가능한 상태인지 (빈 답안 제출 방지) */
export function isAnswerComplete(q: Question, a: UserAnswer | undefined): boolean {
  if (!a || a.format !== q.format) return false;
  switch (a.format) {
    case 'choice':
    case 'insert':
      return a.index >= 0;
    case 'blanks':
      return a.values.length === (q as Extract<Question, { format: 'blanks' }>).blanks.length && a.values.every((v) => v.trim() !== '');
    case 'order':
      return a.sequence.length === (q as Extract<Question, { format: 'order' }>).items.length;
    case 'match':
      return Object.keys(a.pairs).length === (q as Extract<Question, { format: 'match' }>).left.length;
    case 'self':
      return a.text.trim().length > 0;
    case 'error': {
      const eq = q as Extract<Question, { format: 'error' }>;
      return a.index >= 0 && (!eq.requireCorrection || (a.correction ?? '').trim() !== '');
    }
  }
}

/** 정답을 사람이 읽을 수 있는 문자열로 */
export function correctAnswerText(q: Question): string {
  switch (q.format) {
    case 'choice':
      return q.options[q.answer];
    case 'blanks':
      return q.blanks.map((b, i) => (q.blanks.length > 1 ? `(${i + 1}) ` : '') + b.answers.join(' / ')).join('   ');
    case 'order':
      return q.correct.join(q.joiner);
    case 'match':
      return q.left.map((l) => `${l.text} → ${q.right.find((r) => r.id === q.pairs[l.id])?.text ?? ''}`).join('\n');
    case 'self':
      return q.modelAnswer;
    case 'error':
      return `${circled(q.wrongIndex)} ${q.marks[q.wrongIndex]} → ${q.corrections[0]}`;
    case 'insert':
      return circled(q.answer);
  }
}

/** 사용자 답안을 읽을 수 있는 문자열로 */
export function userAnswerText(q: Question, a: UserAnswer | undefined): string {
  if (!a) return '(미응답)';
  switch (a.format) {
    case 'choice':
      return q.format === 'choice' ? q.options[a.index] ?? '(미응답)' : '';
    case 'blanks':
      return a.values.map((v, i) => (a.values.length > 1 ? `(${i + 1}) ` : '') + (v || '(빈칸)')).join('   ');
    case 'order': {
      if (q.format !== 'order') return '';
      const m = new Map(q.items.map((i) => [i.id, i.text]));
      return a.sequence.map((id) => m.get(id)).join(q.joiner);
    }
    case 'match': {
      if (q.format !== 'match') return '';
      return q.left.map((l) => `${l.text} → ${q.right.find((r) => r.id === a.pairs[l.id])?.text ?? '?'}`).join('\n');
    }
    case 'self':
      return a.text;
    case 'error':
      return q.format === 'error'
        ? `${circled(a.index)} ${q.marks[a.index] ?? ''}${a.correction ? ` → ${a.correction}` : ''}`
        : '';
    case 'insert':
      return circled(a.index);
  }
}

export function circled(i: number): string {
  return '①②③④⑤⑥⑦⑧⑨⑩'[i] ?? `(${i + 1})`;
}
