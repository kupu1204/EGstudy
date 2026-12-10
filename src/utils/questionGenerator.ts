import {
  candidateText,
  candidates as allCandidates,
  getPassage,
  getSentence,
  grammarName,
  passages as allPassages,
  vocabulary as allVocab,
} from '../data';
import type {
  BlankQuestion,
  BlankSlot,
  Category,
  ChoiceQuestion,
  Difficulty,
  ErrorQuestion,
  GenerateConfig,
  InsertQuestion,
  MatchQuestion,
  OrderQuestion,
  Passage,
  Question,
  QuestionCandidate,
  QuestionTarget,
  QuestionType,
  SelfQuestion,
  Sentence,
  SourceRef,
  VocabEntry,
} from '../types';
import { randInt, sample, shuffle, shuffleDifferent, weightedPick, type Rng, defaultRng } from './random';
import { findSpan, letterHint, normalize, splitTrailingPunct, splitWords } from './text';

// ───────────────────────── 학습자 정보 ─────────────────────────
export interface AccStat {
  attempts: number;
  correct: number;
}
export interface LearnerProfile {
  grammarStats: Record<string, AccStat>;
  vocabStats: Record<string, AccStat>;
  categoryStats: Record<string, AccStat>;
  wrongKeys: Record<string, number>; // 복습 미완료 오답 key → 오답 횟수
  recentKeys: string[]; // 최근 출제 key (최신이 앞)
}
export const emptyProfile = (): LearnerProfile => ({
  grammarStats: {},
  vocabStats: {},
  categoryStats: {},
  wrongKeys: {},
  recentKeys: [],
});

export interface GenerateResult {
  questions: Question[];
  requested: number;
  available: number;
  message?: string;
}

// ───────────────────────── 문제 유형 정의 ─────────────────────────
type Mode = 'choice' | 'written' | 'any';
interface PoolItem<D> {
  key: string;
  data: D;
  grammar?: string[];
  vocabIds?: string[];
  sentenceId?: string;
}
interface Ctx {
  cfg: GenerateConfig;
  rng: Rng;
  profile: LearnerProfile;
  passages: Passage[];
  pages: Set<number> | null; // null = 전체
  sentences: Sentence[]; // 범위 안의 본문 문장 (본문·순서별)
  cands: LocCandidate[]; // 범위 안의 출제 후보
  vocab: VocabEntry[];
  usedSentences: Set<string>;
}
interface TypeDef<D> {
  type: QuestionType;
  category: Category;
  mode: Mode;
  levels: Difficulty[];
  weight: number;
  pool(ctx: Ctx): PoolItem<D>[];
  build(item: PoolItem<D>, ctx: Ctx): Question | null;
}
// 서로 다른 데이터 타입의 정의를 한 배열에 담기 위한 헬퍼
type AnyDef = TypeDef<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const def = <D>(d: TypeDef<D>): AnyDef => d as AnyDef;

export interface LocTarget {
  t: QuestionTarget;
  gid: string;
  start: number;
  end: number;
}
export interface LocCandidate {
  c: QuestionCandidate;
  en: string;
  ko: string;
  targets: LocTarget[];
}

const locCache = new Map<string, LocCandidate>();
export function locate(c: QuestionCandidate): LocCandidate {
  const hit = locCache.get(c.id);
  if (hit) return hit;
  const { en, ko } = candidateText(c);
  const targets: LocTarget[] = [];
  for (const t of c.targets) {
    const span = findSpan(en, t.text, t.occurrence ?? 1);
    if (span) targets.push({ t, gid: `${c.id}:${t.id}`, ...span });
  }
  const lc = { c, en, ko, targets };
  locCache.set(c.id, lc);
  return lc;
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }) {
  return a.start < b.end && b.start < a.end;
}
function pickNonOverlapping(list: LocTarget[], n: number, rng: Rng): LocTarget[] {
  const out: LocTarget[] = [];
  for (const t of shuffle(list, rng)) {
    if (out.length >= n) break;
    if (out.every((o) => !overlaps(o, t))) out.push(t);
  }
  return out.sort((a, b) => a.start - b.start);
}
function maxNonOverlapping(list: LocTarget[]): number {
  const sorted = list.slice().sort((a, b) => a.end - b.end);
  let n = 0;
  let last = -1;
  for (const t of sorted) if (t.start >= last) (n++, (last = t.end));
  return n;
}

function segmentsOf(en: string, spans: { start: number; end: number }[], tag: 'blank' | 'mark') {
  const segs: (string | { blank: number } | { mark: number })[] = [];
  let pos = 0;
  spans.forEach((s, i) => {
    if (s.start > pos) segs.push(en.slice(pos, s.start));
    segs.push(tag === 'blank' ? { blank: i } : { mark: i });
    pos = s.end;
  });
  if (pos < en.length) segs.push(en.slice(pos));
  return segs;
}

const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
let lowerWords: Set<string> | undefined;
/** 본문에 소문자로도 쓰인 일반 단어인가 (고유명사 구분용) */
function isCommonWord(w: string): boolean {
  lowerWords ??= new Set(allPassages.flatMap((p) => p.sentences.flatMap((s) => s.en.match(/\b[a-z][a-z']*\b/g) ?? [])));
  return lowerWords.has(w);
}
/** 문장 첫머리 대상이면 오답 선택지도 대문자로 시작하도록 맞춘다 */
function fitCase(option: string, target: LocTarget) {
  return target.start === 0 ? capFirst(option) : option;
}
function answersOf(t: QuestionTarget): string[] {
  return [t.text, ...(t.answers ?? [])];
}
function validDistractors(t: QuestionTarget): string[] {
  const ans = answersOf(t).map(normalize);
  return Array.from(new Set(t.distractors)).filter((d) => !ans.includes(normalize(d)));
}
function blankHint(t: QuestionTarget, ctx: Ctx): string | undefined {
  if (!ctx.cfg.hints) return undefined;
  if (t.hint) return t.hint;
  const g = grammarName(t.grammar);
  const words = t.text.split(' ').length;
  return `${g} · ${words}단어 · 첫 글자 '${t.text[0]}'`;
}
function srcOf(lc: LocCandidate, ts: LocTarget[]) {
  return {
    passageId: lc.c.passageId,
    page: lc.c.page,
    sentenceId: lc.c.sentenceId,
    candidateId: lc.c.id,
    targetIds: ts.map((t) => t.gid),
  };
}
function grammarOf(ts: LocTarget[]) {
  return Array.from(new Set(ts.map((t) => t.t.grammar)));
}
const isGrammarish = (t: LocTarget) => t.t.kind !== 'vocab';

// ───────────────────────── 영영풀이 유형 ─────────────────────────
function vocabOthers(v: VocabEntry, ctx: Ctx, n: number): VocabEntry[] {
  const pool = allVocab.filter((x) => x.id !== v.id);
  const conf = pool.filter((x) => v.confusables?.includes(x.word));
  const rest = shuffle(
    pool.filter((x) => !conf.includes(x)),
    ctx.rng,
  );
  return shuffle(conf, ctx.rng).concat(rest).slice(0, n);
}
function choiceQ(
  base: Omit<ChoiceQuestion, 'format' | 'options' | 'answer'>,
  correct: string,
  wrongs: string[],
  rng: Rng,
  notes?: Record<string, string>,
): ChoiceQuestion {
  const options = shuffle([correct, ...wrongs], rng);
  return {
    ...base,
    format: 'choice',
    options,
    answer: options.indexOf(correct),
    optionNotes: notes ? options.map((o) => notes[o] ?? '') : undefined,
  };
}
function vocabBase(v: VocabEntry, type: QuestionType, ctx: Ctx, prompt: string) {
  return {
    key: `${type}|${v.id}`,
    type,
    category: 'vocab' as const,
    difficulty: ctx.cfg.difficulty,
    prompt,
    grammarKeys: [],
    source: { vocabId: v.id, vocabIds: [v.id], passageId: v.related?.passageId, page: v.related?.page },
    explanation: `${v.word} (${v.pos}) ${v.meaningKo}\n영영풀이: ${v.definition}\n= ${v.definitionKo}\n\n${v.memoryTip}`,
    meaning: `${v.example.en} — ${v.example.ko}`,
    reviewConcepts: [`${v.word}: ${v.definition}`],
  };
}
const vocabPool = (type: QuestionType) => (ctx: Ctx) =>
  ctx.vocab.map((v) => ({ key: `${type}|${v.id}`, data: v, vocabIds: [v.id] }));

const VOCAB_DEFS: AnyDef[] = [
  def<VocabEntry>({
    type: 'vocab-def-choice', category: 'vocab', mode: 'choice', levels: ['easy', 'medium'], weight: 1,
    pool: vocabPool('vocab-def-choice'),
    build: ({ data: v }, ctx) => {
      const others = vocabOthers(v, ctx, 3);
      return choiceQ(
        { ...vocabBase(v, 'vocab-def-choice', ctx, '다음 영영풀이에 해당하는 단어는?'), stem: v.definition, stemLabel: '영영풀이' },
        v.word, others.map((o) => o.word), ctx.rng,
        Object.fromEntries(others.map((o) => [o.word, `${o.word}: ${o.definition} (${o.meaningKo})`])),
      );
    },
  }),
  def<VocabEntry>({
    type: 'vocab-word-to-def', category: 'vocab', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 1,
    pool: vocabPool('vocab-word-to-def'),
    build: ({ data: v }, ctx) => {
      const others = vocabOthers(v, ctx, 3);
      return choiceQ(
        { ...vocabBase(v, 'vocab-word-to-def', ctx, '다음 단어의 영영풀이로 알맞은 것은?'), stem: v.word, stemLabel: v.pos },
        v.definition, others.map((o) => o.definition), ctx.rng,
        Object.fromEntries(others.map((o) => [o.definition, `${o.word}의 영영풀이입니다.`])),
      );
    },
  }),
  def<VocabEntry>({
    type: 'vocab-ko-to-word', category: 'vocab', mode: 'any', levels: ['easy', 'medium', 'hard'], weight: 0.8,
    pool: vocabPool('vocab-ko-to-word'),
    build: ({ data: v }, ctx) => {
      const base = vocabBase(v, 'vocab-ko-to-word', ctx, '다음 뜻을 가진 영어 단어는?');
      if (useWritten(ctx)) {
        const q: BlankQuestion = {
          ...base, format: 'blanks', segments: [`${v.meaningKo} (${v.pos}) → `, { blank: 0 }],
          blanks: [{ answers: [v.word], hint: ctx.cfg.hints ? letterHint(v.word) : undefined }],
          prompt: '다음 뜻을 가진 영어 단어를 쓰시오.',
        };
        return q;
      }
      const others = vocabOthers(v, ctx, 3);
      return choiceQ({ ...base, stem: `${v.meaningKo} (${v.pos})`, stemLabel: '한국어 뜻' }, v.word, others.map((o) => o.word), ctx.rng,
        Object.fromEntries(others.map((o) => [o.word, `${o.word}: ${o.meaningKo}`])));
    },
  }),
  def<VocabEntry>({
    type: 'vocab-word-to-ko', category: 'vocab', mode: 'choice', levels: ['easy', 'medium'], weight: 0.8,
    pool: vocabPool('vocab-word-to-ko'),
    build: ({ data: v }, ctx) => {
      const others = vocabOthers(v, ctx, 3);
      return choiceQ(
        { ...vocabBase(v, 'vocab-word-to-ko', ctx, '다음 단어의 뜻으로 알맞은 것은?'), stem: v.word, stemLabel: v.pos },
        v.meaningKo, others.map((o) => o.meaningKo), ctx.rng,
        Object.fromEntries(others.map((o) => [o.meaningKo, `${o.word}의 뜻입니다.`])),
      );
    },
  }),
  def<VocabEntry>({
    type: 'vocab-def-input', category: 'vocab', mode: 'written', levels: ['medium', 'hard'], weight: 1,
    pool: vocabPool('vocab-def-input'),
    build: ({ data: v }, ctx) => ({
      ...vocabBase(v, 'vocab-def-input', ctx, '영영풀이를 보고 알맞은 단어를 쓰시오.'),
      format: 'blanks', segments: [`"${v.definition}" → `, { blank: 0 }],
      blanks: [{ answers: [v.word], hint: ctx.cfg.hints ? `${v.meaningKo} · ${letterHint(v.word)}` : undefined }],
    }),
  }),
  def<{ v: VocabEntry; k: number }>({
    type: 'vocab-def-blank', category: 'vocab', mode: 'any', levels: ['easy', 'medium', 'hard'], weight: 1,
    pool: (ctx) =>
      ctx.vocab.flatMap((v) =>
        v.keyExpressions
          .map((k, i) => ({ k, i }))
          .filter(({ k }) => findSpan(v.definition, k.en) && k.en.split(' ').length <= 6)
          .map(({ i }) => ({ key: `vocab-def-blank|${v.id}:${i}`, data: { v, k: i }, vocabIds: [v.id] })),
      ),
    build: ({ data: { v, k } }, ctx) => {
      const ke = v.keyExpressions[k];
      const span = findSpan(v.definition, ke.en);
      if (!span) return null;
      const base = { ...vocabBase(v, 'vocab-def-blank', ctx, `${v.word}의 영영풀이에서 빈칸에 들어갈 핵심 표현은?`), key: `vocab-def-blank|${v.id}:${k}` };
      base.explanation = `핵심 표현 "${ke.en}" = ${ke.ko}\n\n` + base.explanation;
      const before = v.definition.slice(0, span.start);
      const after = v.definition.slice(span.end);
      if (useWritten(ctx)) {
        const q: BlankQuestion = {
          ...base, prompt: `${v.word}(${v.meaningKo})의 영영풀이를 완성하시오.`, format: 'blanks',
          segments: [before, { blank: 0 }, after].filter((s) => s !== ''),
          blanks: [{ answers: [ke.en], hint: ctx.cfg.hints ? `${ke.ko} · ${letterHint(ke.en)}` : undefined }],
        };
        return q;
      }
      const wrongs = sample(allVocab.filter((x) => x.id !== v.id).flatMap((x) => x.keyExpressions.map((e) => e.en))
        .filter((e) => normalize(e) !== normalize(ke.en)), 3, ctx.rng);
      return choiceQ({ ...base, stem: `${v.word}: ${before}____${after}`, stemLabel: '영영풀이' }, ke.en, wrongs, ctx.rng);
    },
  }),
  def<VocabEntry>({
    type: 'vocab-spelling', category: 'vocab', mode: 'written', levels: ['easy', 'medium', 'hard'], weight: 0.8,
    pool: vocabPool('vocab-spelling'),
    build: ({ data: v }, ctx) => {
      let hint: string | undefined;
      if (ctx.cfg.hints || ctx.cfg.difficulty === 'easy') {
        hint = ctx.cfg.difficulty === 'hard'
          ? `${v.word.length}글자`
          : ctx.cfg.difficulty === 'medium'
            ? letterHint(v.word)
            : `철자: ${shuffleDifferent(v.word.split(''), ctx.rng, (a, b) => a.join('') === b.join('')).join(' ')}`;
      }
      return {
        ...vocabBase(v, 'vocab-spelling', ctx, '뜻과 영영풀이를 보고 단어의 철자를 정확히 쓰시오.'),
        format: 'blanks', segments: [`${v.meaningKo} (${v.pos}) — ${v.definition} → `, { blank: 0 }],
        blanks: [{ answers: [v.word], hint }],
      };
    },
  }),
  def<VocabEntry[]>({
    type: 'vocab-match', category: 'vocab', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 0.7,
    pool: (ctx) => {
      const n = ctx.cfg.difficulty === 'easy' ? 4 : ctx.cfg.difficulty === 'medium' ? 5 : 6;
      if (ctx.vocab.length < 3) return [];
      const groups = Math.max(1, Math.floor(ctx.vocab.length / n));
      return Array.from({ length: groups }, (_, i) => ({ key: `vocab-match|set${i}`, data: [] as VocabEntry[] }));
    },
    build: (_item, ctx) => {
      const n = Math.min(ctx.vocab.length, ctx.cfg.difficulty === 'easy' ? 4 : ctx.cfg.difficulty === 'medium' ? 5 : 6);
      const words = weightedSample(ctx.vocab, n, (v) => vocabWeight(v, ctx), ctx.rng);
      const ids = words.map((w) => w.id).sort();
      const left = words.map((w) => ({ id: `L-${w.id}`, text: w.word }));
      const right = shuffle(words.map((w) => ({ id: `R-${w.id}`, text: w.definition })), ctx.rng);
      const q: MatchQuestion = {
        key: `vocab-match|${ids.join('+')}`, type: 'vocab-match', category: 'vocab', difficulty: ctx.cfg.difficulty,
        prompt: '단어와 알맞은 영영풀이를 연결하시오.', grammarKeys: [], format: 'match', left, right,
        pairs: Object.fromEntries(words.map((w) => [`L-${w.id}`, `R-${w.id}`])),
        source: { vocabIds: ids },
        explanation: words.map((w) => `${w.word} (${w.meaningKo}): ${w.definition}`).join('\n'),
        reviewConcepts: words.map((w) => w.word),
      };
      return q;
    },
  }),
];

function useWritten(ctx: Ctx): boolean {
  if (ctx.cfg.answerMode === 'written') return true;
  if (ctx.cfg.answerMode === 'choice') return false;
  return ctx.cfg.difficulty === 'hard' ? ctx.rng() < 0.75 : ctx.cfg.difficulty === 'medium' ? ctx.rng() < 0.4 : false;
}

// ───────────────────────── 본문 출제 후보 기반 유형 ─────────────────────────
interface TData {
  lc: LocCandidate;
  t: LocTarget;
}
function targetPool(type: QuestionType, ctx: Ctx, filter: (t: LocTarget) => boolean): PoolItem<TData>[] {
  return ctx.cands.flatMap((lc) =>
    lc.targets
      .filter(filter)
      .map((t) => ({ key: `${type}|${t.gid}`, data: { lc, t }, grammar: [t.t.grammar], sentenceId: lc.c.sentenceId })),
  );
}
function candBase(type: QuestionType, category: Category, lc: LocCandidate, ts: LocTarget[], ctx: Ctx, key: string) {
  const g = grammarOf(ts);
  return {
    key,
    type,
    category,
    difficulty: ctx.cfg.difficulty,
    grammarKeys: g,
    source: srcOf(lc, ts),
    explanation: ts.map((t) => (ts.length > 1 ? `[${t.t.text}] ` : '') + t.t.explanation).join('\n'),
    meaning: lc.ko,
    reviewConcepts: g.map(grammarName),
  };
}
const diffOk = (ctx: Ctx) => (t: LocTarget) =>
  ctx.cfg.difficulty === 'easy' ? t.t.difficulty <= 2 : ctx.cfg.difficulty === 'medium' ? true : t.t.difficulty >= 2;

const CAND_DEFS: AnyDef[] = [
  def<TData>({
    type: 'blank-choice', category: 'blank', mode: 'choice', levels: ['easy', 'medium'], weight: 1.4,
    pool: (ctx) => targetPool('blank-choice', ctx, (t) => validDistractors(t.t).length >= 2 && diffOk(ctx)(t)),
    build: ({ data: { lc, t } }, ctx) => {
      const ds = sample(validDistractors(t.t), 3, ctx.rng).map((d) => fitCase(d, t));
      const segs = segmentsOf(lc.en, [t], 'blank');
      const stem = segs.map((s) => (typeof s === 'string' ? s : '____')).join('');
      const notes = Object.fromEntries(ds.map((d) => [d, `'${d}'는 이 자리에 쓸 수 없습니다. ${t.t.explanation}`]));
      return choiceQ(
        { ...candBase('blank-choice', 'blank', lc, [t], ctx, `blank-choice|${t.gid}`), prompt: '빈칸에 들어갈 말로 가장 알맞은 것은?', stem, hint: blankHint(t.t, ctx) },
        t.t.text, ds, ctx.rng, notes,
      );
    },
  }),
  def<TData>({
    type: 'blank-input', category: 'blank', mode: 'written', levels: ['medium', 'hard'], weight: 1.2,
    pool: (ctx) => targetPool('blank-input', ctx, diffOk(ctx)),
    build: ({ data: { lc, t } }, ctx) => {
      const q: BlankQuestion = {
        ...candBase('blank-input', 'blank', lc, [t], ctx, `blank-input|${t.gid}`),
        prompt: '문맥과 어법에 맞게 빈칸을 완성하시오.', format: 'blanks',
        segments: segmentsOf(lc.en, [t], 'blank') as BlankQuestion['segments'],
        blanks: [{ answers: answersOf(t.t), hint: blankHint(t.t, ctx) }],
        hint: ctx.cfg.hints ? `해석: ${lc.ko}` : undefined,
      };
      return q;
    },
  }),
  def<TData>({
    type: 'blank-verb-form', category: 'blank', mode: 'written', levels: ['medium', 'hard'], weight: 1.1,
    pool: (ctx) => targetPool('blank-verb-form', ctx, (t) => !!t.t.base),
    build: ({ data: { lc, t } }, ctx) => {
      const q: BlankQuestion = {
        ...candBase('blank-verb-form', 'blank', lc, [t], ctx, `blank-verb-form|${t.gid}`),
        prompt: '괄호 안의 단어를 문맥과 어법에 맞는 형태로 바꿔 쓰시오. (필요하면 단어를 추가)', format: 'blanks',
        segments: segmentsOf(lc.en, [t], 'blank') as BlankQuestion['segments'],
        blanks: [{ answers: answersOf(t.t), base: t.t.base, hint: ctx.cfg.hints ? `${grammarName(t.t.grammar)} · ${t.t.text.split(' ').length}단어` : undefined }],
        hint: ctx.cfg.hints ? `해석: ${lc.ko}` : undefined,
      };
      return q;
    },
  }),
  def<LocCandidate>({
    type: 'blank-multi', category: 'blank', mode: 'any', levels: ['medium', 'hard'], weight: 1.2,
    pool: (ctx) =>
      ctx.cands
        .filter((lc) => maxNonOverlapping(lc.targets) >= 2)
        .map((lc) => ({ key: `blank-multi|${lc.c.id}`, data: lc, grammar: grammarOf(lc.targets), sentenceId: lc.c.sentenceId })),
    build: ({ data: lc }, ctx) => {
      const choiceOnly = ctx.cfg.answerMode === 'choice';
      // 객관식이면 오답 후보가 있는 빈칸만 쓰고, 조합 수를 고려해 최대 3개
      const elig = choiceOnly ? lc.targets.filter((t) => validDistractors(t.t).length) : lc.targets;
      const maxN = choiceOnly ? 3 : ctx.cfg.difficulty === 'hard' ? 4 : 3;
      if (maxNonOverlapping(elig) < 2) return null;
      const n = randInt(ctx.rng, 2, Math.min(maxN, maxNonOverlapping(elig)));
      const ts = pickNonOverlapping(elig, n, ctx.rng);
      if (ts.length < 2) return null;
      const setKey = ts.map((t) => t.t.id).sort().join('+');
      if (ctx.cfg.excludeTargetSets?.some((s) => s.slice().sort().join('+') === ts.map((t) => t.gid).sort().join('+'))) return null;
      if (choiceOnly) {
        return comboChoice(
          {
            ...candBase('blank-multi', 'blank', lc, ts, ctx, `blank-multi|${lc.c.id}:${setKey}`),
            prompt: `빈칸 ${ts.map((_, i) => LABELS[i]).join(', ')}에 들어갈 말로 가장 적절한 것은?`,
            hint: ctx.cfg.hints ? `해석: ${lc.ko}` : undefined,
          },
          lc, ts, ts.map((t) => ({ correct: t.t.text, wrongs: sample(validDistractors(t.t), 2, ctx.rng).map((d) => fitCase(d, t)) })), false, ctx.rng,
        );
      }
      const written = useWritten(ctx) || ctx.cfg.answerMode === 'written';
      const blanks: BlankSlot[] = ts.map((t) => {
        const ds = validDistractors(t.t);
        return written || ds.length < 1
          ? { answers: answersOf(t.t), hint: blankHint(t.t, ctx) }
          : { answers: answersOf(t.t), options: shuffle([t.t.text, ...sample(ds, 2, ctx.rng)].map((o) => fitCase(o, t)), ctx.rng) };
      });
      const q: BlankQuestion = {
        ...candBase('blank-multi', 'blank', lc, ts, ctx, `blank-multi|${lc.c.id}:${setKey}`),
        prompt: written ? '문맥과 어법에 맞게 각 빈칸을 완성하시오. (빈칸별 채점)' : '각 빈칸에 들어갈 알맞은 말을 고르시오. (빈칸별 채점)',
        format: 'blanks', segments: segmentsOf(lc.en, ts, 'blank') as BlankQuestion['segments'], blanks,
        hint: ctx.cfg.hints ? `해석: ${lc.ko}` : undefined,
      };
      return q;
    },
  }),
  def<{ lc: LocCandidate; t?: LocTarget; chunk?: string }>({
    type: 'blank-phrase', category: 'blank', mode: 'written', levels: ['medium', 'hard'], weight: 0.9,
    pool: (ctx) => {
      const out: PoolItem<{ lc: LocCandidate; t?: LocTarget; chunk?: string }>[] = [];
      for (const lc of ctx.cands) {
        for (const t of lc.targets)
          if (t.t.text.split(' ').length >= 3)
            out.push({ key: `blank-phrase|${t.gid}`, data: { lc, t }, grammar: [t.t.grammar], sentenceId: lc.c.sentenceId });
        const s = lc.c.source === 'passage' ? getSentence(lc.c.sentenceId) : undefined;
        // 문법 필터(같은 문법 변형)일 때는 문법과 무관한 '끊어 읽기 구절' 빈칸을 내지 않는다
        if (s && !ctx.cfg.grammarFilter?.length)
          s.chunks.split(' / ').forEach((ch, i) => {
            const words = ch.replace(/[.,:;?!"]+$/g, '').split(' ').length;
            if (words >= 4 && words <= 9 && findSpan(lc.en, ch.replace(/[.,:;?!"]+$/g, '')))
              out.push({ key: `blank-phrase|${s.id}#${i}`, data: { lc, chunk: ch.replace(/[.,:;?!"]+$/g, '') }, sentenceId: s.id, grammar: grammarOf(lc.targets) });
          });
      }
      return out;
    },
    build: ({ key, data: { lc, t, chunk } }, ctx) => {
      const text = t ? t.t.text : (chunk as string);
      const span = t ? t : findSpan(lc.en, text);
      if (!span) return null;
      const ts = t ? [t] : lc.targets.filter((x) => x.start >= span.start && x.end <= span.end);
      const q: BlankQuestion = {
        ...candBase('blank-phrase', 'blank', lc, ts, ctx, key),
        prompt: '우리말 해석을 참고하여 빈칸의 핵심 구절을 완성하시오.', format: 'blanks',
        segments: segmentsOf(lc.en, [span], 'blank') as BlankQuestion['segments'],
        blanks: [{ answers: t ? answersOf(t.t) : [text], hint: ctx.cfg.hints ? `${text.split(' ').length}단어 · 첫 단어 '${text.split(' ')[0]}'` : undefined }],
        hint: `해석: ${lc.ko}`,
        allowSelfGrade: true,
        explanation: (ts.length ? ts.map((x) => x.t.explanation).join('\n') + '\n' : '') + `핵심 구절: ${text}`,
      };
      return q;
    },
  }),
  def<LocCandidate>({
    type: 'grammar-select', category: 'grammar', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 1.3,
    pool: (ctx) =>
      ctx.cands
        .filter((lc) => lc.targets.some((t) => isGrammarish(t) && validDistractors(t.t).length))
        .map((lc) => ({ key: `grammar-select|${lc.c.id}`, data: lc, grammar: grammarOf(lc.targets.filter(isGrammarish)), sentenceId: lc.c.sentenceId })),
    build: ({ data: lc }, ctx) => {
      const elig = lc.targets.filter((t) => isGrammarish(t) && validDistractors(t.t).length && diffOk(ctx)(t));
      const pool = elig.length ? elig : lc.targets.filter((t) => isGrammarish(t) && validDistractors(t.t).length);
      // 객관식 모드에서는 보통 난이도도 (A)(B) 두 괄호 조합형으로 낸다 (학교 시험 형식)
      const multi = ctx.cfg.difficulty === 'hard' ? 3 : ctx.cfg.difficulty === 'medium' && ctx.cfg.answerMode === 'choice' ? 2 : 1;
      const n = Math.min(multi, maxNonOverlapping(pool));
      const ts = pickNonOverlapping(weightedSample(pool, pool.length, (t) => grammarWeight([t.t.grammar], ctx), ctx.rng), n, ctx.rng);
      if (!ts.length) return null;
      if (ctx.cfg.answerMode === 'choice' && ts.length > 1) {
        const key = `grammar-select|${lc.c.id}:${ts.map((t) => t.t.id).join('+')}`;
        return comboChoice(
          {
            ...candBase('grammar-select', 'grammar', lc, ts, ctx, key),
            prompt: `${ts.map((_, i) => LABELS[i]).join(', ')}의 각 괄호 안에서 어법에 맞는 표현으로 가장 적절한 것은?`,
            hint: ctx.cfg.hints ? ts.map((t) => grammarName(t.t.grammar)).join(', ') : undefined,
          },
          lc, ts, ts.map((t) => ({ correct: t.t.text, wrongs: [fitCase(sample(validDistractors(t.t), 1, ctx.rng)[0], t)] })), true, ctx.rng,
        );
      }
      if (ctx.cfg.answerMode === 'choice') {
        // 괄호가 하나뿐이면: 빈칸에 들어갈 어법상 알맞은 말 고르기
        const t = ts[0];
        const stem = segmentsOf(lc.en, [t], 'blank').map((x) => (typeof x === 'string' ? x : '________')).join('');
        return choiceQ(
          {
            ...candBase('grammar-select', 'grammar', lc, [t], ctx, `grammar-select|${lc.c.id}:${t.t.id}`),
            prompt: '빈칸에 들어갈 말로 어법상 알맞은 것은?', stem,
            hint: ctx.cfg.hints ? grammarName(t.t.grammar) : undefined,
          },
          t.t.text, sample(validDistractors(t.t), 4, ctx.rng).map((d) => fitCase(d, t)), ctx.rng,
        );
      }
      const blanks: BlankSlot[] = ts.map((t) => ({
        answers: answersOf(t.t),
        options: shuffle([t.t.text, fitCase(sample(validDistractors(t.t), 1, ctx.rng)[0], t)], ctx.rng),
      }));
      const q: BlankQuestion = {
        ...candBase('grammar-select', 'grammar', lc, ts, ctx, `grammar-select|${lc.c.id}:${ts.map((t) => t.t.id).join('+')}`),
        prompt: ts.length > 1 ? '(A)~(C)의 각 괄호 안에서 어법상 알맞은 것을 고르시오.' : '괄호 안에서 어법상 알맞은 것을 고르시오.',
        format: 'blanks', segments: segmentsOf(lc.en, ts, 'blank') as BlankQuestion['segments'], blanks,
        hint: ctx.cfg.hints ? ts.map((t) => grammarName(t.t.grammar)).join(', ') : undefined,
      };
      return q;
    },
  }),
  ...(['grammar-error', 'grammar-correct'] as const).map((type) =>
    def<LocCandidate>({
      type, category: 'grammar', mode: type === 'grammar-error' ? 'choice' : 'written',
      levels: type === 'grammar-error' ? ['medium', 'hard'] : ['medium', 'hard'], weight: 1.1,
      pool: (ctx) =>
        ctx.cands
          .filter((lc) => maxNonOverlapping(lc.targets.filter(isGrammarish)) >= 3)
          .map((lc) => ({ key: `${type}|${lc.c.id}`, data: lc, grammar: grammarOf(lc.targets.filter(isGrammarish)), sentenceId: lc.c.sentenceId })),
      build: ({ data: lc }, ctx) => {
        const elig = lc.targets.filter(isGrammarish);
        const n = Math.min(maxNonOverlapping(elig), ctx.cfg.difficulty === 'hard' ? 5 : 4);
        const marks = pickNonOverlapping(elig, Math.max(3, n), ctx.rng);
        const wrongCands = marks.filter((t) => validDistractors(t.t).length);
        const wrong = weightedPick(wrongCands, (t) => grammarWeight([t.t.grammar], ctx), ctx.rng);
        if (!wrong || marks.length < 3) return null;
        const wrongIndex = marks.indexOf(wrong);
        const bad = fitCase(sample(validDistractors(wrong.t), 1, ctx.rng)[0], wrong);
        const q: ErrorQuestion = {
          ...candBase(type, 'grammar', lc, [wrong], ctx, `${type}|${wrong.gid}`),
          prompt: type === 'grammar-error' ? '밑줄 친 부분 중 어법상 틀린 것은?' : '밑줄 친 부분 중 어법상 틀린 것을 찾아 바르게 고치시오.',
          format: 'error', segments: segmentsOf(lc.en, marks, 'mark') as ErrorQuestion['segments'],
          marks: marks.map((m, i) => (i === wrongIndex ? bad : m.t.text)), wrongIndex,
          corrections: answersOf(wrong.t), requireCorrection: type === 'grammar-correct',
          explanation: `틀린 부분: ${bad} → ${wrong.t.text}\n${wrong.t.explanation}`,
          hint: ctx.cfg.hints ? `확인할 문법: ${Array.from(new Set(marks.map((m) => grammarName(m.t.grammar)))).join(', ')}` : undefined,
        };
        return q;
      },
    }),
  ),
  def<TData>({
    type: 'reading-context', category: 'reading', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 0.8,
    pool: (ctx) => targetPool('reading-context', ctx, (t) => t.t.kind === 'vocab' && validDistractors(t.t).length >= 2 && ctx.cands.length > 0),
    build: ({ data: { lc, t } }, ctx) => {
      const s = getSentence(lc.c.sentenceId);
      const prev = s ? neighbor(s, -1) : undefined;
      const ds = sample(validDistractors(t.t), 3, ctx.rng).map((d) => fitCase(d, t));
      const stem = (prev ? prev.en + ' ' : '') + segmentsOf(lc.en, [t], 'blank').map((x) => (typeof x === 'string' ? x : '____')).join('');
      return choiceQ(
        { ...candBase('reading-context', 'reading', lc, [t], ctx, `reading-context|${t.gid}`), prompt: '문맥상 빈칸에 들어갈 말로 가장 적절한 것은?', stem },
        t.t.text, ds, ctx.rng,
      );
    },
  }),
  def<{ lc: LocCandidate; chunks: string[] }>({
    type: 'compose-complete', category: 'translation', mode: 'written', levels: ['medium', 'hard'], weight: 0.8,
    pool: (ctx) =>
      ctx.cands
        .filter((lc) => lc.c.source === 'passage')
        .map((lc) => ({ lc, s: getSentence(lc.c.sentenceId) }))
        .filter(({ s }) => s && s.chunks.split(' / ').length >= 3)
        .map(({ lc, s }) => ({ key: `compose-complete|${s!.id}`, data: { lc, chunks: s!.chunks.split(' / ') }, sentenceId: s!.id, grammar: grammarOf(lc.targets) })),
    build: ({ key, data: { lc, chunks } }, ctx) => {
      const clean = chunks.map((c) => c.replace(/[.,:;?!"]+$/g, '').replace(/^"/, ''));
      const idx = clean.map((c, i) => ({ c, i })).filter(({ c }) => c.split(' ').length >= 2 && findSpan(lc.en, c));
      const n = ctx.cfg.difficulty === 'hard' ? Math.min(2, idx.length) : 1;
      const chosen = sample(idx, n, ctx.rng).sort((a, b) => a.i - b.i);
      if (!chosen.length) return null;
      let from = 0;
      const spans: { start: number; end: number }[] = [];
      for (const ch of chosen) {
        const sp = findSpan(lc.en.slice(from), ch.c);
        if (!sp) return null;
        spans.push({ start: sp.start + from, end: sp.end + from });
        from += sp.end;
      }
      const q: BlankQuestion = {
        ...candBase('compose-complete', 'translation', lc, [], ctx, `${key}:${chosen.map((c) => c.i).join('+')}`),
        grammarKeys: grammarOf(lc.targets.filter((t) => spans.some((s) => t.start >= s.start && t.end <= s.end))),
        prompt: '우리말 뜻이 되도록 주어진 영어 표현에 이어 빈칸을 영작하시오.',
        format: 'blanks', segments: segmentsOf(lc.en, spans, 'blank') as BlankQuestion['segments'],
        blanks: chosen.map((c) => ({ answers: [c.c], hint: ctx.cfg.hints ? `${c.c.split(' ').length}단어 · '${c.c.split(' ')[0]} ...'` : undefined })),
        hint: `우리말: ${lc.ko}`,
        allowSelfGrade: true,
        explanation: `모범 답안: ${chosen.map((c) => c.c).join(' / ')}\n다른 표현이라도 뜻과 어법이 맞으면 스스로 정답 처리할 수 있습니다.`,
      };
      return q;
    },
  }),
];

// ───────────────────────── 본문 문장·문단 기반 유형 ─────────────────────────
function neighbor(s: Sentence, dir: -1 | 1): Sentence | undefined {
  const p = getPassage(s.passageId);
  if (!p) return undefined;
  const list = p.sentences.slice().sort((a, b) => a.order - b.order);
  return list[list.findIndex((x) => x.id === s.id) + dir];
}
/**
 * 해석 문제용 본문 문맥: 같은 문단의 앞·뒤 문장과 함께 해석할 문장에 밑줄을 친다.
 * 문단에 문장이 하나뿐이면 바로 앞뒤 문단의 인접 문장을 쓴다.
 */
function contextStem(s: Sentence): { stem: string; label: string; hasContext: boolean } {
  const prev = neighbor(s, -1);
  const next = neighbor(s, 1);
  const sameP = (x?: Sentence) => !!x && x.paragraphId === s.paragraphId;
  const alone = !sameP(prev) && !sameP(next);
  const before = sameP(prev) || (alone && prev) ? prev : undefined;
  const after = sameP(next) || (alone && next) ? next : undefined;
  const parts = [before?.en, `<u>${s.en}</u>`, after?.en].filter(Boolean);
  return { stem: parts.join(' '), label: `본문 p.${s.page} · 밑줄 친 문장을 해석`, hasContext: parts.length > 1 };
}
function sentBase(type: QuestionType, category: Category, s: Sentence, ctx: Ctx, key: string) {
  const grammar = grammarOf(allCandidates.filter((c) => c.sentenceId === s.id).flatMap((c) => locate(c).targets));
  return {
    key,
    type,
    category,
    difficulty: ctx.cfg.difficulty,
    grammarKeys: grammar.slice(0, 3),
    source: { passageId: s.passageId, page: s.page, sentenceId: s.id },
    explanation: [`끊어 읽기: ${s.chunks}`, ...(s.notes ?? [])].join('\n'),
    meaning: s.ko,
    reviewConcepts: grammar.slice(0, 3).map(grammarName),
  };
}
function sentencePool(type: QuestionType, ctx: Ctx, f: (s: Sentence) => boolean) {
  return ctx.sentences.filter(f).map((s) => ({ key: `${type}|${s.id}`, data: s, sentenceId: s.id }));
}
const wordLimit = (ctx: Ctx) => (ctx.cfg.difficulty === 'easy' ? 9 : ctx.cfg.difficulty === 'medium' ? 13 : 18);
const sameSeq = (a: { text: string }[], b: readonly { text: string }[]) => a.map((x) => x.text).join('\u0001') === b.map((x) => x.text).join('\u0001');

function orderQ(
  base: Omit<ReturnType<typeof sentBase>, 'source' | 'meaning' | 'reviewConcepts'> & { source: SourceRef; meaning?: string; reviewConcepts?: string[] },
  prompt: string,
  unit: OrderQuestion['unit'],
  texts: string[],
  ctx: Ctx,
  extra: Partial<OrderQuestion> = {},
): OrderQuestion | ChoiceQuestion {
  if (ctx.cfg.answerMode === 'choice') return orderAsChoice(base, prompt, unit, texts, ctx, extra);
  const items = texts.map((text, i) => ({ id: `i${i}`, text }));
  return {
    ...base,
    prompt,
    format: 'order',
    unit,
    items: shuffleDifferent(items, ctx.rng, sameSeq),
    correct: texts,
    joiner: unit === 'word' || unit === 'chunk' ? ' ' : '\n',
    ...extra,
  };
}

// ───────────────────────── 객관식 변환 (학교 시험 형식) ─────────────────────────
const LABELS = ['(A)', '(B)', '(C)', '(D)', '(E)', '(F)', '(G)', '(H)'];

/** 정답 순열과 다른 순열을 최대 k개 무작위로 만든다 */
function otherPermutations(n: number, k: number, rng: Rng): number[][] {
  const id = Array.from({ length: n }, (_, i) => i);
  const seen = new Set([id.join(',')]);
  const out: number[][] = [];
  for (let tries = 0; out.length < k && tries < 200; tries++) {
    const p = shuffle(id, rng);
    const s = p.join(',');
    if (!seen.has(s)) (seen.add(s), out.push(p));
  }
  return out;
}

/** 배열 문제를 5지선다로: 단어는 'n번째 단어', 구절은 '바르게 배열한 문장', 문장·문단은 '(A)-(B)-(C) 순서' */
function orderAsChoice(
  base: Parameters<typeof orderQ>[0],
  prompt: string,
  unit: OrderQuestion['unit'],
  texts: string[],
  ctx: Ctx,
  extra: Partial<OrderQuestion>,
): ChoiceQuestion {
  const rng = ctx.rng;
  const koLine = extra.ko ? `${extra.ko}\n\n` : '';
  if (unit === 'word' || unit === 'chunk') {
    const shown = shuffleDifferent(texts, rng, (a, b) => a.join('\u0001') === b.join('\u0001'));
    const box = `[ ${shown.join(' / ')} ]${extra.context ? `\n(${extra.context})` : ''}`;
    if (unit === 'word') {
      const key = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
      const uniq = texts.map((_, i) => i).filter((i) => i > 0 && texts.filter((w) => key(w) === key(texts[i])).length === 1);
      if (uniq.length) {
        const pos = uniq[Math.floor(rng() * uniq.length)];
        const correct = texts[pos];
        const others = Array.from(new Map(texts.filter((w) => key(w) !== key(correct)).map((w) => [key(w), w])).values());
        return choiceQ(
          {
            ...base,
            prompt: `우리말과 뜻이 같도록 주어진 단어를 배열할 때, ${pos + 1}번째로 오는 단어는?`,
            stem: koLine + box,
            explanation: `완성 문장: ${texts.join(' ')}\n${base.explanation}`,
          },
          correct, sample(others, 4, rng), rng,
        );
      }
    }
    // 구절 배열(또는 단어 위치를 묻기 어려운 경우): 바르게 배열한 문장 고르기
    // 문장 끝 부호는 떼어 두었다가 모든 선택지 끝에 똑같이 붙인다 (중간에 마침표가 끼지 않게)
    const last = splitTrailingPunct(texts[texts.length - 1]);
    const parts = [...texts.slice(0, -1), last.body];
    // 첫 덩어리의 대문자가 정답 힌트가 되지 않도록 소문자로 바꾸고, 선택지마다 첫 글자만 대문자로 쓴다
    // (고유명사·I 는 그대로: 본문에 소문자 형태가 있는 일반 단어만 바꾼다)
    const firstWord = parts[0].split(' ')[0].replace(/[^A-Za-z']/g, '');
    if (firstWord && firstWord !== 'I' && /^[A-Z][a-z']*$/.test(firstWord) && isCommonWord(firstWord.toLowerCase())) parts[0] = parts[0][0].toLowerCase() + parts[0].slice(1);
    const end = unit === 'word' ? (extra.context?.match(/[.?!]+$/)?.[0] ?? '') : last.punct;
    const sentence = (p: string[]) => {
      const body = capFirst(p.join(' ')).replace(/,$/, ''); // 'U.S.' 같은 약어나 쉼표로 끝나면 부호가 겹치지 않게
      return /[.?!]$/.test(body) && end.startsWith('.') ? body : body + end;
    };
    const correct = sentence(parts);
    const wrongs = new Set<string>();
    for (let tries = 0; wrongs.size < 4 && tries < 200; tries++) {
      const p = parts.slice();
      const i = Math.floor(rng() * p.length);
      // 대부분은 이웃한 두 덩어리를 바꾸고, 가끔은 멀리 떨어진 덩어리를 바꾼다
      const j = rng() < 0.7 ? Math.min(p.length - 1, i + 1) : Math.floor(rng() * p.length);
      if (i === j) continue;
      [p[i], p[j]] = [p[j], p[i]];
      const s = sentence(p);
      if (normalize(s) !== normalize(correct)) wrongs.add(s);
    }
    return choiceQ(
      { ...base, prompt: `우리말과 뜻이 같도록 주어진 ${unit === 'word' ? '단어를' : '구절을'} 바르게 배열한 것은?`, stem: koLine + `[ ${shuffle(parts, rng).join(' / ')} ]` },
      correct, Array.from(wrongs), rng,
    );
  }
  // 문장·문단·흐름: (A)(B)(C) 순서 고르기
  const order = shuffleDifferent(texts.map((_, i) => i), rng, (a, b) => a.join() === b.join());
  const labelOf = new Map(order.map((ti, li) => [ti, LABELS[li]]));
  const seq = (perm: number[]) => perm.map((ti) => labelOf.get(ti)).join(' - ');
  const correct = seq(texts.map((_, i) => i));
  const wrongs = otherPermutations(texts.length, 4, rng).map(seq);
  const stem = (extra.context ? `${extra.context}\n\n` : '') + order.map((ti, li) => `${LABELS[li]} ${texts[ti]}`).join('\n\n');
  return choiceQ(
    {
      ...base,
      prompt: unit === 'sentence' ? '주어진 문장 다음에 이어질 글의 순서로 가장 적절한 것은?' : prompt.replace(/배열하시오\.$/, '배열한 것으로 가장 적절한 것은?'),
      stem,
      stemLabel: extra.context ? '주어진 문장' : undefined,
    },
    correct, wrongs, rng,
  );
}

/**
 * 여러 빈칸·괄호를 하나의 5지선다로: (A), (B), (C)에 들어갈 말의 조합 고르기
 * bracket=true면 본문에 [정답 / 오답] 괄호를 보여 준다(어법 선택형).
 */
function comboChoice(
  base: Omit<ChoiceQuestion, 'format' | 'options' | 'answer' | 'stem'>,
  lc: LocCandidate,
  ts: LocTarget[],
  slots: { correct: string; wrongs: string[] }[],
  bracket: boolean,
  rng: Rng,
): ChoiceQuestion {
  const stem = segmentsOf(lc.en, ts, 'blank')
    .map((s) => {
      if (typeof s === 'string') return s;
      const i = (s as { blank: number }).blank;
      // 괄호 하나가 두 줄로 쪼개지지 않도록 공백을 줄바꿈 없는 공백( )으로 묶는다 (너무 길면 CSS가 알아서 끊음)
      const nb = (t: string) => t.replace(/ /g, ' ');
      return bracket ? nb(`${LABELS[i]} [${shuffle([slots[i].correct, ...slots[i].wrongs], rng).join(' / ')}]`) : nb(`${LABELS[i]} ________`);
    })
    .join('');
  const fmt = (vals: string[]) => vals.join('  …  ');
  const correct = fmt(slots.map((s) => s.correct));
  const wrongs = new Set<string>();
  const total = slots.reduce((n, s) => n * (s.wrongs.length + 1), 1) - 1;
  for (let tries = 0; wrongs.size < Math.min(4, total) && tries < 300; tries++) {
    const vals = slots.map((s) => (rng() < 0.5 || !s.wrongs.length ? s.correct : s.wrongs[Math.floor(rng() * s.wrongs.length)]));
    const v = fmt(vals);
    if (v !== correct) wrongs.add(v);
  }
  return choiceQ({ ...base, stem }, correct, Array.from(wrongs), rng);
}

/** 범위 안의 본문별 문장 배열 (순서대로) */
function sentencesByPassage(ctx: Ctx): Sentence[][] {
  return ctx.passages.map((p) => ctx.sentences.filter((s) => s.passageId === p.id)).filter((l) => l.length);
}
/** order 간격이 너무 크면(본문 일부 생략) 흐름이 끊긴 것으로 본다 */
const contiguous = (list: Sentence[]) => list.every((s, i) => i === 0 || s.order - list[i - 1].order <= 2);

const SENT_DEFS: AnyDef[] = [
  def<Sentence>({
    type: 'order-words', category: 'order', mode: 'any', levels: ['easy', 'medium', 'hard'], weight: 1,
    pool: (ctx) => sentencePool('order-words', ctx, (s) => {
      const n = splitWords(s.en).length;
      return n >= 5 && n <= wordLimit(ctx);
    }),
    build: ({ key, data: s }, ctx) => {
      const { body, punct } = splitTrailingPunct(s.en);
      return orderQ(sentBase('order-words', 'order', s, ctx, key), '우리말과 뜻이 같도록 주어진 단어를 바르게 배열하시오.', 'word', splitWords(body), ctx, {
        ko: s.ko, context: punct ? `문장 끝: ${punct}` : undefined,
      });
    },
  }),
  def<Sentence>({
    type: 'order-chunks', category: 'order', mode: 'any', levels: ['easy', 'medium', 'hard'], weight: 1,
    pool: (ctx) => sentencePool('order-chunks', ctx, (s) => {
      const n = s.chunks.split(' / ').length;
      return n >= 3 && n <= (ctx.cfg.difficulty === 'easy' ? 4 : 8);
    }),
    build: ({ key, data: s }, ctx) =>
      orderQ(sentBase('order-chunks', 'order', s, ctx, key), '우리말과 뜻이 같도록 주어진 구절을 바르게 배열하시오.', 'chunk', s.chunks.split(' / '), ctx, { ko: s.ko }),
  }),
  def<Sentence[]>({
    type: 'order-sentences', category: 'order', mode: 'any', levels: ['medium', 'hard'], weight: 1,
    pool: (ctx) => {
      const size = ctx.cfg.difficulty === 'hard' ? 5 : 4;
      return sentencesByPassage(ctx).flatMap((list) => {
        const out: PoolItem<Sentence[]>[] = [];
        for (let i = 0; i + size <= list.length; i++) {
          const win = list.slice(i, i + size);
          if (contiguous(win)) out.push({ key: `order-sentences|${win.map((s) => s.id).join('+')}`, data: win, sentenceId: win[0].id });
        }
        return out;
      });
    },
    build: ({ key, data: win }, ctx) => {
      const [first, ...rest] = win;
      const pages = Array.from(new Set(win.map((s) => s.page)));
      const base = sentBase('order-sentences', 'order', first, ctx, key);
      return orderQ(
        { ...base, source: { passageId: first.passageId, pages, sentenceIds: win.map((s) => s.id), page: first.page }, explanation: win.map((s) => `${s.en}\n→ ${s.ko}`).join('\n'), meaning: win.map((s) => s.ko).join(' ') },
        '주어진 문장 다음에 이어질 글의 순서로 알맞게 배열하시오.', 'sentence', rest.map((s) => s.en), ctx, { context: first.en },
      );
    },
  }),
  def<{ p: Passage; ids: string[] }>({
    type: 'order-paragraphs', category: 'order', mode: 'any', levels: ['hard', 'medium'], weight: 0.7,
    pool: (ctx) =>
      ctx.passages.flatMap((p) => {
        const paras = p.paragraphs.filter((pa) => (!ctx.pages || ctx.pages.has(pa.page)) && p.sentences.some((s) => s.paragraphId === pa.id));
        const out: PoolItem<{ p: Passage; ids: string[] }>[] = [];
        for (let i = 0; i + 4 <= paras.length; i++) {
          const ids = paras.slice(i, i + 4).map((x) => x.id);
          out.push({ key: `order-paragraphs|${ids.join('+')}`, data: { p, ids } });
        }
        return out;
      }),
    build: ({ key, data: { p, ids } }, ctx) => {
      const paras = ids.map((id) => p.paragraphs.find((x) => x.id === id)!);
      const firstSent = (id: string) => p.sentences.filter((s) => s.paragraphId === id).sort((a, b) => a.order - b.order)[0];
      const texts = paras.map((pa) => `${firstSent(pa.id).en}  (${pa.summary})`);
      const q = orderQ(
        { key, type: 'order-paragraphs', category: 'order', difficulty: ctx.cfg.difficulty, grammarKeys: ['connector'],
          source: { passageId: p.id, pages: Array.from(new Set(paras.map((x) => x.page))) },
          explanation: paras.map((pa) => `p.${pa.page} ${pa.role}: ${pa.summary}`).join('\n'), reviewConcepts: ['글의 흐름', '연결어'] },
        '다음 문단들(첫 문장과 요지)을 글의 순서에 맞게 배열하시오.', 'paragraph', texts, ctx,
      );
      return q;
    },
  }),
  def<Passage>({
    type: 'order-flow', category: 'order', mode: 'any', levels: ['easy', 'medium', 'hard'], weight: 0.5,
    pool: (ctx) =>
      ctx.pages ? [] : ctx.passages.map((p) => ({ key: `order-flow|${p.id}`, data: p })),
    build: ({ key, data: p }, ctx) =>
      orderQ(
        { key, type: 'order-flow', category: 'order', difficulty: ctx.cfg.difficulty, grammarKeys: [],
          source: { passageId: p.id, pages: p.flow.flatMap((f) => f.pages) },
          explanation: p.flow.map((f, i) => `${i + 1}. ${f.title} (p.${f.pages.join(', ')}): ${f.desc}`).join('\n'), reviewConcepts: ['글의 흐름'] },
        `${p.title} – 글의 핵심 내용을 순서대로 배열하시오.`, 'flow', p.flow.map((f) => f.desc), ctx,
      ),
  }),
  def<{ s: Sentence; list: Sentence[] }>({
    type: 'insertion', category: 'order', mode: 'choice', levels: ['medium', 'hard'], weight: 0.9,
    pool: (ctx) =>
      sentencesByPassage(ctx).flatMap((list) =>
        list.filter((s) => s.insertable).map((s) => ({ key: `insertion|${s.id}`, data: { s, list }, sentenceId: s.id })),
      ),
    build: ({ key, data: { s, list } }, ctx) => {
      const i = list.indexOf(s);
      const others = list.filter((x) => x !== s);
      const before = Math.min(i, randInt(ctx.rng, 1, 3));
      const start = Math.max(0, Math.min(i - before, others.length - 4));
      const win = others.slice(start, start + 4);
      if (win.length < 3) return null;
      const answer = win.filter((x) => x.order < s.order).length;
      const all = [...win.slice(0, answer), s, ...win.slice(answer)];
      if (!contiguous(all)) return null;
      const q: InsertQuestion = {
        ...sentBase('insertion', 'order', s, ctx, `${key}@${win[0].id}`),
        source: { passageId: s.passageId, page: s.page, sentenceId: s.id, sentenceIds: all.map((x) => x.id) },
        prompt: '글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 적절한 곳은?',
        format: 'insert', given: s.en, sentences: win.map((x) => x.en), answer,
        explanation: `${s.en}\n→ ${s.ko}\n\n앞뒤 단서: ${[...(s.notes ?? []).filter((n) => /=|가리키|연결|However|대조|결과/.test(n))].join(' / ') || '지시어·연결어와 내용의 흐름을 확인하세요.'}`,
        hint: ctx.cfg.hints ? '주어진 문장의 지시어·연결어가 가리키는 내용을 앞 문장에서 찾으세요.' : undefined,
      };
      return q;
    },
  }),
  def<Sentence>({
    type: 'translate-choice', category: 'translation', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 1,
    pool: (ctx) => sentencePool('translate-choice', ctx, (s) => (s.koWrong?.length ?? 0) >= 2),
    build: ({ key, data: s }, ctx) => {
      const wrong = (s.koWrong ?? []).slice(0, 3);
      if (wrong.length < 3) {
        const filler = sample(ctx.sentences.filter((x) => x.id !== s.id && x.passageId === s.passageId), 1, ctx.rng)[0];
        if (filler) wrong.push(filler.ko);
      }
      const c = contextStem(s);
      return choiceQ(
        { ...sentBase('translate-choice', 'translation', s, ctx, key),
          prompt: c.hasContext ? '다음 글의 밑줄 친 문장의 해석으로 가장 알맞은 것은?' : '다음 문장의 해석으로 가장 알맞은 것은?',
          stem: c.hasContext ? c.stem : s.en, stemLabel: c.hasContext ? c.label : undefined },
        s.ko, wrong, ctx.rng,
      );
    },
  }),
  def<Sentence>({
    type: 'translate-free', category: 'translation', mode: 'written', levels: ['medium', 'hard'], weight: 0.9,
    pool: (ctx) => sentencePool('translate-free', ctx, (s) => (s.keyPoints?.length ?? 0) > 0),
    build: ({ key, data: s }, ctx) => {
      const reverse = ctx.cfg.difficulty === 'hard' && splitWords(s.en).length <= 16 && ctx.rng() < 0.4;
      const c = contextStem(s);
      const withCtx = !reverse && c.hasContext;
      const q: SelfQuestion = {
        ...sentBase('translate-free', 'translation', s, ctx, reverse ? `${key}:ko2en` : key),
        prompt: reverse
          ? '다음 우리말을 영어로 옮기시오. 모범 답안과 비교해 스스로 채점하세요.'
          : withCtx ? '다음 글의 밑줄 친 문장을 우리말로 해석하시오. 모범 해석과 비교해 스스로 채점하세요.' : '다음 문장을 우리말로 해석하시오. 모범 해석과 비교해 스스로 채점하세요.',
        format: 'self', stem: reverse ? s.ko : withCtx ? c.stem : s.en, stemLabel: withCtx ? c.label : undefined,
        modelAnswer: reverse ? s.en : s.ko, keyPoints: s.keyPoints ?? [],
        hint: ctx.cfg.hints ? `끊어 읽기: ${s.chunks}` : undefined,
      };
      return q;
    },
  }),
];

// ───────────────────────── 독해 유형 ─────────────────────────
const READING_DEFS: AnyDef[] = [
  def<{ p: Passage; i: number }>({
    type: 'reading', category: 'reading', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 1.2,
    pool: (ctx) =>
      ctx.passages.flatMap((p) =>
        p.readingQuestions
          .map((r, i) => ({ r, i }))
          .filter(({ r }) => !ctx.pages || r.pages.every((pg) => ctx.pages!.has(pg)))
          .map(({ r, i }) => ({ key: `reading|${r.id}`, data: { p, i } })),
      ),
    build: ({ key, data: { p, i } }, ctx) => {
      const r = p.readingQuestions[i];
      const correct = r.options[r.answer];
      const q = choiceQ(
        { key, type: 'reading', category: 'reading', difficulty: ctx.cfg.difficulty, prompt: r.question, grammarKeys: [],
          stem: r.passageExcerpt, source: { passageId: p.id, pages: r.pages, page: r.pages[0], readingId: r.id },
          explanation: r.explanation, reviewConcepts: [READING_LABEL[r.type] ?? '독해'] },
        correct, r.options.filter((_, j) => j !== r.answer), ctx.rng,
      );
      return q;
    },
  }),
  def<{ p: Passage; f: number; mode: 'true' | 'false' }>({
    type: 'reading-fact', category: 'reading', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 1,
    pool: (ctx) =>
      ctx.passages.flatMap((p) => {
        const facts = p.facts.filter((f) => !ctx.pages || ctx.pages.has(f.page));
        return facts.flatMap((f) => {
          const i = p.facts.indexOf(f);
          const items: { key: string; data: { p: Passage; f: number; mode: 'true' | 'false' } }[] = [{ key: `reading-fact|${f.id}:true`, data: { p, f: i, mode: 'true' } }];
          if (facts.length >= 4) items.push({ key: `reading-fact|${f.id}:false`, data: { p, f: i, mode: 'false' as const } });
          return items;
        });
      }),
    build: ({ key, data: { p, f, mode } }, ctx) => {
      const fact = p.facts[f];
      const inScope = p.facts.filter((x) => x !== fact && (!ctx.pages || ctx.pages.has(x.page)));
      let correct: string;
      let wrongs: string[];
      if (mode === 'true') {
        correct = fact.statement;
        const own = sample(fact.falseStatements, 1, ctx.rng);
        wrongs = own.concat(sample(inScope.flatMap((x) => x.falseStatements), 3 - own.length, ctx.rng));
      } else {
        correct = sample(fact.falseStatements, 1, ctx.rng)[0];
        wrongs = sample(inScope, 3, ctx.rng).map((x) => x.statement);
      }
      if (wrongs.length < 2) return null;
      const pages = Array.from(new Set([fact.page]));
      return choiceQ(
        { key, type: 'reading-fact', category: 'reading', difficulty: ctx.cfg.difficulty, grammarKeys: [],
          prompt: mode === 'true' ? `${p.titleKo}의 내용과 일치하는 것은?` : `${p.titleKo}의 내용과 일치하지 않는 것은?`,
          source: { passageId: p.id, page: fact.page, pages, factIds: [fact.id] },
          explanation: `${fact.label}: ${fact.value} (p.${fact.page})\n${fact.statement}`, reviewConcepts: ['수치·사실 확인'] },
        correct, wrongs, ctx.rng,
      );
    },
  }),
  def<{ p: Passage; i: number }>({
    type: 'reading-reference', category: 'reading', mode: 'choice', levels: ['easy', 'medium', 'hard'], weight: 1,
    pool: (ctx) =>
      ctx.passages.flatMap((p) =>
        p.references
          .map((r, i) => ({ r, i }))
          .filter(({ r }) => (r.options?.length ?? 0) >= 2 && (!ctx.pages || ctx.pages.has(r.page)) && getSentence(r.sentenceId))
          .map(({ r, i }) => ({ key: `reading-reference|${p.id}:${i}`, data: { p, i }, sentenceId: r.sentenceId })),
      ),
    build: ({ key, data: { p, i } }, ctx) => {
      const r = p.references[i];
      const s = getSentence(r.sentenceId)!;
      const prev = neighbor(s, -1);
      const expr = r.expression.replace(/\s*\(.*\)\s*$/, '');
      return choiceQ(
        { key, type: 'reading-reference', category: 'reading', difficulty: ctx.cfg.difficulty, grammarKeys: ['pronoun'],
          prompt: `다음 글에서 '${r.expression}'이(가) 가리키는 것으로 가장 적절한 것은?`,
          stem: (prev && prev.paragraphId === s.paragraphId ? prev.en + ' ' : '') + underline(s.en, expr),
          source: { passageId: p.id, page: r.page, sentenceId: s.id },
          explanation: `${r.expression} = ${r.refersTo}\n${s.en}\n→ ${s.ko}`, meaning: s.ko, reviewConcepts: ['지시어의 대상'] },
        r.refersTo, r.options!.slice(0, 3), ctx.rng,
      );
    },
  }),
];
const READING_LABEL: Record<string, string> = {
  topic: '글의 주제', title: '글의 제목', detail: '내용 일치', 'main-idea': '문단의 핵심', flow: '글의 흐름',
  intent: '글쓴이의 의도', reference: '지시어', fact: '수치·사실', 'cause-effect': '원인과 결과', context: '문맥상 표현',
};
function underline(en: string, expr: string): string {
  const sp = findSpan(en, expr) ?? findSpan(en, expr.toLowerCase()) ?? findSpan(en, capFirst(expr));
  return sp ? `${en.slice(0, sp.start)}<u>${en.slice(sp.start, sp.end)}</u>${en.slice(sp.end)}` : en;
}

export const TYPE_DEFS: AnyDef[] = [...VOCAB_DEFS, ...CAND_DEFS, ...SENT_DEFS, ...READING_DEFS];
export const ALL_TYPES: QuestionType[] = TYPE_DEFS.map((d) => d.type);
export function typeCategory(t: QuestionType): Category {
  return TYPE_DEFS.find((d) => d.type === t)?.category ?? 'blank';
}

// ───────────────────────── 가중치 ─────────────────────────
function errRate(s: AccStat | undefined): number {
  if (!s || s.attempts === 0) return 0.25; // 아직 풀지 않은 것은 약간 우선
  return 1 - s.correct / s.attempts;
}
function grammarWeight(keys: string[], ctx: Ctx): number {
  if (!keys.length) return 1;
  const e = Math.max(...keys.map((k) => errRate(ctx.profile.grammarStats[k])));
  return 1 + (ctx.cfg.weakFocus ? 4 : 1) * e;
}
function vocabWeight(v: VocabEntry, ctx: Ctx): number {
  return 1 + (ctx.cfg.weakFocus ? 4 : 1.5) * errRate(ctx.profile.vocabStats[v.id]);
}
function weightedSample<T>(arr: T[], n: number, w: (t: T) => number, rng: Rng): T[] {
  const pool = arr.slice();
  const out: T[] = [];
  while (out.length < n && pool.length) {
    const x = weightedPick(pool, w, rng) as T;
    out.push(x);
    pool.splice(pool.indexOf(x), 1);
  }
  return out;
}
function itemWeight(item: PoolItem<unknown>, ctx: Ctx, recent: Set<string>): number {
  let w = 1;
  if (item.grammar?.length) w *= grammarWeight(item.grammar, ctx);
  if (item.vocabIds?.length) w *= Math.max(...item.vocabIds.map((id) => vocabWeight(allVocab.find((v) => v.id === id)!, ctx)));
  const wrong = Object.entries(ctx.profile.wrongKeys).find(([k]) => k === item.key || k.startsWith(item.key + ':'));
  if (wrong) w *= 1 + (ctx.cfg.weakFocus ? 1.5 : 0.6) * Math.min(3, wrong[1]);
  if (recent.has(item.key)) w *= 0.12; // 최근 출제 문제 중복 최소화
  if (item.sentenceId && ctx.usedSentences.has(item.sentenceId)) w *= 0.25;
  return w;
}

// ───────────────────────── 생성 ─────────────────────────
function buildCtx(cfg: GenerateConfig, profile: LearnerProfile, rng: Rng): Ctx {
  const pages = cfg.scope.pages?.length ? new Set(cfg.scope.pages) : null;
  const passages = allPassages.filter((p) => cfg.scope.passageIds.includes(p.id));
  const inPages = (pg: number) => !pages || pages.has(pg);
  const sFilter = cfg.sentenceFilter?.length ? new Set(cfg.sentenceFilter) : null;
  const sentences = passages
    .flatMap((p) => p.sentences.slice().sort((a, b) => a.order - b.order))
    .filter((s) => inPages(s.page) && (!sFilter || sFilter.has(s.id)));
  const gFilter = cfg.grammarFilter?.length ? new Set(cfg.grammarFilter) : null;
  const cands = allCandidates
    .filter((c) => cfg.scope.passageIds.includes(c.passageId) && inPages(c.page) && (!sFilter || sFilter.has(c.sentenceId)))
    .map(locate)
    .map((lc) => (gFilter ? { ...lc, targets: lc.targets.filter((t) => gFilter.has(t.t.grammar)) } : lc))
    .filter((lc) => lc.targets.length > 0);
  const vocab = cfg.scope.includeVocab
    ? allVocab.filter((v) => !cfg.scope.vocabIds?.length || cfg.scope.vocabIds.includes(v.id))
    : [];
  return { cfg, rng, profile, passages, pages, sentences, cands, vocab, usedSentences: new Set() };
}

function enabledDefs(cfg: GenerateConfig): AnyDef[] {
  const restrictedToCands = !!cfg.grammarFilter?.length;
  // 객관식 모드: 직접 쓰는 유형과 연결하기(학교 시험에 없는 형식)는 뺀다
  const modeOk = (d: AnyDef) =>
    cfg.answerMode === 'choice' ? d.mode !== 'written' && d.type !== 'vocab-match' : cfg.answerMode === 'written' ? d.mode !== 'choice' : true;
  if (cfg.types?.length) {
    const picked = TYPE_DEFS.filter((d) => cfg.types!.includes(d.type));
    const ok = picked.filter(modeOk);
    return ok.length ? ok : picked; // 전용 유형이 모두 서술형이면 그대로 둔다
  }
  return TYPE_DEFS.filter((d) => {
    if (!cfg.categories.includes(d.category)) return false;
    if (!d.levels.includes(cfg.difficulty)) return false;
    if (!modeOk(d)) return false;
    if (restrictedToCands && !CAND_DEFS.includes(d)) return false;
    return true;
  });
}

/** 현재 설정으로 출제 가능한 서로 다른 문제(출제 단위) 수 */
export function availableCount(cfg: GenerateConfig, profile: LearnerProfile = emptyProfile()): number {
  const ctx = buildCtx(cfg, profile, defaultRng);
  const exclude = new Set(cfg.excludeKeys ?? []);
  return enabledDefs(cfg).reduce((n, d) => n + d.pool(ctx).filter((it) => !exclude.has(it.key)).length, 0);
}

export function generateQuestions(
  cfg: GenerateConfig,
  profile: LearnerProfile = emptyProfile(),
  rng: Rng = defaultRng,
): GenerateResult {
  const ctx = buildCtx(cfg, profile, rng);
  const defs = enabledDefs(cfg);
  const exclude = new Set(cfg.excludeKeys ?? []);
  const recent = new Set(profile.recentKeys.slice(0, 80));
  const pools = new Map<AnyDef, PoolItem<unknown>[]>();
  for (const d of defs) {
    const p = d.pool(ctx).filter((it: PoolItem<unknown>) => !exclude.has(it.key));
    if (p.length) pools.set(d, p);
  }
  const available = Array.from(pools.values()).reduce((n, p) => n + p.length, 0);
  const questions: Question[] = [];
  const usedPool = new Set<string>();
  const usedKeys = new Set<string>(exclude);
  const typeCount = new Map<QuestionType, number>();
  let lastType: QuestionType | undefined;
  let guard = 0;

  while (questions.length < cfg.count && pools.size && guard++ < cfg.count * 25) {
    const d = weightedPick(
      Array.from(pools.keys()),
      (x) => {
        let w = x.weight * Math.min(3, 0.6 + Math.sqrt(pools.get(x)!.length) / 3);
        if (cfg.weakFocus) w *= 1 + 2 * errRate(profile.categoryStats[x.category]);
        if (x.type === lastType) w *= 0.35; // 유형 다양화
        w /= 1 + (typeCount.get(x.type) ?? 0) * 0.5;
        return w;
      },
      rng,
    )!;
    const pool = pools.get(d)!.filter((it) => !usedPool.has(it.key));
    if (!pool.length) {
      pools.delete(d);
      continue;
    }
    const item = weightedPick(pool, (it) => itemWeight(it, ctx, recent), rng)!;
    usedPool.add(item.key);
    let q: Question | null = null;
    try {
      q = d.build(item, ctx);
    } catch {
      q = null; // 데이터 이상으로 생성 실패한 문제는 건너뛴다
    }
    if (!q || usedKeys.has(q.key) || !isWellFormed(q)) continue;
    usedKeys.add(q.key);
    if (q.source.sentenceId) ctx.usedSentences.add(q.source.sentenceId);
    if (!ctx.cfg.hints) delete q.hint;
    questions.push(q);
    typeCount.set(q.type, (typeCount.get(q.type) ?? 0) + 1);
    lastType = q.type;
  }

  const result: GenerateResult = { questions, requested: cfg.count, available };
  if (!questions.length)
    result.message = '선택한 범위·유형·난이도에서 출제할 수 있는 문제가 없습니다. 범위나 문제 유형, 객관식/주관식 설정을 넓혀 보세요.';
  else if (questions.length < cfg.count)
    result.message = `현재 범위에서 서로 다른 문제를 ${questions.length}개까지 출제할 수 있어 ${questions.length}문제로 구성했습니다. (요청 ${cfg.count}개)`;
  return result;
}

/** 정답이 불명확한 문제 방지: 선택지 중복·정답 누락 검사 */
export function isWellFormed(q: Question): boolean {
  switch (q.format) {
    case 'choice': {
      const norm = q.options.map(normalize);
      return q.options.length >= 2 && new Set(norm).size === norm.length && q.answer >= 0 && q.answer < q.options.length;
    }
    case 'blanks':
      return (
        q.blanks.length > 0 &&
        q.segments.filter((s) => typeof s !== 'string').length === q.blanks.length &&
        q.blanks.every((b) => b.answers.length > 0 && (!b.options || (new Set(b.options.map(normalize)).size === b.options.length && b.options.some((o) => b.answers.map(normalize).includes(normalize(o))))))
      );
    case 'order':
      return q.items.length >= 2 && q.items.length === q.correct.length;
    case 'match':
      return q.left.length >= 2 && Object.keys(q.pairs).length === q.left.length;
    case 'error':
      return q.marks.length >= 3 && q.wrongIndex >= 0 && !q.corrections.map(normalize).includes(normalize(q.marks[q.wrongIndex]));
    case 'insert':
      return q.sentences.length >= 3 && q.answer >= 0 && q.answer <= q.sentences.length;
    case 'self':
      return !!q.modelAnswer;
  }
}

// ───────────────────────── 오답 기반 변형 ─────────────────────────
export type VariantKind = 'other-blank' | 'same-grammar';
/** 오답 문제로부터 변형 문제 설정을 만든다 */
export function variantConfig(
  q: Question,
  kind: VariantKind,
  base: Pick<GenerateConfig, 'difficulty' | 'hints' | 'answerMode'>,
  count = 5,
): GenerateConfig | null {
  const s = q.source;
  if (kind === 'other-blank') {
    if (!s.sentenceId || !s.passageId) return null;
    return {
      ...base,
      scope: { passageIds: [s.passageId], includeVocab: false },
      categories: ['blank', 'grammar'],
      types: ['blank-choice', 'blank-input', 'blank-multi', 'blank-verb-form', 'grammar-select', 'grammar-error'],
      count,
      weakFocus: false,
      sentenceFilter: [s.sentenceId],
      excludeTargetSets: s.targetIds ? [s.targetIds] : undefined,
      excludeKeys: [q.key],
    };
  }
  if (q.category === 'vocab') {
    return {
      ...base,
      scope: { passageIds: [], includeVocab: true, vocabIds: s.vocabIds ?? (s.vocabId ? [s.vocabId] : undefined) },
      categories: ['vocab'],
      count,
      weakFocus: false,
      excludeKeys: [q.key],
    };
  }
  if (!q.grammarKeys.length) return null;
  return {
    ...base,
    scope: { passageIds: allPassages.map((p) => p.id), includeVocab: false },
    categories: ['blank', 'grammar'],
    count,
    weakFocus: false,
    grammarFilter: q.grammarKeys,
    excludeKeys: [q.key],
  };
}
