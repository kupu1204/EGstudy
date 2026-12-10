import { Check, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Highlight } from '../components/TextView';
import { Empty, Page, PageHeader, Section, cx } from '../components/ui';
import { getLesson, getPassage, grammarLessons } from '../data';
import { useProgress } from '../stores/progress';
import type { GrammarCheck } from '../types';
import { circled } from '../utils/grading';
import { shuffle } from '../utils/random';

export default function GrammarDetail() {
  const { id } = useParams();
  const l = getLesson(id);
  const mark = useProgress((s) => s.mark);
  const setLast = useProgress((s) => s.setLast);
  useEffect(() => {
    if (!l) return;
    mark('lessons', l.id);
    setLast(`/grammar/${l.id}`, `문법 · ${l.name}`);
  }, [l, mark, setLast]);
  if (!l) return <Empty title="문법을 찾을 수 없어요" action={<Link to="/grammar" className="btn-primary">목록으로</Link>} />;
  const idx = grammarLessons.indexOf(l);
  const next = grammarLessons[idx + 1];
  return (
    <>
      <PageHeader title={l.name} sub={`문법 ${idx + 1}/${grammarLessons.length}`} back="/grammar" />
      <Page>
        <div className="card">
          <p className="label mb-1">개념</p>
          <p className="text-[15px] leading-relaxed">{l.concept}</p>
          <p className="label mb-1 mt-4">형태</p>
          <div className="space-y-1">
            {l.structure.map((s) => (
              <p key={s} className="en rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 dark:bg-white/5 dark:text-brand-400">
                {s}
              </p>
            ))}
          </div>
        </div>

        <Section title="본문 속 실제 문장">
          <div className="space-y-2">
            {l.refs.map((r, i) => (
              <div key={i} className="card">
                <div className="mb-1 flex items-center justify-between text-xs text-gray-400">
                  <span>
                    {getPassage(r.passageId)?.titleKo} · p.{r.page}
                  </span>
                  {r.sentenceId && (
                    <Link to={`/passage/${r.passageId}/read?page=${r.page}&s=${r.sentenceId}`} className="font-semibold text-brand">
                      본문에서 보기
                    </Link>
                  )}
                </div>
                <p className="text-[16px] leading-relaxed">
                  <Highlight text={r.quote} marks={r.highlight} />
                </p>
                <p className="mt-1 text-sm text-gray-500">{r.ko}</p>
                <p className="mt-2 rounded-lg bg-gray-50 p-2 text-sm text-gray-700 dark:bg-white/5 dark:text-gray-300">{r.analysis}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="왜 이 형태를 쓰나요?">
          <p className="card text-[15px] leading-relaxed">{l.reason}</p>
        </Section>

        <Section title="시험 출제 포인트">
          <ul className="card list-inside list-disc space-y-1 text-[15px]">
            {l.examPoints.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Section>

        {l.confusions.length > 0 && (
          <Section title="헷갈리는 문법 비교">
            <div className="space-y-2">
              {l.confusions.map((c) => (
                <div key={c.title} className="card">
                  <p className="font-semibold">{c.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">{c.body}</p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {l.wrongRight.length > 0 && (
          <Section title="틀린 문장 → 바른 문장">
            <div className="space-y-2">
              {l.wrongRight.map((w) => (
                <div key={w.wrong} className="card space-y-1.5 text-[15px]">
                  <p className="flex gap-2">
                    <X size={18} className="mt-0.5 shrink-0 text-bad" />
                    <span className="en text-bad line-through decoration-bad/40">{w.wrong}</span>
                  </p>
                  <p className="flex gap-2">
                    <Check size={18} className="mt-0.5 shrink-0 text-ok" />
                    <span className="en">{w.right}</span>
                  </p>
                  <p className="pl-6 text-sm text-gray-500">{w.why}</p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {l.practice.length > 0 && (
          <Section title="응용 예문">
            <div className="card space-y-2">
              {l.practice.map((p) => (
                <div key={p.en}>
                  <p className="en text-[15px]">{p.en}</p>
                  <p className="text-sm text-gray-500">{p.ko}</p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {l.checks.length > 0 && (
          <Section title="개념 확인 문제">
            <div className="space-y-3">
              {l.checks.map((c, i) => (
                <CheckItem key={c.id} c={c} n={i + 1} />
              ))}
            </div>
          </Section>
        )}

        <div className="mt-6 grid grid-cols-2 gap-2">
          <Link to={`/quiz/setup?preset=grammar&g=${l.id}`} className="btn-primary">
            이 문법 문제 풀기
          </Link>
          {next ? (
            <Link to={`/grammar/${next.id}`} className="btn-soft" replace>
              다음 문법
            </Link>
          ) : (
            <Link to="/grammar" className="btn-soft">
              목록으로
            </Link>
          )}
        </div>
      </Page>
    </>
  );
}

function CheckItem({ c, n }: { c: GrammarCheck; n: number }) {
  // 선택지 순서를 섞어 정답 위치를 외우지 않도록
  const order = useMemo(() => shuffle(c.options.map((_, i) => i)), [c]);
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div className="card">
      <p className="font-semibold">
        <span className="text-brand">Q{n}.</span> {c.question}
      </p>
      <div className="mt-2 space-y-1.5">
        {order.map((oi, pos) => {
          const done = sel !== null;
          const isAns = oi === c.answer;
          return (
            <button
              key={oi}
              disabled={done}
              onClick={() => setSel(oi)}
              className={cx(
                'flex w-full gap-2 rounded-xl border-2 p-2.5 text-left text-[15px]',
                done && isAns ? 'border-ok bg-ok/10' : done && sel === oi ? 'border-bad bg-bad/10' : 'border-transparent bg-gray-50 dark:bg-white/5',
              )}
            >
              <span className="font-bold text-gray-400">{circled(pos)}</span>
              <span className="en flex-1">{c.options[oi]}</span>
            </button>
          );
        })}
      </div>
      {sel !== null && (
        <p className={cx('mt-2 rounded-xl p-2.5 text-sm', sel === c.answer ? 'bg-ok/10' : 'bg-bad/10')}>
          <b>{sel === c.answer ? '정답! ' : '오답. '}</b>
          {c.explanation}
        </p>
      )}
    </div>
  );
}
