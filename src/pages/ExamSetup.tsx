import { History, Play } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Chip, Confirm, Page, PageHeader, Section, Seg } from '../components/ui';
import { passages } from '../data';
import { generate, startSession } from '../services/learning';
import { useSession } from '../stores/session';
import { useStats } from '../stores/stats';
import type { AnswerMode, Category, Difficulty, GenerateConfig } from '../types';
import { availableCount } from '../utils/questionGenerator';

export default function ExamSetup() {
  const nav = useNavigate();
  const running = useSession((s) => s.exam && !s.exam.finished);
  const exams = useStats((s) => s.exams);
  const [vocab, setVocab] = useState(true);
  const [pids, setPids] = useState(passages.map((p) => p.id));
  const [count, setCount] = useState(20);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [minutes, setMinutes] = useState(25);
  const [answerMode, setAnswerMode] = useState<AnswerMode>('choice');
  const [overwrite, setOverwrite] = useState(false);
  const [error, setError] = useState('');

  const cats: Category[] = [...(vocab ? (['vocab'] as Category[]) : []), ...(pids.length ? (['blank', 'grammar', 'order', 'reading', 'translation'] as Category[]) : [])];
  const cfg: GenerateConfig = {
    scope: { passageIds: pids, includeVocab: vocab },
    categories: cats,
    count,
    difficulty,
    answerMode,
    hints: false,
    weakFocus: false,
  };
  const avail = cats.length ? availableCount(cfg) : 0;
  const scopeLabel = [vocab && '영영풀이', ...passages.filter((p) => pids.includes(p.id)).map((p) => p.titleKo)].filter(Boolean).join(' + ');

  const start = () => {
    const r = generate(cfg);
    if (!r.questions.length) return setError(r.message ?? '출제할 수 있는 문제가 없어요.');
    startSession('exam', { mode: 'exam', title: `실전 테스트 · ${scopeLabel}`, config: cfg, questions: r.questions, message: r.message, timeLimitMin: minutes || undefined });
    nav('/exam/play');
  };

  return (
    <>
      <PageHeader title="PART 5 · 실전 테스트" sub="시험처럼 풀고 마지막에 한 번에 채점" back="/learn" />
      <Page>
        {running && (
          <Link to="/exam/play" className="card mb-2 flex items-center justify-between bg-brand-50 dark:bg-brand/10">
            <span className="font-semibold text-brand-700 dark:text-brand-100">진행 중인 실전 테스트가 있어요</span>
            <span className="text-sm text-brand">이어 풀기 →</span>
          </Link>
        )}
        <Section title="시험 범위" className="mt-2">
          <div className="flex flex-wrap gap-2">
            <Chip on={vocab} onClick={() => setVocab(!vocab)}>
              영영풀이
            </Chip>
            {passages.map((p) => (
              <Chip key={p.id} on={pids.includes(p.id)} onClick={() => setPids(pids.includes(p.id) ? pids.filter((x) => x !== p.id) : [...pids, p.id])}>
                {p.titleKo}
              </Chip>
            ))}
          </div>
          <p className="mt-2 px-1 text-xs text-gray-400">전체 범위를 고르면 영영풀이와 두 본문이 섞여 출제돼요. 순서·삽입 문제는 한 본문 안에서만 만들어져요.</p>
        </Section>
        <Section title="문제 수">
          <Seg<number> value={count} onChange={setCount} options={[10, 20, 30, 40].map((n) => ({ value: n, label: `${n}문제` }))} />
        </Section>
        <Section title="난이도">
          <Seg<Difficulty>
            value={difficulty}
            onChange={setDifficulty}
            options={[
              { value: 'easy', label: '쉬움' },
              { value: 'medium', label: '보통' },
              { value: 'hard', label: '어려움' },
            ]}
          />
        </Section>
        <Section title="문제 형식">
          <Seg<AnswerMode>
            value={answerMode}
            onChange={setAnswerMode}
            options={[
              { value: 'choice', label: '객관식' },
              { value: 'mixed', label: '혼합' },
            ]}
          />
        </Section>
        <Section title="제한 시간">
          <Seg<number> value={minutes} onChange={setMinutes} options={[0, 15, 25, 40, 50].map((n) => ({ value: n, label: n ? `${n}분` : '없음' }))} />
        </Section>

        <div className="mt-6 space-y-2">
          {avail < count && cats.length > 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">현재 범위에서 서로 다른 문제를 {avail}개까지 출제할 수 있어요.</p>}
          {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{error}</p>}
          <button className="btn-primary w-full text-base" disabled={!cats.length} onClick={() => (running ? setOverwrite(true) : start())}>
            <Play size={18} /> 시험 시작
          </button>
          <p className="text-center text-xs text-gray-400">풀이 중에는 정답이 보이지 않아요. 힌트도 꺼집니다.</p>
        </div>

        {exams.length > 0 && (
          <Section title="최근 실전 기록" right={<Link to="/stats" className="text-sm text-brand"><History size={15} className="inline" /> 통계</Link>}>
            <div className="card divide-y divide-gray-100 dark:divide-night-line">
              {exams.slice(0, 5).map((e) => (
                <div key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="w-20 text-xs text-gray-400">{new Date(e.at).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="flex-1 truncate">{e.title.replace('실전 테스트 · ', '')}</span>
                  <span className="font-bold tabular-nums text-brand">{e.score}점</span>
                </div>
              ))}
            </div>
          </Section>
        )}
      </Page>
      <Confirm
        open={overwrite}
        onClose={() => setOverwrite(false)}
        title="새 시험을 시작할까요?"
        message="진행 중인 실전 테스트는 채점되지 않고 사라집니다."
        confirmLabel="새로 시작"
        danger
        onConfirm={start}
      />
    </>
  );
}
