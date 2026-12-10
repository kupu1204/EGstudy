import { ArrowRight, NotebookPen, RefreshCw, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Feedback, { SelfGradeBar } from '../components/question/Feedback';
import QuestionView from '../components/question/QuestionView';
import { ResultList, ScoreHeader } from '../components/question/ResultSummary';
import { Bar, Confirm, Empty, Page, PageHeader } from '../components/ui';
import { emptyAnswer, finishPractice, generate, goTo, setAnswer, startSession, submitPractice, withSelfGrade } from '../services/learning';
import { useSession } from '../stores/session';
import type { UserAnswer } from '../types';
import { isAnswerComplete } from '../utils/grading';

export default function QuizPlay() {
  const s = useSession((st) => st.practice);
  const nav = useNavigate();
  const [quit, setQuit] = useState(false);
  const [note, setNote] = useState<string | undefined>(s?.message);
  useEffect(() => {
    setNote(s?.message);
  }, [s?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // PC 키보드: Enter = 채점하기 / 다음 문제
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || quit) return;
      const el = e.target as HTMLElement | null;
      if (el && el.tagName === 'TEXTAREA') return;
      const cur = useSession.getState().practice;
      if (!cur || cur.finished) return;
      const i = cur.index;
      const res = cur.results[i];
      if (!res) {
        if (isAnswerComplete(cur.questions[i], cur.answers[i])) {
          e.preventDefault();
          submitPractice(i);
        }
      } else if (!res.pending) {
        e.preventDefault();
        if (i === cur.questions.length - 1) finishPractice();
        else goTo('practice', i + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [quit]);

  if (!s || !s.questions.length)
    return (
      <>
        <PageHeader title="문제 풀기" back="/learn" />
        <Empty title="진행 중인 문제가 없어요" desc="범위와 유형을 골라 새 문제를 만들어 보세요." action={<Link to="/quiz/setup" className="btn-primary">문제 만들기</Link>} />
      </>
    );

  if (s.finished) return <PracticeResult />;

  const idx = s.index;
  const q = s.questions[idx];
  const a = s.answers[idx];
  const r = s.results[idx];
  const graded = !!r && !r.pending;
  const last = idx === s.questions.length - 1;
  const canSubmit = isAnswerComplete(q, a);

  const onChange = (ans: UserAnswer) => setAnswer('practice', idx, ans);
  const next = () => (last ? finishPractice() : goTo('practice', idx + 1));

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="pt-safe sticky top-0 z-20 bg-canvas/95 backdrop-blur dark:bg-night/95">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-3 py-2">
          <button aria-label="그만 풀기" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5" onClick={() => setQuit(true)}>
            <X size={22} />
          </button>
          <div className="flex-1">
            <div className="mb-1 flex justify-between text-xs text-gray-500">
              <span className="truncate">{s.title}</span>
              <span className="tabular-nums">
                {idx + 1} / {s.questions.length}
              </span>
            </div>
            <Bar value={(idx + (graded ? 1 : 0)) / s.questions.length} />
          </div>
        </div>
      </header>

      <Page className="flex-1 pt-3">
        {note && idx === 0 && !graded && (
          <p className="mb-3 flex items-start justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            {note}
            <button aria-label="닫기" onClick={() => setNote(undefined)}>
              <X size={16} />
            </button>
          </p>
        )}
        <QuestionView key={`${s.id}-${idx}`} q={q} answer={a} onChange={onChange} result={r} number={idx + 1} />
        {r?.pending && a && <SelfGradeBar q={q} onGrade={(g) => submitPractice(idx, withSelfGrade(a, g))} />}
        {graded && <Feedback q={q} answer={a} result={r} />}
      </Page>

      <div className="pb-safe sticky bottom-0 z-20 border-t border-gray-100 bg-white/95 backdrop-blur dark:border-night-line dark:bg-night-card/95">
        <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
          {!r && (
            <>
              <button className="btn-ghost" onClick={() => submitPractice(idx, withSelfGrade(emptyAnswer(q), 'wrong'))} title="정답 확인 (오답으로 기록)">
                모르겠어요
              </button>
              <button className="btn-primary flex-1" disabled={!canSubmit} onClick={() => submitPractice(idx)}>
                채점하기
              </button>
            </>
          )}
          {r?.pending && <p className="flex-1 py-3 text-center text-sm text-gray-500">위에서 자기 채점을 선택하세요</p>}
          {graded && (
            <button className="btn-primary flex-1" onClick={next}>
              {last ? '결과 보기' : '다음 문제'} <ArrowRight size={18} />
            </button>
          )}
        </div>
      </div>

      <Confirm
        open={quit}
        onClose={() => setQuit(false)}
        title="풀이를 그만할까요?"
        message="지금까지 채점한 문제는 통계와 오답 노트에 저장되어 있어요. 나중에 홈에서 이어 풀 수도 있어요."
        confirmLabel="나가기"
        onConfirm={() => nav(-1)}
      />
    </div>
  );
}

function PracticeResult() {
  const s = useSession((st) => st.practice)!;
  const nav = useNavigate();
  const wrongIdx = s.questions.map((_, i) => i).filter((i) => !s.results[i]?.correct);
  const retryWrong = () => {
    const qs = wrongIdx.map((i) => s.questions[i]);
    startSession('practice', { mode: s.mode === 'review' ? 'review' : 'practice', title: `${s.title} · 틀린 문제`, config: s.config, questions: qs });
  };
  const again = () => {
    if (!s.config) return;
    const r = generate(s.config);
    if (r.questions.length) startSession('practice', { mode: 'practice', title: s.title, config: s.config, questions: r.questions, message: r.message });
  };
  return (
    <>
      <PageHeader title="풀이 결과" sub={s.title} back="/learn" />
      <Page>
        <ScoreHeader s={s} extra={s.mode === 'review' ? <p className="mt-1 text-xs text-gray-500">오답 노트 문제는 연속으로 맞히면 복습 완료로 바뀌어요</p> : undefined} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          {wrongIdx.length > 0 && (
            <button className="btn-soft" onClick={retryWrong}>
              <RotateCcw size={17} /> 틀린 문제 다시
            </button>
          )}
          {s.config && (
            <button className="btn-soft" onClick={again}>
              <RefreshCw size={17} /> 새 문제로 다시
            </button>
          )}
          <button className="btn-ghost" onClick={() => nav('/review')}>
            <NotebookPen size={17} /> 오답 노트
          </button>
          <button className="btn-ghost" onClick={() => nav('/quiz/setup')}>
            다른 범위
          </button>
        </div>
        <h2 className="mb-2 mt-6 px-1 font-bold">문제별 해설</h2>
        <ResultList s={s} />
      </Page>
    </>
  );
}
