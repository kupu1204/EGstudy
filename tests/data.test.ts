import { describe, expect, it } from 'vitest';
import { candidates, candidateText, getSentence, grammarLessons, grammarTypes, passages, vocabulary } from '../src/data';
import { findSpan, normalize, stripChunks, stripSyntax } from '../src/utils/text';

const ws = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('영영풀이 데이터', () => {
  const words = ['alarming', 'astonished', 'vivid', 'misconception', 'neighboring', 'inferior', 'anticipate', 'reinforce', 'sufficient', 'contribute', 'whereas', 'practical', 'objective', 'investigate', 'widespread', 'index', 'hesitate', 'disassemble'];
  it('18개 단어가 모두 순서대로 있다', () => {
    expect(vocabulary.map((v) => v.word)).toEqual(words);
  });
  it('ID가 고유하고 필수 정보가 있다', () => {
    expect(new Set(vocabulary.map((v) => v.id)).size).toBe(18);
    for (const v of vocabulary) {
      expect(v.definition && v.definitionKo && v.meaningKo && v.pos && v.memoryTip).toBeTruthy();
      expect(v.example.en && v.example.ko).toBeTruthy();
    }
  });
  it('핵심 표현은 영영풀이 안의 정확한 부분 문자열이다', () => {
    for (const v of vocabulary) for (const k of v.keyExpressions) expect(v.definition, `${v.word}: ${k.en}`).toContain(k.en);
  });
});

describe('본문 데이터', () => {
  it('두 본문이 연속 페이지 범위로 독립 관리된다', () => {
    expect(passages.map((p) => [p.id, p.pageRange])).toEqual([
      ['p1', [93, 99]],
      ['p2', [119, 125]],
    ]);
    for (const p of passages) {
      const pages = p.pages.map((x) => x.page);
      expect(pages).toEqual(Array.from({ length: 7 }, (_, i) => p.pageRange[0] + i));
      expect(p.flow).toHaveLength(6);
      for (const s of p.sentences) {
        expect(s.passageId).toBe(p.id);
        expect(s.page).toBeGreaterThanOrEqual(p.pageRange[0]);
        expect(s.page).toBeLessThanOrEqual(p.pageRange[1]);
        expect(p.paragraphs.some((pa) => pa.id === s.paragraphId)).toBe(true);
      }
    }
  });
  it('전체 흐름이 요구된 순서와 같다', () => {
    expect(passages[0].flow.map((f) => f.title)).toEqual(['문제 제기', '전자 쓰레기의 심각성', '수리할 권리 운동', '수리 가능성 지수', '리페어 카페', '지속 가능한 미래']);
    expect(passages[1].flow.map((f) => f.title)).toEqual(['채색 흔적 발견', '추가 연구', '백색 대리석 오해의 발생', '편견의 확산', '과학적 연구와 인식 변화', '글의 교훈']);
  });
  it('문장 순서(order)가 증가하고 ID가 고유하다', () => {
    const ids = passages.flatMap((p) => p.sentences.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of passages) for (let i = 1; i < p.sentences.length; i++) expect(p.sentences[i].order).toBeGreaterThan(p.sentences[i - 1].order);
  });
  it('끊어 읽기·성분 표시 마크업을 제거하면 원문과 같다', () => {
    for (const p of passages)
      for (const s of p.sentences) {
        expect(ws(stripChunks(s.chunks)), `${s.id} chunks`).toBe(ws(s.en));
        expect(ws(stripSyntax(s.syntax)), `${s.id} syntax`).toBe(ws(s.en));
      }
  });
  it('지시어·독해 문제가 존재하는 문장과 올바른 정답을 가리킨다', () => {
    for (const p of passages) {
      for (const r of p.references) expect(getSentence(r.sentenceId), r.sentenceId).toBeTruthy();
      for (const r of p.readingQuestions) {
        expect(r.answer).toBeGreaterThanOrEqual(0);
        expect(r.answer).toBeLessThan(r.options.length);
        expect(new Set(r.options).size).toBe(r.options.length);
        for (const pg of r.pages) expect(pg >= p.pageRange[0] && pg <= p.pageRange[1]).toBe(true);
      }
      for (const f of p.facts) expect(f.falseStatements.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('문법 데이터', () => {
  it('레슨 인용 구문이 실제 본문 문장에 그대로 있고 강조 표시가 인용 안에 있다', () => {
    for (const l of grammarLessons)
      for (const r of l.refs) {
        const s = getSentence(r.sentenceId);
        expect(s, `${l.id} ${r.sentenceId}`).toBeTruthy();
        expect(s!.en, `${l.id}`).toContain(r.quote);
        expect(s!.page).toBe(r.page);
        for (const h of r.highlight) expect(r.quote, `${l.id}: ${h}`).toContain(h);
      }
  });
  it('개념 확인 문제 정답 인덱스가 유효하다', () => {
    for (const l of grammarLessons)
      for (const c of l.checks) {
        expect(c.answer).toBeLessThan(c.options.length);
        expect(new Set(c.options).size).toBe(c.options.length);
      }
  });
  it('문법 키가 모두 레슨으로 연결된다', () => {
    const ids = new Set(grammarLessons.map((l) => l.id));
    for (const [k, v] of Object.entries(grammarTypes)) expect(ids.has(v.lessonId), k).toBe(true);
    for (const l of grammarLessons) for (const k of l.keys) expect(grammarTypes[k], `${l.id}:${k}`).toBeTruthy();
  });
});

describe('출제 후보 데이터', () => {
  it('후보 ID가 고유하고 문장·문단·페이지가 일치한다', () => {
    expect(new Set(candidates.map((c) => c.id)).size).toBe(candidates.length);
    for (const c of candidates) {
      if (c.source === 'passage') {
        const s = getSentence(c.sentenceId);
        expect(s, c.id).toBeTruthy();
        expect(s!.page, c.id).toBe(c.page);
        expect(s!.paragraphId, c.id).toBe(c.paragraphId);
        expect(s!.passageId).toBe(c.passageId);
      } else {
        expect(c.text && c.ko, c.id).toBeTruthy();
      }
    }
  });
  it('모든 출제 대상이 문장 안에 (중복 없이) 정확히 존재한다', () => {
    for (const c of candidates) {
      const { en } = candidateText(c);
      expect(new Set(c.targets.map((t) => t.id)).size).toBe(c.targets.length);
      for (const t of c.targets) {
        const span = findSpan(en, t.text, t.occurrence ?? 1);
        expect(span, `${c.id}:${t.id} "${t.text}"`).not.toBeNull();
        if (!t.occurrence) expect(findSpan(en, t.text, 2), `${c.id}:${t.id} "${t.text}" 가 여러 번 나옴 → occurrence 필요`).toBeNull();
      }
    }
  });
  it('오답 선택지는 정답과 다르고, 문법 키가 등록되어 있다', () => {
    for (const c of candidates)
      for (const t of c.targets) {
        const ans = [t.text, ...(t.answers ?? [])].map(normalize);
        for (const d of t.distractors) expect(ans, `${c.id}:${t.id} distractor "${d}"`).not.toContain(normalize(d));
        expect(t.distractors.length, `${c.id}:${t.id}`).toBeGreaterThanOrEqual(2);
        expect(grammarTypes[t.grammar], `${c.id}:${t.id} grammar ${t.grammar}`).toBeTruthy();
        expect([1, 2, 3]).toContain(t.difficulty);
      }
  });
  it('두 본문 모두 충분한 출제 후보를 가진다', () => {
    for (const p of passages) {
      const n = candidates.filter((c) => c.passageId === p.id).reduce((t, c) => t + c.targets.length, 0);
      expect(n).toBeGreaterThan(100);
    }
  });
});
