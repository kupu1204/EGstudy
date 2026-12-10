import { BookA, ChevronRight, ClipboardList, Layers, ScrollText, Spline, Timer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, Page, PageHeader, Section } from '../components/ui';
import { grammarLessons, passages, vocabulary } from '../data';
import { useProgress } from '../stores/progress';
import { useStats } from '../stores/stats';
import { partProgress, pct } from '../utils/stats';

export default function Learn() {
  const progress = useProgress();
  const stats = useStats();
  const parts = partProgress(progress, stats);
  const pp = (id: string) => parts.find((p) => p.id === id);
  return (
    <>
      <PageHeader title="학습" sub="PART 1 영영풀이 · PART 2–3 본문 · PART 4 문법 · PART 5 실전" />
      <Page>
        <Section title="PART 1 · 영영풀이 18단어" className="mt-2">
          <div className="card">
            <Bar value={pp('vocab')?.study ?? 0} color="bg-brand-400" />
            <p className="mt-1 text-xs text-gray-500">학습 확인 {pct(pp('vocab')?.study ?? 0)}% · 성취도 {pct(pp('vocab')?.achieve ?? 0)}%</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Tile to="/vocab" icon={<BookA size={20} />} label="단어 목록" />
              <Tile to="/vocab/cards" icon={<Layers size={20} />} label="플래시카드" />
              <Tile to="/quiz/setup?preset=vocab-test" icon={<ClipboardList size={20} />} label="단어 테스트" />
            </div>
            <p className="mt-2 text-xs text-gray-400">{vocabulary.map((v) => v.word).join(' · ')}</p>
          </div>
        </Section>

        {passages.map((p) => {
          const pr = pp(p.id);
          return (
            <Section key={p.id} title={`PART ${p.part} · 본문 p.${p.pageRange[0]}~${p.pageRange[1]}`}>
              <Link to={`/passage/${p.id}`} className="card block active:scale-[0.99]">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="en font-bold leading-snug">{p.title}</p>
                    <p className="mt-0.5 text-sm text-gray-500">{p.titleKo}</p>
                  </div>
                  <ChevronRight className="mt-1 shrink-0 text-gray-300" />
                </div>
                <Bar value={pr?.study ?? 0} color="bg-brand-400" className="mt-3" />
                <p className="mt-1 text-xs text-gray-500">
                  {p.sentences.length}문장 · 학습 확인 {pct(pr?.study ?? 0)}% · 성취도 {pct(pr?.achieve ?? 0)}%
                </p>
              </Link>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <Tile to={`/passage/${p.id}/read`} icon={<ScrollText size={20} />} label="본문 읽기" />
                <Tile to={`/passage/${p.id}?tab=flow`} icon={<Spline size={20} />} label="글의 흐름" />
                <Tile to={`/quiz/setup?preset=${p.id}-test`} icon={<ClipboardList size={20} />} label="본문 문제" />
              </div>
            </Section>
          );
        })}

        <Section title="PART 4 · 문법">
          <Link to="/grammar" className="card flex items-center gap-3 active:scale-[0.99]">
            <div className="flex-1">
              <p className="font-bold">본문 핵심 문법 {grammarLessons.length}개</p>
              <p className="text-xs text-gray-500">
                확인한 레슨 {progress.lessons.length}/{grammarLessons.length}
              </p>
            </div>
            <ChevronRight className="text-gray-300" />
          </Link>
        </Section>

        <Section title="PART 5 · 실전 테스트">
          <Link to="/exam" className="card flex items-center gap-3 active:scale-[0.99]">
            <Timer className="text-brand" />
            <div className="flex-1">
              <p className="font-bold">전체 범위 실전 테스트</p>
              <p className="text-xs text-gray-500">영영풀이 + 두 본문 혼합 · 시간 제한 · 일괄 채점</p>
            </div>
            <ChevronRight className="text-gray-300" />
          </Link>
        </Section>
      </Page>
    </>
  );
}

function Tile({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="flex flex-col items-center gap-1 rounded-xl bg-brand-50 py-3 text-sm font-semibold text-brand-700 active:scale-[0.97] dark:bg-brand/15 dark:text-brand-100">
      {icon}
      {label}
    </Link>
  );
}
