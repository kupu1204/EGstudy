import { beforeEach, describe, expect, it } from 'vitest';
import { finishExam, selfGradeExam, setAnswer, startSession, submitPractice, withSelfGrade } from '../src/services/learning';
import { useReview } from '../src/stores/review';
import { useSession } from '../src/stores/session';
import { useStats } from '../src/stores/stats';
import type { ChoiceQuestion, SelfQuestion } from '../src/types';

const choice = (key: string): ChoiceQuestion => ({
  key, type: 'blank-choice', category: 'blank', difficulty: 'medium', grammarKeys: ['passive'], source: { passageId: 'p1', page: 94 },
  explanation: '', prompt: '', format: 'choice', options: ['a', 'b'], answer: 0,
});
const self: SelfQuestion = {
  key: 'self1', type: 'translate-free', category: 'translation', difficulty: 'medium', grammarKeys: [], source: { passageId: 'p2', page: 120 },
  explanation: '', prompt: '', format: 'self', stem: 'x', modelAnswer: 'y', keyPoints: [],
};

beforeEach(() => {
  useStats.getState().reset();
  useReview.getState().reset();
  useSession.setState({ practice: null, exam: null });
});

describe('풀이 진행 (통계·오답 연동)', () => {
  it('같은 문제를 여러 번 채점 버튼을 눌러도 한 번만 기록된다', () => {
    startSession('practice', { mode: 'practice', title: 't', config: null, questions: [choice('q1')] });
    setAnswer('practice', 0, { format: 'choice', index: 1 });
    submitPractice(0);
    submitPractice(0);
    expect(useStats.getState().attempts).toHaveLength(1);
    expect(useReview.getState().records.q1.wrongCount).toBe(1);
    // 채점 후에는 답을 바꿀 수 없다
    setAnswer('practice', 0, { format: 'choice', index: 0 });
    expect(useSession.getState().practice!.answers[0]).toEqual({ format: 'choice', index: 1 });
  });

  it('해석 문제는 자기 채점 후에만 기록된다', () => {
    startSession('practice', { mode: 'practice', title: 't', config: null, questions: [self] });
    setAnswer('practice', 0, { format: 'self', text: '내 해석' });
    expect(submitPractice(0)?.pending).toBe(true);
    expect(useStats.getState().attempts).toHaveLength(0);
    submitPractice(0, withSelfGrade({ format: 'self', text: '내 해석' }, 'partial'));
    expect(useStats.getState().attempts).toHaveLength(1);
    expect(useReview.getState().records.self1).toBeTruthy(); // 부분 정답은 오답 노트에 저장
  });

  it('실전 테스트: 일괄 채점, 미응답은 오답, 자기 채점 후 점수 기록', () => {
    startSession('exam', { mode: 'exam', title: 'exam', config: null, questions: [choice('e1'), choice('e2'), self] });
    setAnswer('exam', 0, { format: 'choice', index: 0 });
    setAnswer('exam', 2, { format: 'self', text: 'abc' });
    finishExam();
    finishExam();
    const s = useSession.getState().exam!;
    expect(s.finished).toBe(true);
    expect(s.results[0].correct).toBe(true);
    expect(s.results[1].correct).toBe(false);
    expect(s.results[2].pending).toBe(true);
    expect(useStats.getState().attempts).toHaveLength(2);
    expect(useStats.getState().exams).toHaveLength(0);
    selfGradeExam(2, withSelfGrade(s.answers[2], 'correct'));
    expect(useStats.getState().attempts).toHaveLength(3);
    expect(useStats.getState().exams[0].score).toBe(67);
    expect(Object.keys(useReview.getState().records)).toEqual(['e2']);
  });
});
