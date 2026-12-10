import { ArrowRight, BookA, ClipboardCheck, Download, NotebookPen, PlayCircle, Sparkles, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Page, Section, cx } from '../components/ui';
import { useProgress } from '../stores/progress';
import { useReview } from '../stores/review';
import { useSession } from '../stores/session';
import { useStats } from '../stores/stats';
import { overallProgress, partProgress, pct, recommend, totals } from '../utils/stats';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
}

export default function Home() {
  const stats = useStats();
  const progress = useProgress();
  const records = useReview((s) => s.records);
  const practice = useSession((s) => s.practice);
  const exam = useSession((s) => s.exam);
  const parts = partProgress(progress, stats);
  const all = overallProgress(parts);
  const t = totals(stats);
  const recs = recommend(stats, progress, Object.values(records));
  const pending = Object.values(records).filter((r) => !r.mastered).length;
  const [installEvt, setInstallEvt] = useState<BIPEvent | null>(null);
  const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches;

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BIPEvent);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const resume =
    exam && !exam.finished
      ? { to: '/exam/play', label: `실전 테스트 이어 풀기 (${Object.keys(exam.answers).length}/${exam.questions.length})` }
      : practice && !practice.finished
        ? { to: '/quiz/play', label: `${practice.title} 이어 풀기 (${practice.index + 1}/${practice.questions.length})` }
        : progress.lastLocation
          ? { to: progress.lastLocation.path, label: progress.lastLocation.label }
          : null;

  return (
    <>
      <header className="pt-safe bg-gradient-to-br from-brand to-[#9061F9] text-white">
        <div className="mx-auto max-w-2xl px-5 pb-16 pt-6">
          <p className="text-sm font-medium text-white/80">2026-2학기 2학년 영어Ⅱ · 2차 시험 대비</p>
          <h1 className="mt-1 text-2xl font-extrabold">오늘도 한 걸음씩</h1>
          <div className="mt-5 flex items-end justify-between">
            <div>
              <p className="text-xs text-white/70">전체 진행률</p>
              <p className="text-4xl font-extrabold tabular-nums">{pct(all.overall)}%</p>
            </div>
            <div className="text-right text-xs text-white/80">
              <p>학습 확인 {pct(all.study)}%</p>
              <p>문제 성취도 {pct(all.achieve)}%</p>
            </div>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white" style={{ width: `${pct(all.overall)}%` }} />
          </div>
        </div>
      </header>

      <Page className="-mt-10">
        {resume && (
          <Link to={resume.to} className="card flex items-center gap-3 active:scale-[0.99]">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand dark:bg-brand/20">
              <PlayCircle size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-gray-500">이어서 학습하기</p>
              <p className="truncate font-bold">{resume.label}</p>
            </div>
            <ArrowRight size={20} className="text-gray-300" />
          </Link>
        )}

        <div className={cx('grid grid-cols-3 gap-2', resume && 'mt-3')}>
          <MiniStat label="오늘 푼 문제" value={`${t.today.count}`} />
          <MiniStat label="오늘 정답률" value={t.today.count ? `${pct(t.today.correct / t.today.count)}%` : '-'} />
          <MiniStat label="복습할 오답" value={`${pending}`} tone={pending ? 'bad' : undefined} />
        </div>

        <Section title="빠른 시작">
          <div className="grid grid-cols-2 gap-2">
            <Quick to="/quiz/setup?preset=vocab-def" icon={<BookA size={20} />} title="영영풀이 퀴즈" sub="18단어 랜덤" />
            <Quick to="/review" icon={<NotebookPen size={20} />} title="오답 복습" sub={pending ? `${pending}문제 대기` : '깨끗해요'} />
            <Quick to="/quiz/setup" icon={<ClipboardCheck size={20} />} title="맞춤 문제 풀기" sub="범위·유형 선택" />
            <Quick to="/exam" icon={<Timer size={20} />} title="실전 테스트" sub="시간 제한·일괄 채점" />
          </div>
        </Section>

        <Section title="파트별 진행률" right={<Link to="/learn" className="text-sm font-semibold text-brand">학습하기</Link>}>
          <div className="card space-y-4">
            {parts.map((p) => (
              <div key={p.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold">{p.label}</span>
                  <span className="tabular-nums text-gray-500">확인 {pct(p.study)}% · 성취 {pct(p.achieve)}%</span>
                </div>
                <Bar value={p.study} color="bg-brand-400" />
                <Bar value={p.achieve} className="mt-1" />
              </div>
            ))}
            <p className="text-xs text-gray-400">연보라: 학습 내용 확인 비율 / 보라: 문제 풀이 성취도 (정답률과 풀이량 반영)</p>
          </div>
        </Section>

        <Section title="추천 학습">
          <div className="space-y-2">
            {recs.map((r) => (
              <Link key={r.title + r.to} to={r.to} className="card flex items-center gap-3 py-3 active:scale-[0.99]">
                <Sparkles size={18} className="shrink-0 text-brand" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.title}</p>
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">{r.reason}</p>
                </div>
                <ArrowRight size={18} className="text-gray-300" />
              </Link>
            ))}
          </div>
        </Section>

        {!standalone && (
          <Section title="앱처럼 설치하기">
            <div className="card text-sm leading-relaxed text-gray-600 dark:text-gray-300">
              {installEvt ? (
                <button className="btn-primary w-full" onClick={() => void installEvt.prompt().then(() => setInstallEvt(null))}>
                  <Download size={18} /> 홈 화면에 설치
                </button>
              ) : (
                <>
                  <p>
                    <b>iPhone</b>: Safari 공유 버튼 → <b>홈 화면에 추가</b>
                  </p>
                  <p>
                    <b>Android</b>: Chrome 메뉴(⋮) → <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>
                  </p>
                </>
              )}
              <p className="mt-2 text-xs text-gray-400">한 번 접속해 두면 인터넷 없이도 학습할 수 있어요. 기록은 이 기기에만 저장됩니다.</p>
            </div>
          </Section>
        )}
      </Page>
    </>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) {
  return (
    <div className="card px-3 py-3 text-center">
      <p className={cx('text-xl font-extrabold tabular-nums', tone === 'bad' ? 'text-bad' : 'text-brand dark:text-brand-400')}>{value}</p>
      <p className="mt-0.5 text-[11px] text-gray-500">{label}</p>
    </div>
  );
}

function Quick({ to, icon, title, sub }: { to: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <Link to={to} className="card flex flex-col gap-2 p-3.5 active:scale-[0.98]">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-brand dark:bg-brand/20 dark:text-brand-400">{icon}</div>
      <div>
        <p className="font-bold">{title}</p>
        <p className="text-xs text-gray-500">{sub}</p>
      </div>
    </Link>
  );
}
