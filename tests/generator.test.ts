import { describe, expect, it } from 'vitest';
import { getSentence, passages } from '../src/data';
import type { Category, Difficulty, GenerateConfig, Question } from '../src/types';
import { grade } from '../src/utils/grading';
import { ALL_TYPES, availableCount, emptyProfile, generateQuestions, isWellFormed, variantConfig } from '../src/utils/questionGenerator';
import { seeded } from '../src/utils/random';

const ALL_CATS: Category[] = ['vocab', 'blank', 'grammar', 'order', 'reading', 'translation'];
const cfg = (over: Partial<GenerateConfig> = {}): GenerateConfig => ({
  scope: { passageIds: ['p1', 'p2'], includeVocab: true },
  categories: ALL_CATS,
  count: 30,
  difficulty: 'medium',
  answerMode: 'mixed',
  hints: true,
  weakFocus: false,
  ...over,
});

/** 정답 답안을 만들어 채점이 맞는지 확인 */
function perfectAnswer(q: Question) {
  switch (q.format) {
    case 'choice':
      return { format: 'choice' as const, index: q.answer };
    case 'blanks':
      return { format: 'blanks' as const, values: q.blanks.map((b) => b.answers[0]) };
    case 'order': {
      const used = new Set<string>();
      const seq = q.correct.map((t) => {
        const it = q.items.find((i) => i.text === t && !used.has(i.id))!;
        used.add(it.id);
        return it.id;
      });
      return { format: 'order' as const, sequence: seq };
    }
    case 'match':
      return { format: 'match' as const, pairs: { ...q.pairs } };
    case 'self':
      return { format: 'self' as const, text: 'x', selfGrade: 'correct' as const };
    case 'error':
      return { format: 'error' as const, index: q.wrongIndex, correction: q.corrections[0] };
    case 'insert':
      return { format: 'insert' as const, index: q.answer };
  }
}

describe('문제 생성기', () => {
  it('모든 난이도에서 요청한 수만큼 올바른 형태의 문제를 만든다', () => {
    for (const difficulty of ['easy', 'medium', 'hard'] as Difficulty[]) {
      const r = generateQuestions(cfg({ difficulty }), emptyProfile(), seeded(7));
      expect(r.questions).toHaveLength(30);
      expect(new Set(r.questions.map((q) => q.key)).size).toBe(30);
      for (const q of r.questions) {
        expect(isWellFormed(q), q.key).toBe(true);
        expect(grade(q, perfectAnswer(q)).correct, `정답 채점 실패: ${q.key}`).toBe(true);
      }
    }
  });

  it('모든 문제 유형을 생성할 수 있다', () => {
    for (const type of ALL_TYPES) {
      const r = generateQuestions(cfg({ types: [type], count: 3, difficulty: 'hard' }), emptyProfile(), seeded(3));
      expect(r.questions.length, type).toBeGreaterThan(0);
      for (const q of r.questions) {
        expect(q.type).toBe(type);
        expect(grade(q, perfectAnswer(q)).correct, q.key).toBe(true);
      }
    }
  });

  it('같은 설정이라도 시드가 다르면 다른 문제·빈칸·선택지 순서가 나온다', () => {
    const a = generateQuestions(cfg({ categories: ['blank'] }), emptyProfile(), seeded(1)).questions.map((q) => q.key);
    const b = generateQuestions(cfg({ categories: ['blank'] }), emptyProfile(), seeded(2)).questions.map((q) => q.key);
    expect(a.join()).not.toBe(b.join());
    const opts = new Set<string>();
    for (let s = 0; s < 10; s++) {
      const q = generateQuestions(cfg({ types: ['vocab-def-choice'], count: 1, scope: { passageIds: [], includeVocab: true, vocabIds: ['v-vivid'] } }), emptyProfile(), seeded(s)).questions[0];
      if (q.format === 'choice') opts.add(q.options.join('|'));
    }
    expect(opts.size).toBeGreaterThan(3);
  });

  it('같은 문장에서도 서로 다른 빈칸 위치를 고른다', () => {
    const keys = new Set<string>();
    for (let s = 0; s < 30; s++) {
      const r = generateQuestions(cfg({ types: ['blank-input'], count: 1, sentenceFilter: ['p1-s15'], scope: { passageIds: ['p1'], includeVocab: false } }), emptyProfile(), seeded(s));
      keys.add(r.questions[0].key);
    }
    expect(keys.size).toBeGreaterThan(3);
  });

  it('선택한 본문과 페이지 범위를 지킨다', () => {
    const r = generateQuestions(cfg({ scope: { passageIds: ['p2'], pages: [121, 122], includeVocab: false }, count: 25 }), emptyProfile(), seeded(5));
    expect(r.questions.length).toBeGreaterThan(5);
    for (const q of r.questions) {
      expect(q.source.passageId).toBe('p2');
      const pages = q.source.pages ?? [q.source.page];
      for (const pg of pages) expect([121, 122]).toContain(pg);
      for (const sid of q.source.sentenceIds ?? []) expect(getSentence(sid)!.passageId).toBe('p2');
    }
  });

  it('순서 배열 문제에 서로 다른 본문의 문장을 섞지 않는다', () => {
    for (let s = 0; s < 10; s++) {
      const r = generateQuestions(cfg({ types: ['order-sentences', 'insertion'], count: 6 }), emptyProfile(), seeded(s));
      for (const q of r.questions) {
        const ids = q.source.sentenceIds ?? [];
        const ps = new Set(ids.map((id) => getSentence(id)!.passageId));
        expect(ps.size).toBe(1);
      }
    }
  });

  it('p.93~99는 페이지가 달라도 하나의 본문으로 순서 배열 문제를 만든다', () => {
    let crossPage = false;
    for (let s = 0; s < 20 && !crossPage; s++) {
      const r = generateQuestions(cfg({ types: ['order-sentences'], count: 10, scope: { passageIds: ['p1'], includeVocab: false } }), emptyProfile(), seeded(s));
      crossPage = r.questions.some((q) => (q.source.pages?.length ?? 0) > 1);
    }
    expect(crossPage).toBe(true);
  });

  it('영영풀이만 선택하면 본문 문제가 나오지 않는다', () => {
    const r = generateQuestions(cfg({ scope: { passageIds: [], includeVocab: true }, count: 20 }), emptyProfile(), seeded(9));
    expect(r.questions.every((q) => q.category === 'vocab')).toBe(true);
  });

  it('객관식만 선택하면 입력형 문제가 나오지 않는다', () => {
    const r = generateQuestions(cfg({ answerMode: 'choice', difficulty: 'hard', count: 40 }), emptyProfile(), seeded(4));
    for (const q of r.questions) {
      if (q.format === 'blanks') expect(q.blanks.every((b) => b.options), q.key).toBe(true);
      expect(q.format).not.toBe('self');
      if (q.format === 'error') expect(q.requireCorrection).toBe(false);
    }
  });

  it('후보가 부족하면 가능한 수만 출제하고 안내한다', () => {
    const c = cfg({ types: ['order-flow'], count: 10 });
    const r = generateQuestions(c, emptyProfile(), seeded(1));
    expect(r.questions.length).toBe(2);
    expect(availableCount(c)).toBe(2);
    expect(r.message).toMatch(/2개/);
  });

  it('최근 출제된 문제는 덜 나오고, 취약 문법은 더 자주 나온다', () => {
    const base = cfg({ categories: ['blank', 'grammar'], count: 40, scope: { passageIds: ['p1'], includeVocab: false } });
    const first = generateQuestions(base, emptyProfile(), seeded(11)).questions.map((q) => q.key);
    const again = generateQuestions(base, { ...emptyProfile(), recentKeys: first }, seeded(12)).questions.map((q) => q.key);
    const overlap = again.filter((k) => first.includes(k)).length;
    expect(overlap).toBeLessThan(first.length / 2);

    const countMandative = (weak: boolean) => {
      let n = 0;
      for (let s = 0; s < 15; s++) {
        const grammarStats: Record<string, { attempts: number; correct: number }> = weak ? { mandative: { attempts: 10, correct: 0 } } : {};
        const profile = { ...emptyProfile(), grammarStats };
        n += generateQuestions({ ...base, weakFocus: weak, count: 15 }, profile, seeded(100 + s)).questions.filter((q) => q.grammarKeys.includes('mandative')).length;
      }
      return n;
    };
    expect(countMandative(true)).toBeGreaterThan(countMandative(false));
  });

  it('오답 변형: 같은 문장의 다른 빈칸 / 같은 문법의 새 문제', () => {
    const q = generateQuestions(cfg({ types: ['blank-input'], count: 1, sentenceFilter: ['p1-s31'], scope: { passageIds: ['p1'], includeVocab: false } }), emptyProfile(), seeded(2)).questions[0];
    const v1 = variantConfig(q, 'other-blank', { difficulty: 'medium', hints: true, answerMode: 'mixed' })!;
    const r1 = generateQuestions(v1, emptyProfile(), seeded(3));
    expect(r1.questions.length).toBeGreaterThan(0);
    for (const x of r1.questions) {
      expect(x.source.sentenceId).toBe('p1-s31');
      expect(x.key).not.toBe(q.key);
    }
    const v2 = variantConfig(q, 'same-grammar', { difficulty: 'medium', hints: true, answerMode: 'mixed' })!;
    const r2 = generateQuestions(v2, emptyProfile(), seeded(4));
    expect(r2.questions.length).toBeGreaterThan(0);
    for (const x of r2.questions) expect(x.grammarKeys.some((g) => q.grammarKeys.includes(g))).toBe(true);
  });

  it('본문 구성 확인: 두 본문 모두 문장이 있다', () => {
    expect(passages.every((p) => p.sentences.length > 30)).toBe(true);
  });
});
