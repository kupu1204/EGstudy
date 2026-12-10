import { ArrowRight, BookOpen, ClipboardList, ScrollText } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Bar, Empty, Page, PageHeader, Seg, Section } from '../components/ui';
import { candidates, getPassage, grammarLessons, lessonForKey } from '../data';
import { useProgress } from '../stores/progress';
import { useStats } from '../stores/stats';
import { pageProgress, pct } from '../utils/stats';

type Tab = 'summary' | 'flow' | 'pages' | 'grammar' | 'expr';

export default function PassageOverview() {
  const { id } = useParams();
  const p = getPassage(id);
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'summary';
  const progress = useProgress();
  const stats = useStats();
  const { mark, setLast } = progress;
  useEffect(() => {
    if (!p) return;
    setLast(`/passage/${p.id}`, `${p.titleKo} 개요`);
    if (tab === 'flow') mark('flows', p.id);
  }, [p, tab, mark, setLast]);
  if (!p) return <Empty title="본문을 찾을 수 없어요" action={<Link to="/learn" className="btn-primary">학습으로</Link>} />;
  const pages = pageProgress(p.id, progress, stats);
  const lessonIds = new Set(candidates.filter((c) => c.passageId === p.id).flatMap((c) => c.targets.map((t) => lessonForKey(t.grammar)?.id)));
  const lessons = grammarLessons.filter((l) => lessonIds.has(l.id) || l.refs.some((r) => r.passageId === p.id));

  return (
    <>
      <PageHeader title={p.titleKo} sub={`PART ${p.part} · p.${p.pageRange[0]}~${p.pageRange[1]} (하나의 연속된 본문)`} back="/learn" />
      <Page>
        <div className="card">
          <p className="en text-lg font-bold leading-snug">{p.title}</p>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{p.theme}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link to={`/passage/${p.id}/read`} className="btn-primary">
              <ScrollText size={18} /> 본문 읽기
            </Link>
            <Link to={`/quiz/setup?preset=${p.id}-test`} className="btn-soft">
              <ClipboardList size={18} /> 문제 풀기
            </Link>
          </div>
        </div>

        <div className="-mx-4 mt-4 overflow-x-auto px-4">
          <Seg
            className="min-w-[440px]"
            value={tab}
            onChange={(t) => setSp({ tab: t }, { replace: true })}
            options={[
              { value: 'summary', label: '핵심 정리' },
              { value: 'flow', label: '흐름' },
              { value: 'pages', label: '페이지' },
              { value: 'grammar', label: '문법' },
              { value: 'expr', label: '지시어·표현' },
            ]}
          />
        </div>

        {tab === 'summary' && (
          <>
            <Section title="한눈에 보는 요약">
              <ol className="card list-inside list-decimal space-y-1.5 text-[15px] leading-relaxed">
                {p.summary.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </Section>
            <Section title="글의 구조">
              <p className="card text-[15px] leading-relaxed">{p.structure}</p>
            </Section>
            {p.people.length > 0 && (
              <Section title="등장 인물·단체">
                <div className="card space-y-2">
                  {p.people.map((x) => (
                    <p key={x.name} className="text-sm">
                      <b className="en">{x.name}</b> <span className="text-gray-600 dark:text-gray-300">– {x.desc}</span>
                    </p>
                  ))}
                </div>
              </Section>
            )}
            <Section title="주요 사실·수치">
              <div className="card divide-y divide-gray-100 dark:divide-night-line">
                {p.facts.map((f) => (
                  <div key={f.id} className="flex gap-3 py-2 text-sm">
                    <span className="w-12 shrink-0 text-xs text-gray-400">p.{f.page}</span>
                    <span className="flex-1">
                      <b>{f.label}</b>: {f.value}
                    </span>
                  </div>
                ))}
              </div>
            </Section>
            {p.connections.length > 0 && (
              <Section title="내용 연결 (원인 → 결과)">
                <div className="space-y-2">
                  {p.connections.map((c, i) => (
                    <div key={i} className="card py-3 text-sm">
                      <p>{c.from}</p>
                      <p className="my-1 flex items-center gap-1 text-xs font-semibold text-brand">
                        <ArrowRight size={14} /> {c.relation}
                      </p>
                      <p>{c.to}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}
            <Section title="시험 포인트">
              <ul className="card list-inside list-disc space-y-1 text-[15px]">
                {p.examPoints.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Section>
          </>
        )}

        {tab === 'flow' && (
          <Section title="전체 흐름 (페이지가 달라도 하나의 글)">
            <ol className="relative ml-3 border-l-2 border-brand-100 dark:border-night-line">
              {p.flow.map((f, i) => (
                <li key={f.id} className="mb-4 ml-5">
                  <span className="absolute -left-[13px] flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
                  <div className="card py-3">
                    <div className="flex items-center justify-between">
                      <p className="font-bold">{f.title}</p>
                      <span className="text-xs text-gray-400">p.{f.pages.join(', ')}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">{f.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link to={`/quiz/setup?preset=${p.id}-order`} className="btn-soft w-full">
              흐름·순서 문제 풀기
            </Link>
          </Section>
        )}

        {tab === 'pages' && (
          <Section title="페이지별 학습">
            <div className="space-y-2">
              {p.pages.map((pg) => {
                const pr = pages.find((x) => x.page === pg.page);
                return (
                  <div key={pg.page} className="card">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-brand px-2 py-0.5 text-sm font-bold text-white">p.{pg.page}</span>
                      <p className="flex-1 font-bold">{pg.title}</p>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-300">{pg.summary}</p>
                    <ul className="mt-2 list-inside list-disc text-sm text-gray-500">
                      {pg.points.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                    {pr && (
                      <>
                        <Bar value={pr.study} color="bg-brand-400" className="mt-3" />
                        <p className="mt-1 text-xs text-gray-400">
                          확인 {pct(pr.study)}% · 풀이 {pr.attempts}회{pr.attempts ? ` · 정답률 ${pct(pr.accuracy)}%` : ''}
                        </p>
                      </>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Link to={`/passage/${p.id}/read?page=${pg.page}`} className="btn-soft min-h-[40px] text-sm">
                        이 페이지 읽기
                      </Link>
                      <Link to={`/quiz/setup?preset=${p.id}-page&page=${pg.page}`} className="btn-ghost min-h-[40px] text-sm">
                        이 페이지 문제
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>
        )}

        {tab === 'grammar' && (
          <Section title="이 본문의 핵심 문법">
            <div className="space-y-2">
              {lessons.map((l) => (
                <Link key={l.id} to={`/grammar/${l.id}`} className="card flex items-center gap-3 py-3 active:scale-[0.99]">
                  <BookOpen size={18} className="text-brand" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{l.name}</p>
                    <p className="en truncate text-xs text-gray-500">{l.refs.find((r) => r.passageId === p.id)?.quote ?? l.concept}</p>
                  </div>
                  {progress.lessons.includes(l.id) && <span className="text-xs text-ok">확인</span>}
                </Link>
              ))}
            </div>
          </Section>
        )}

        {tab === 'expr' && (
          <>
            <Section title="지시어가 가리키는 대상">
              <div className="card divide-y divide-gray-100 dark:divide-night-line">
                {p.references.map((r, i) => (
                  <div key={i} className="py-2 text-sm">
                    <span className="text-xs text-gray-400">p.{r.page} </span>
                    <b className="en text-brand">{r.expression}</b> → {r.refersTo}
                  </div>
                ))}
              </div>
            </Section>
            <Section title="주요 어구">
              <div className="card divide-y divide-gray-100 dark:divide-night-line">
                {p.idioms.map((x) => (
                  <div key={x.en} className="flex gap-3 py-2 text-sm">
                    <span className="en font-semibold">{x.en}</span>
                    <span className="text-gray-600 dark:text-gray-300">{x.ko}</span>
                  </div>
                ))}
              </div>
            </Section>
          </>
        )}
      </Page>
    </>
  );
}
