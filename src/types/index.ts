// ───────────────────────── 학습 데이터 타입 ─────────────────────────

export interface KeyExpression {
  en: string;
  ko: string;
}

export interface VocabEntry {
  id: string;
  word: string;
  pos: string; // 품사 (형용사, 명사 ...)
  meaningKo: string; // 한국어 뜻
  definition: string; // 시험 자료의 영영풀이 (원문 그대로)
  definitionKo: string; // 영영풀이의 한국어 해석
  keyExpressions: KeyExpression[]; // 영영풀이 속 핵심 표현 (definition 안의 정확한 부분 문자열)
  memoryTip: string;
  example: { en: string; ko: string };
  related?: { passageId: string; page: number; note: string };
  confusables?: string[]; // 철자/의미가 헷갈리는 단어 (오답 후보)
}

export interface FlowStep {
  id: string;
  title: string;
  pages: number[];
  desc: string;
}

export interface Paragraph {
  id: string;
  page: number;
  summary: string; // 문단 핵심 (직접 작성)
  role: string; // 글 전체에서의 역할
}

export interface PageInfo {
  page: number;
  title: string;
  summary: string;
  points: string[];
}

export interface WordNote {
  en: string;
  ko: string;
}

export interface ReferenceNote {
  expression: string; // 지시어
  refersTo: string; // 가리키는 대상
  sentenceId: string;
  page: number;
  options?: string[]; // 지시 대상 문제의 오답 후보
}

export interface Sentence {
  id: string;
  passageId: string;
  page: number;
  paragraphId: string;
  order: number; // 본문 전체에서의 순서 (페이지가 달라도 연속)
  en: string;
  ko: string;
  chunks: string; // 끊어 읽기: " / " 로 의미 단위 구분
  syntax: string; // 문장 성분 표시: [S ...] [V ...] [O ...] [C ...] [M ...] [X ...](접속사/연결어)
  notes?: string[]; // 수식 관계, 구조 설명
  words?: WordNote[];
  keyPoints?: string[]; // 해석 문제 채점 시 필수 핵심 의미
  koWrong?: string[]; // 올바른 해석 고르기의 오답 해석
  insertable?: boolean; // 문장 삽입 문제 출제 가능 여부
}

export interface Fact {
  id: string;
  page: number;
  label: string;
  value: string;
  statement: string; // 사실 진술 (한국어)
  falseStatements: string[]; // 수치/사실을 바꾼 거짓 진술
}

export interface Person {
  name: string;
  desc: string;
}

export interface Connection {
  from: string;
  to: string;
  relation: string;
}

export interface ReadingQuestion {
  id: string;
  type: ReadingType;
  pages: number[];
  question: string;
  passageExcerpt?: string; // 문제에 함께 제시할 문장
  options: string[];
  answer: number; // options 인덱스 (원본 기준)
  explanation: string;
  difficulty: Difficulty;
}

export type ReadingType =
  | 'topic'
  | 'title'
  | 'detail'
  | 'main-idea'
  | 'flow'
  | 'intent'
  | 'reference'
  | 'fact'
  | 'cause-effect'
  | 'context';

export interface Passage {
  id: string;
  part: number;
  title: string;
  titleKo: string;
  pageRange: [number, number];
  theme: string;
  summary: string[];
  structure: string;
  flow: FlowStep[];
  pages: PageInfo[];
  paragraphs: Paragraph[];
  people: Person[];
  facts: Fact[];
  connections: Connection[];
  idioms: WordNote[];
  references: ReferenceNote[];
  examPoints: string[];
  sentences: Sentence[];
  readingQuestions: ReadingQuestion[];
}

export interface GrammarRef {
  passageId: string;
  page: number;
  sentenceId?: string;
  quote: string; // 본문 핵심 구문
  highlight: string[]; // quote 안에서 강조할 부분
  ko: string;
  analysis: string;
}

export interface GrammarCheck {
  id: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface GrammarLesson {
  id: string;
  name: string;
  keys: string[]; // 문법 유형 키 (통계/출제 연결)
  concept: string;
  structure: string[];
  refs: GrammarRef[];
  reason: string;
  examPoints: string[];
  confusions: { title: string; body: string }[];
  wrongRight: { wrong: string; right: string; why: string }[];
  practice: { en: string; ko: string }[];
  checks: GrammarCheck[];
}

export interface GrammarTypeInfo {
  name: string;
  rule: string;
  lessonId: string;
}

// ───────────── 출제 후보 ─────────────
export type TargetKind = 'grammar' | 'preposition' | 'connector' | 'vocab' | 'idiom';

export interface QuestionTarget {
  id: string; // 후보 내 고유 (전역 id = candidateId + ':' + id)
  text: string; // 문장 속 정확한 부분 문자열 (정답)
  occurrence?: number; // 같은 문자열이 여러 번 나올 때 몇 번째인지 (기본 1)
  kind: TargetKind;
  grammar: string; // 문법 유형 키
  answers?: string[]; // 정답으로 인정하는 다른 표현 (복수 정답)
  distractors: string[]; // 오답 선택지 후보 (문맥상 확실히 틀린 것)
  base?: string; // 동사 형태 빈칸에서 괄호로 제시할 기본형
  hint?: string;
  explanation: string;
  difficulty: 1 | 2 | 3;
}

export interface QuestionCandidate {
  id: string;
  passageId: string;
  page: number;
  paragraphId: string;
  sentenceId: string; // 본문 문장 ID 또는 연습 예문 ID
  source: 'passage' | 'variant';
  text?: string; // variant(변형 예문)일 때만 문장을 직접 가짐
  ko?: string;
  targets: QuestionTarget[];
}

// ───────────────────────── 문제 타입 ─────────────────────────
export type Difficulty = 'easy' | 'medium' | 'hard';
export type AnswerMode = 'mixed' | 'choice' | 'written';

export type Category = 'vocab' | 'blank' | 'grammar' | 'order' | 'reading' | 'translation';

export type QuestionType =
  // 영영풀이
  | 'vocab-def-input'
  | 'vocab-def-choice'
  | 'vocab-word-to-def'
  | 'vocab-ko-to-word'
  | 'vocab-word-to-ko'
  | 'vocab-def-blank'
  | 'vocab-spelling'
  | 'vocab-match'
  // 빈칸
  | 'blank-choice'
  | 'blank-input'
  | 'blank-multi'
  | 'blank-verb-form'
  | 'blank-phrase'
  // 어법
  | 'grammar-select'
  | 'grammar-error'
  | 'grammar-correct'
  // 배열
  | 'order-words'
  | 'order-chunks'
  | 'order-sentences'
  | 'order-paragraphs'
  | 'order-flow'
  | 'insertion'
  // 독해
  | 'reading'
  | 'reading-fact'
  | 'reading-reference'
  | 'reading-context'
  // 해석·영작
  | 'translate-choice'
  | 'translate-free'
  | 'compose-complete';

export interface SourceRef {
  passageId?: string;
  page?: number;
  pages?: number[];
  sentenceId?: string;
  sentenceIds?: string[];
  candidateId?: string;
  targetIds?: string[]; // 전역 target id
  vocabId?: string;
  vocabIds?: string[];
  readingId?: string;
  factIds?: string[];
}

interface BaseQuestion {
  key: string; // 같은 문제 판별용 고정 키 (오답 노트 중복 방지)
  type: QuestionType;
  category: Category;
  difficulty: Difficulty;
  prompt: string; // 지시문 (한국어)
  grammarKeys: string[];
  source: SourceRef;
  explanation: string;
  meaning?: string; // 문장의 의미 (해석)
  hint?: string;
  reviewConcepts?: string[];
}

/** 객관식 */
export interface ChoiceQuestion extends BaseQuestion {
  format: 'choice';
  stem?: string; // 제시문 (빈칸은 ____ 로 표시, <u>..</u> 밑줄 마커 가능)
  stemLabel?: string;
  options: string[];
  answer: number;
  optionNotes?: string[]; // 각 선택지가 틀린 이유
}

/** 빈칸 입력 / 괄호 선택 */
export interface BlankSlot {
  answers: string[]; // 첫 번째가 대표 정답
  options?: string[]; // 있으면 선택형(괄호 고르기)
  base?: string;
  hint?: string;
  label?: string;
}
export interface BlankQuestion extends BaseQuestion {
  format: 'blanks';
  segments: (string | { blank: number })[];
  blanks: BlankSlot[];
  allowSelfGrade?: boolean; // 영작처럼 다른 표현도 가능한 경우 자기 채점 허용
}

/** 순서 배열 */
export interface OrderItem {
  id: string;
  text: string;
}
export interface OrderQuestion extends BaseQuestion {
  format: 'order';
  unit: 'word' | 'chunk' | 'sentence' | 'paragraph' | 'flow';
  context?: string; // 앞에 주어진 문장/문단
  items: OrderItem[]; // 섞인 순서
  correct: string[]; // 정답 순서 (텍스트 기준 비교)
  joiner: string;
  ko?: string;
}

/** 연결하기 */
export interface MatchQuestion extends BaseQuestion {
  format: 'match';
  left: OrderItem[];
  right: OrderItem[];
  pairs: Record<string, string>; // leftId -> rightId
}

/** 자기 채점(해석) */
export interface SelfQuestion extends BaseQuestion {
  format: 'self';
  stem: string; // <u>..</u> 밑줄 마커 가능 (앞뒤 문맥 + 해석할 문장)
  stemLabel?: string;
  modelAnswer: string;
  keyPoints: string[];
}

/** 밑줄 어법 (틀린 것 찾기 / 고치기) */
export interface ErrorQuestion extends BaseQuestion {
  format: 'error';
  segments: (string | { mark: number })[];
  marks: string[]; // 밑줄 부분 (틀린 것 포함, 화면에 보이는 그대로)
  wrongIndex: number;
  corrections: string[]; // 올바른 표현
  requireCorrection: boolean;
}

/** 문장 삽입 */
export interface InsertQuestion extends BaseQuestion {
  format: 'insert';
  given: string;
  sentences: string[]; // 삽입 위치 ①~ 사이 문장들
  answer: number; // 위치 인덱스 (0 = 첫 문장 앞)
}

export type Question =
  | ChoiceQuestion
  | BlankQuestion
  | OrderQuestion
  | MatchQuestion
  | SelfQuestion
  | ErrorQuestion
  | InsertQuestion;

// ───────────────────────── 답안 / 채점 ─────────────────────────
export type UserAnswer =
  | { format: 'choice'; index: number }
  | { format: 'blanks'; values: string[]; selfGrade?: SelfGrade }
  | { format: 'order'; sequence: string[] } // item id 순서
  | { format: 'match'; pairs: Record<string, string> }
  | { format: 'self'; text: string; selfGrade?: SelfGrade }
  | { format: 'error'; index: number; correction?: string }
  | { format: 'insert'; index: number };

export type SelfGrade = 'correct' | 'partial' | 'wrong';

export interface GradeResult {
  correct: boolean;
  score: number; // 0~1 부분 점수
  parts?: boolean[]; // 빈칸/항목별 정오
  pending?: boolean; // 자기 채점 대기
  note?: string;
}

// ───────────────────────── 기록 타입 ─────────────────────────
export interface AttemptLog {
  key: string;
  type: QuestionType;
  category: Category;
  correct: boolean;
  score: number;
  at: number;
  passageId?: string;
  page?: number;
  grammarKeys: string[];
  vocabIds?: string[];
  mode: 'practice' | 'exam' | 'review';
}

export interface ItemStat {
  attempts: number;
  correct: number;
  wrong: number;
  lastAt: number;
  lastCorrect: boolean;
}

export interface WrongRecord {
  key: string;
  question: Question;
  userAnswer: UserAnswer;
  correctAnswer: string;
  explanation: string;
  passageId?: string;
  page?: number;
  grammarKeys: string[];
  type: QuestionType;
  category: Category;
  source: SourceRef;
  wrongCount: number;
  reviewCount: number;
  streak: number;
  firstWrongAt: number;
  lastAt: number;
  mastered: boolean;
  masteredAt?: number;
}

export interface GenerateScope {
  passageIds: string[]; // 빈 배열이면 본문 제외
  pages?: number[]; // 미지정 시 전체
  includeVocab: boolean;
  vocabIds?: string[];
}

export interface GenerateConfig {
  scope: GenerateScope;
  categories: Category[];
  types?: QuestionType[];
  count: number;
  difficulty: Difficulty;
  answerMode: AnswerMode;
  hints: boolean;
  weakFocus: boolean;
  grammarFilter?: string[];
  sentenceFilter?: string[];
  excludeTargetSets?: string[][]; // 같은 문장의 다른 빈칸 문제: 이미 출제된 target 조합 제외
  excludeKeys?: string[];
}
