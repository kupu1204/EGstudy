import { CheckCircle2, ChevronDown, CircleDashed, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { QuizSession } from '../../stores/session';
import { categoryLabel, pct } from '../../utils/stats';
import { cx } from '../ui';
import Feedback from './Feedback';
import QuestionView from './QuestionView';

export function sessionScore(s: QuizSession) {
  const n = s.questions.length;
  const rs = s.questions.map((_, i) => s.results[i]);
  const score = rs.reduce((t, r) => t + (r && !r.pending ? r.score : 0), 0);
  const correct = rs.filter((r) => r?.correct).length;
  const byCat: Record<string, { n: number; c: number }> = {};
  s.questions.forEach((q, i) => {
    const b = (byCat[q.category] ??= { n: 0, c: 0 });
    b.n++;
    if (rs[i]?.correct) b.c++;
  });
  return { n, correct, score: n ? score / n : 0, byCat, pending: rs.filter((r) => r?.pending).length };
}

export function ScoreHeader({ s, extra }: { s: QuizSession; extra?: React.ReactNode }) {
  const sc = sessionScore(s);
  const p = pct(sc.score);
  return (
    <div className="card text-center">
      <div className="relative mx-auto h-32 w-32">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
          <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.2" className="stroke-brand-100 dark:stroke-white/10" />
          <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.2" strokeLinecap="round" className={p >= 80 ? 'stroke-ok' : 'stroke-brand'} strokeDasharray={`${p} 100`} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold tabular-nums">{p}</span>
          <span className="text-xs text-gray-400">점</span>
        </div>
      </div>
      <p className="mt-2 font-bold">
        {sc.n}문제 중 {sc.correct}문제 정답
      </p>
      {sc.pending > 0 && <p className="mt-1 text-sm text-amber-600">자기 채점이 필요한 문제 {sc.pending}개</p>}
      {extra}
      <div className="mt-4 grid grid-cols-2 gap-2 text-left sm:grid-cols-3">
        {Object.entries(sc.byCat).map(([c, b]) => (
          <div key={c} className="rounded-xl bg-gray-50 p-2.5 dark:bg-white/5">
            <p className="text-xs text-gray-500">{categoryLabel(c)}</p>
            <p className="font-bold tabular-nums">
              {b.c}/{b.n} <span className="text-xs font-medium text-gray-400">({pct(b.c / b.n)}%)</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 문제별 결과 목록 (펼치면 해설) */
export function ResultList({ s, renderExtra }: { s: QuizSession; renderExtra?: (i: number) => React.ReactNode }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="space-y-2">
      {s.questions.map((q, i) => {
        const r = s.results[i];
        const st = !r ? 'none' : r.pending ? 'pending' : r.correct ? 'ok' : r.score > 0 ? 'partial' : 'bad';
        return (
          <div key={i} className="card p-0">
            <button className="flex w-full items-center gap-3 p-3.5 text-left" onClick={() => setOpen(open === i ? null : i)}>
              {st === 'ok' ? <CheckCircle2 className="shrink-0 text-ok" size={20} /> : st === 'bad' || st === 'none' ? <XCircle className="shrink-0 text-bad" size={20} /> : <CircleDashed className="shrink-0 text-amber-500" size={20} />}
              <span className="w-7 text-sm font-bold text-gray-400">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{q.prompt}</span>
              <ChevronDown size={18} className={cx('shrink-0 text-gray-300 transition', open === i && 'rotate-180')} />
            </button>
            {(open === i || st === 'pending') && (
              <div className="border-t border-gray-100 p-3.5 dark:border-night-line">
                <QuestionView q={q} answer={s.answers[i]} onChange={() => undefined} result={r ?? { correct: false, score: 0, note: 'unanswered' }} />
                {renderExtra?.(i)}
                {r && !r.pending && <Feedback q={q} answer={s.answers[i]} result={r} />}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
