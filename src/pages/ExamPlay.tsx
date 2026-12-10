import { ChevronLeft, ChevronRight, Flag, Grid3x3, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SelfGradeBar } from '../components/question/Feedback';
import QuestionView from '../components/question/QuestionView';
import { ResultList, ScoreHeader } from '../components/question/ResultSummary';
import { Confirm, Empty, Modal, Page, PageHeader, cx } from '../components/ui';
import { finishExam, goTo, selfGradeExam, setAnswer, toggleFlag, withSelfGrade } from '../services/learning';
import { useSession } from '../stores/session';
import { isAnswerComplete } from '../utils/grading';

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function ExamPlay() {
  const s = useSession((st) => st.exam);
  const [now, setNow] = useState(Date.now());
  const [grid, setGrid] = useState(false);
  const [submit, setSubmit] = useState(false);

  useEffect(() => {
    if (!s || s.finished) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [s?.id, s?.finished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s && !s.finished && s.endsAt && now >= s.endsAt) finishExam();
  }, [now, s]);

  if (!s)
    return (
      <>
        <PageHeader title="실전 테스트" back="/exam" />
        <Empty title="진행 중인 시험이 없어요" action={<Link to="/exam" className="btn-primary">시험 설정</Link>} />
      </>
    );
  if (s.finished) return <ExamResult />;

  const idx = s.index;
  const q = s.questions[idx];
  const answered = s.questions.filter((qq, i) => isAnswerComplete(qq, s.answers[i])).length;
  const remain = s.endsAt ? s.endsAt - now : null;

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="pt-safe sticky top-0 z-20 bg-canvas/95 backdrop-blur dark:bg-night/95">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 py-2">
          <button aria-label="문제 목록" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5" onClick={() => setGrid(true)}>
            <Grid3x3 size={20} />
          </button>
          <div className="flex-1 text-sm">
            <p className="font-bold">
              {idx + 1} / {s.questions.length}
            </p>
            <p className="text-xs text-gray-500">답안 작성 {answered}개</p>
          </div>
          {remain !== null && (
            <span className={cx('flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold tabular-nums', remain < 60_000 ? 'bg-bad/10 text-bad' : 'bg-brand-100 text-brand-700 dark:bg-brand/20 dark:text-brand-100')}>
              <Timer size={15} /> {fmt(remain)}
            </span>
          )}
          <button
            aria-label="표시"
            aria-pressed={s.flags.includes(idx)}
            className={cx('flex h-11 w-11 items-center justify-center rounded-full', s.flags.includes(idx) ? 'text-amber-500' : 'text-gray-400')}
            onClick={() => toggleFlag(idx)}
          >
            <Flag size={20} fill={s.flags.includes(idx) ? 'currentColor' : 'none'} />
          </button>
        </div>
      </header>

      <Page className="flex-1 pt-3">
        <QuestionView key={`${s.id}-${idx}`} q={{ ...q, hint: undefined }} answer={s.answers[idx]} onChange={(a) => setAnswer('exam', idx, a)} number={idx + 1} />
      </Page>

      <div className="pb-safe sticky bottom-0 z-20 border-t border-gray-100 bg-white/95 backdrop-blur dark:border-night-line dark:bg-night-card/95">
        <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
          <button aria-label="이전 문제" className="btn-ghost" disabled={idx === 0} onClick={() => goTo('exam', idx - 1)}>
            <ChevronLeft />
          </button>
          {idx < s.questions.length - 1 ? (
            <button className="btn-primary flex-1" onClick={() => goTo('exam', idx + 1)}>
              다음 <ChevronRight size={18} />
            </button>
          ) : (
            <button className="btn-primary flex-1" onClick={() => setSubmit(true)}>
              제출하고 채점
            </button>
          )}
        </div>
      </div>

      <Modal open={grid} onClose={() => setGrid(false)} title="문제 목록">
        <div className="grid grid-cols-5 gap-2">
          {s.questions.map((qq, i) => {
            const done = isAnswerComplete(qq, s.answers[i]);
            return (
              <button
                key={i}
                onClick={() => {
                  goTo('exam', i);
                  setGrid(false);
                }}
                className={cx(
                  'relative h-12 rounded-xl text-sm font-bold',
                  i === idx && 'ring-2 ring-brand',
                  done ? 'bg-brand text-white' : 'bg-gray-100 text-gray-500 dark:bg-white/10',
                )}
              >
                {i + 1}
                {s.flags.includes(i) && <Flag size={11} className="absolute right-1 top-1 text-amber-400" fill="currentColor" />}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-gray-500">보라색: 답안 작성 · 깃발: 다시 볼 문제</p>
        <button className="btn-primary mt-4 w-full" onClick={() => { setGrid(false); setSubmit(true); }}>
          제출하고 채점
        </button>
      </Modal>

      <Confirm
        open={submit}
        onClose={() => setSubmit(false)}
        title="제출할까요?"
        message={
          <>
            {s.questions.length - answered > 0 ? <p className="font-semibold text-bad">아직 풀지 않은 문제가 {s.questions.length - answered}개 있어요.</p> : <p>모든 문제에 답했어요.</p>}
            {s.flags.length > 0 && <p className="mt-1">표시한 문제 {s.flags.length}개를 다시 확인했나요?</p>}
            <p className="mt-1">제출하면 답을 바꿀 수 없어요.</p>
          </>
        }
        confirmLabel="제출"
        onConfirm={() => {
          finishExam();
          window.scrollTo(0, 0);
        }}
      />
    </div>
  );
}

function ExamResult() {
  const s = useSession((st) => st.exam)!;
  const nav = useNavigate();
  const dur = (s.finishedAt ?? Date.now()) - s.startedAt;
  return (
    <>
      <PageHeader title="실전 테스트 결과" sub={s.title} back="/exam" />
      <Page>
        <ScoreHeader s={s} extra={<p className="mt-1 text-xs text-gray-500">소요 시간 {fmt(dur)}{s.endsAt && s.finishedAt && s.finishedAt >= s.endsAt ? ' (시간 종료로 자동 제출)' : ''}</p>} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn-soft" onClick={() => nav('/review')}>
            오답 노트로
          </button>
          <button className="btn-ghost" onClick={() => nav('/exam')}>
            새 시험
          </button>
        </div>
        <p className="mt-4 px-1 text-xs text-gray-400">틀린 문제는 오답 노트에 자동 저장되었어요. 해석·영작 문제는 아래에서 자기 채점을 마쳐야 점수에 반영돼요.</p>
        <h2 className="mb-2 mt-4 px-1 font-bold">문제별 결과</h2>
        <ResultList
          s={s}
          renderExtra={(i) => {
            const r = s.results[i];
            const a = s.answers[i];
            return r?.pending && a ? <SelfGradeBar q={s.questions[i]} onGrade={(g) => selfGradeExam(i, withSelfGrade(a, g))} /> : null;
          }}
        />
      </Page>
    </>
  );
}
