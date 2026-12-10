import { Link } from 'react-router-dom';
import { Bar as RBar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bar, Empty, Page, PageHeader, Section } from '../components/ui';
import { passages, vocabulary } from '../data';
import { useProgress } from '../stores/progress';
import { useReview } from '../stores/review';
import { useStats } from '../stores/stats';
import { accuracy, categoryLabel, pageProgress, partProgress, pct, totals, weakGrammar, weakVocab } from '../utils/stats';
import { todayKey } from '../utils/text';

const BRAND = '#7C3AED';
const GRID = 'rgba(148,163,184,0.18)';
const AXIS = { fontSize: 11, fill: '#94A3B8' };
const tooltipStyle = {
  contentStyle: { borderRadius: 12, border: 'none', boxShadow: '0 4px 16px rgba(0,0,0,.12)', fontSize: 12, background: 'var(--tt-bg, #fff)', color: '#1F2937' },
  cursor: { fill: 'rgba(124,58,237,0.08)' },
};

function fmtMin(ms: number) {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`;
}

export default function Stats() {
  const stats = useStats();
  const progress = useProgress();
  const records = useReview((s) => Object.values(s.records));
  const t = totals(stats);

  if (!t.attempts)
    return (
      <>
        <PageHeader title="학습 통계" />
        <Empty title="아직 푼 문제가 없어요" desc="문제를 풀면 정답률·취약 부분이 여기에 정리돼요." action={<Link to="/quiz/setup" className="btn-primary">문제 풀러 가기</Link>} />
      </>
    );

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const k = todayKey(d);
    const v = stats.daily[k];
    return { day: `${d.getMonth() + 1}/${d.getDate()}`, count: v?.count ?? 0, acc: v?.count ? pct(v.correct / v.count) : null };
  });
  const cats = Object.entries(stats.categories).map(([c, a]) => ({ name: categoryLabel(c), acc: pct(accuracy(a)), n: a.attempts }));
  const exams = stats.exams
    .slice(0, 12)
    .reverse()
    .map((e) => ({ day: new Date(e.at).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }), score: e.score, title: e.title }));
  const parts = partProgress(progress, stats);
  const wg = weakGrammar(stats, 2, 8);
  const wv = weakVocab(stats, 1, 8);
  const mastered = records.filter((r) => r.mastered).length;

  return (
    <>
      <PageHeader title="학습 통계" sub="이 기기에 저장된 기록 기준" />
      <Page>
        <div className="grid grid-cols-2 gap-2">
          <Tile label="푼 문제" value={`${t.attempts}`} />
          <Tile label="전체 정답률" value={`${pct(t.accuracy)}%`} />
          <Tile label="학습 시간" value={fmtMin(t.totalMs)} />
          <Tile label="오답 복습 완료" value={`${mastered}/${records.length}`} />
        </div>

        <Section title="최근 14일 푼 문제 수">
          <div className="card h-52 px-1 pb-1 pt-3">
            <ResponsiveContainer>
              <BarChart data={days} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={false} interval={1} />
                <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip {...tooltipStyle} formatter={(v: number, _n, p) => [`${v}문제${p.payload.acc !== null ? ` · 정답률 ${p.payload.acc}%` : ''}`, '풀이']} />
                <RBar dataKey="count" fill={BRAND} radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="유형별 정답률">
          <div className="card px-1 pb-1 pt-3" style={{ height: 40 + cats.length * 38 }}>
            <ResponsiveContainer>
              <BarChart data={cats} layout="vertical" margin={{ top: 0, right: 36, left: 8, bottom: 0 }}>
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis type="number" domain={[0, 100]} tick={AXIS} tickLine={false} axisLine={false} unit="%" />
                <YAxis type="category" dataKey="name" tick={{ ...AXIS, fontSize: 12 }} tickLine={false} axisLine={false} width={64} />
                <Tooltip {...tooltipStyle} formatter={(v: number, _n, p) => [`${v}% (${p.payload.n}문제)`, '정답률']} />
                <RBar dataKey="acc" radius={[0, 4, 4, 0]} maxBarSize={16} label={{ position: 'right', fontSize: 11, fill: '#64748B', formatter: (v: number) => `${v}%` }}>
                  {cats.map((c) => (
                    <Cell key={c.name} fill={c.acc < 60 ? '#A78BFA' : BRAND} />
                  ))}
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 px-1 text-xs text-gray-400">연한 막대: 정답률 60% 미만</p>
        </Section>

        {exams.length > 0 && (
          <Section title="실전 테스트 점수 변화">
            <div className="card h-48 px-1 pb-1 pt-3">
              <ResponsiveContainer>
                <LineChart data={exams} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} tick={AXIS} tickLine={false} axisLine={false} />
                  <Tooltip {...tooltipStyle} cursor={{ stroke: BRAND, strokeOpacity: 0.3 }} formatter={(v: number) => [`${v}점`, '점수']} />
                  <Line type="monotone" dataKey="score" stroke={BRAND} strokeWidth={2} dot={{ r: 4, fill: BRAND, strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>
        )}

        <Section title="파트별 학습 확인 · 성취도">
          <div className="card space-y-3">
            {parts.map((p) => (
              <div key={p.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold">{p.label}</span>
                  <span className="tabular-nums text-gray-500">
                    {pct(p.study)}% · {pct(p.achieve)}%
                  </span>
                </div>
                <Bar value={p.study} color="bg-brand-400" />
                <Bar value={p.achieve} className="mt-1" />
              </div>
            ))}
          </div>
        </Section>

        {passages.map((p) => {
          const pg = pageProgress(p.id, progress, stats);
          return (
            <Section key={p.id} title={`${p.titleKo} 페이지별 정답률`}>
              <div className="card grid grid-cols-7 gap-1.5 text-center">
                {pg.map((x) => (
                  <Link key={x.page} to={`/passage/${p.id}/read?page=${x.page}`} className="rounded-lg py-2" style={{ background: x.attempts ? `rgba(124,58,237,${0.12 + x.accuracy * 0.75})` : 'rgba(148,163,184,0.12)' }}>
                    <p className={x.attempts && x.accuracy > 0.5 ? 'text-[11px] font-bold text-white' : 'text-[11px] font-bold text-gray-500'}>{x.page}</p>
                    <p className={x.attempts && x.accuracy > 0.5 ? 'text-[10px] text-white/90' : 'text-[10px] text-gray-400'}>{x.attempts ? `${pct(x.accuracy)}%` : '-'}</p>
                  </Link>
                ))}
              </div>
            </Section>
          );
        })}

        <Section title="취약 문법">
          {wg.length ? (
            <div className="card divide-y divide-gray-100 dark:divide-night-line">
              {wg.map((g) => (
                <div key={g.key} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="flex-1 font-medium">{g.name}</span>
                  <span className="text-xs text-gray-400">{g.attempts}회</span>
                  <span className="w-12 text-right font-bold tabular-nums text-bad">{pct(g.acc)}%</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="card text-sm text-gray-500">정답률 80% 미만인 문법이 없어요 (2회 이상 푼 문법 기준)</p>
          )}
        </Section>

        <Section title="취약 단어">
          {wv.length ? (
            <div className="flex flex-wrap gap-2">
              {wv.map((w) => (
                <Link key={w.id} to={`/vocab/${w.id}`} className="chip en">
                  {w.word} <span className="text-xs text-bad">{pct(w.acc)}%</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="card text-sm text-gray-500">
              취약 단어가 없어요 (푼 단어 {Object.keys(stats.vocab).length}/{vocabulary.length})
            </p>
          )}
        </Section>
      </Page>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="card py-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-0.5 text-xl font-extrabold tabular-nums text-brand dark:text-brand-400">{value}</p>
    </div>
  );
}
