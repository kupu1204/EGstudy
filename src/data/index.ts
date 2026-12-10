import type {
  GrammarLesson,
  GrammarTypeInfo,
  Passage,
  QuestionCandidate,
  Sentence,
  VocabEntry,
} from '../types';
import vocabularyJson from './vocabulary.json';
import explanationsJson from './explanations.json';

/**
 * 학습 데이터 등록부.
 * passage*.json, grammar*.json, questionCandidates*.json 파일은 import.meta.glob로 자동 등록되므로
 * 새로운 시험 범위는 JSON 파일만 추가하면 된다 (소스 코드 수정 불필요).
 */
const passageModules = import.meta.glob<{ default: Passage }>('./passage*.json', { eager: true });
const grammarModules = import.meta.glob<{ default: GrammarLesson[] }>('./grammar*.json', { eager: true });
const candidateModules = import.meta.glob<{ default: QuestionCandidate[] }>('./questionCandidates*.json', {
  eager: true,
});

export const passages: Passage[] = Object.values(passageModules)
  .map((m) => m.default)
  .sort((a, b) => a.part - b.part || a.pageRange[0] - b.pageRange[0]);

export const vocabulary: VocabEntry[] = vocabularyJson as VocabEntry[];
export const grammarLessons: GrammarLesson[] = Object.values(grammarModules).flatMap((m) => m.default);
export const candidates: QuestionCandidate[] = Object.values(candidateModules).flatMap((m) => m.default);
export const grammarTypes: Record<string, GrammarTypeInfo> = explanationsJson as Record<string, GrammarTypeInfo>;

const passageMap = new Map(passages.map((p) => [p.id, p]));
const sentenceMap = new Map<string, Sentence>();
for (const p of passages) for (const s of p.sentences) sentenceMap.set(s.id, s);
const vocabMap = new Map(vocabulary.map((v) => [v.id, v]));
const lessonMap = new Map(grammarLessons.map((l) => [l.id, l]));
const candidateMap = new Map(candidates.map((c) => [c.id, c]));

export const getPassage = (id: string | undefined) => (id ? passageMap.get(id) : undefined);
export const getSentence = (id: string | undefined) => (id ? sentenceMap.get(id) : undefined);
export const getVocab = (id: string | undefined) => (id ? vocabMap.get(id) : undefined);
export const getLesson = (id: string | undefined) => (id ? lessonMap.get(id) : undefined);
export const getCandidate = (id: string | undefined) => (id ? candidateMap.get(id) : undefined);

export function grammarName(key: string): string {
  return grammarTypes[key]?.name ?? key;
}
export function lessonForKey(key: string): GrammarLesson | undefined {
  const id = grammarTypes[key]?.lessonId;
  return id ? lessonMap.get(id) : grammarLessons.find((l) => l.keys.includes(key));
}

/** 후보가 가리키는 문장 텍스트 (본문 문장 또는 변형 예문) */
export function candidateText(c: QuestionCandidate): { en: string; ko: string } {
  if (c.source === 'variant') return { en: c.text ?? '', ko: c.ko ?? '' };
  const s = sentenceMap.get(c.sentenceId);
  return { en: s?.en ?? '', ko: s?.ko ?? '' };
}

/** 문법 레슨이 다루는 본문 ID 목록 */
export function lessonPassages(l: GrammarLesson): string[] {
  return Array.from(new Set(l.refs.map((r) => r.passageId)));
}

export function passageLabel(id: string | undefined): string {
  const p = getPassage(id);
  return p ? `${p.titleKo} (p.${p.pageRange[0]}~${p.pageRange[1]})` : '영영풀이';
}
